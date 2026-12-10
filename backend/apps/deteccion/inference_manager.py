"""Consumidor interno latest-frame-wins para inferencia YOLO sin efectos laterales."""
from __future__ import annotations

import logging
import threading
import time
import uuid
import hashlib
from datetime import datetime, timezone

import cv2
import numpy as np

from apps.monitoreo.camera_acquisition import default_manager
from apps.monitoreo.camera_store import default_camera_store
from ml.yolo.detector import get_detector

from .inference_store import InferenceResult, default_inference_store

logger = logging.getLogger(__name__)


class InferenceManager:
    def __init__(self, acquisition=None, frame_store=None, result_store=None,
                 detector_factory=None, max_age_ms=5000, min_interval_ms=200):
        self.acquisition = acquisition or default_manager
        self.frame_store = frame_store or default_camera_store
        self.result_store = result_store or default_inference_store
        self.detector_factory = detector_factory or get_detector
        self.max_age_ms = max_age_ms
        self.min_interval_ms = min_interval_ms
        self._workers = {}
        self._lock = threading.RLock()
        self._model_lock = threading.Lock()

    def start(self, device_id):
        with self._lock:
            worker = self._workers.get(device_id)
            if worker and worker.thread.is_alive():
                return worker
            consumer_id = f"internal-yolo-{device_id}-{uuid.uuid4().hex}"
            self.acquisition.create_internal_consumer(device_id, consumer_id)
            worker = _Worker(self, device_id, consumer_id)
            self._workers[device_id] = worker
            worker.thread.start()
            return worker

    def stop(self, device_id):
        with self._lock:
            worker = self._workers.get(device_id)
            if not worker:
                return False
            worker.stop_event.set()
        worker.thread.join(timeout=10)
        self.acquisition.remove_internal_consumer(device_id, worker.consumer_id)
        with self._lock:
            self._workers.pop(device_id, None)
        return True

    def shutdown_all(self):
        for device_id in list(self._workers):
            self.stop(device_id)

    def status(self, device_id):
        with self._lock:
            worker = self._workers.get(device_id)
        return worker.snapshot() if worker else {"device_id": device_id, "state": "IDLE"}

    def result(self, device_id):
        return self.result_store.get(device_id)


class _Worker:
    def __init__(self, manager, device_id, consumer_id):
        self.manager, self.device_id, self.consumer_id = manager, device_id, consumer_id
        self.stop_event = threading.Event()
        self.thread = threading.Thread(target=self.run, name=f"yolo-{device_id}", daemon=True)
        self.state = "STARTING"
        self.last_key = None
        self.last_error = None
        self.last_frame_id = None
        self.last_result_age_ms = None
        self.metrics = {key: 0 for key in (
            "inference_attempts", "inference_completed", "inference_failed",
            "frames_skipped_duplicate", "frames_skipped_stale", "frames_skipped_replaced",
            "detections_count")}
        self.metrics.update({"inference_fps": 0.0, "inference_duration_ms": None,
                             "decode_duration_ms": None, "total_processing_duration_ms": None,
                             "active_inference_workers": 0, "active_internal_consumers": 1})
        self._window_started = time.monotonic()
        self._window_completed = 0

    def _frame_key(self, frame):
        digest = hashlib.sha256(frame.data).hexdigest()[:16]
        return f"{frame.frame_id}:{frame.received_at.timestamp()}:{digest}"

    def snapshot(self):
        return {"device_id": self.device_id, "state": self.state, "last_inference_frame_id": self.last_frame_id,
                "last_inference_error": self.last_error, "last_result_age_ms": self.last_result_age_ms,
                **self.metrics}

    def _process_once(self, detector):
        frame = self.manager.frame_store.get(self.device_id)
        if frame is None:
            return detector, "WAITING_FRAME"
        key = self._frame_key(frame)
        if key == self.last_key:
            self.metrics["frames_skipped_duplicate"] += 1
            return detector, "WAITING_FRAME"
        age = int(frame.frame_age_ms or 0) + int(
            (datetime.now(timezone.utc) - frame.received_at).total_seconds() * 1000
        )
        if age > self.manager.max_age_ms:
            self.metrics["frames_skipped_stale"] += 1
            self.last_key = key
            return detector, "WAITING_FRAME"
        self.last_key = key
        self.metrics["inference_attempts"] += 1
        started = time.monotonic()
        image = cv2.imdecode(np.frombuffer(frame.data, dtype=np.uint8), cv2.IMREAD_COLOR)
        decode_ms = int((time.monotonic() - started) * 1000)
        if image is None or image.shape[1] != frame.width or image.shape[0] != frame.height:
            raise ValueError("JPEG inválido o dimensiones incompatibles")
        if detector is None:
            detector = self.manager.detector_factory()
        infer_started = time.monotonic()
        with self.manager._model_lock:
            detections = detector.predict(image)
        infer_ms = int((time.monotonic() - infer_started) * 1000)
        end_age = int(frame.frame_age_ms or 0) + int(
            (datetime.now(timezone.utc) - frame.received_at).total_seconds() * 1000
        )
        now = datetime.now(timezone.utc)
        result = InferenceResult(
            self.device_id, frame.frame_id, key, frame.received_at, now,
            frame.width, frame.height, tuple(tuple(sorted(d.items())) for d in detections),
            decode_ms, infer_ms, int((time.monotonic() - started) * 1000), age, end_age,
        )
        self.manager.result_store.put(result)
        self.metrics["inference_completed"] += 1
        self._window_completed += 1
        self.metrics["detections_count"] = len(detections)
        self.metrics["inference_duration_ms"] = infer_ms
        self.metrics["decode_duration_ms"] = decode_ms
        self.metrics["total_processing_duration_ms"] = result.total_duration_ms
        self.last_frame_id, self.last_result_age_ms, self.last_error = frame.frame_id, end_age, None
        elapsed = time.monotonic() - self._window_started
        if elapsed >= 1:
            self.metrics["inference_fps"] = self._window_completed / elapsed
            self._window_started = time.monotonic()
            self._window_completed = 0
        return detector, "RUNNING"

    def run(self):
        self.state = "WAITING_FRAME"
        detector = None
        while not self.stop_event.is_set():
            try:
                self.manager.acquisition.renew_internal_consumer(self.device_id, self.consumer_id)
                detector, self.state = self._process_once(detector)
            except Exception as exc:
                self.metrics["inference_failed"] += 1
                self.last_error = str(exc)[:200]
                self.state = "DEGRADED"
                logger.warning("Inferencia YOLO %s: %s", self.device_id, exc)
            self.stop_event.wait(self.manager.min_interval_ms / 1000)
        self.state = "IDLE"


default_inference_manager = InferenceManager()
