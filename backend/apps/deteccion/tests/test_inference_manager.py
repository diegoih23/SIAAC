import time
from datetime import datetime, timedelta, timezone
from unittest import TestCase

import cv2
import numpy as np

from apps.deteccion.inference_manager import InferenceManager
from apps.deteccion.inference_store import InferenceStore
from apps.monitoreo.camera_store import StoredFrame


class FakeAcquisition:
    def __init__(self):
        self.created = []
        self.removed = []

    def create_internal_consumer(self, device_id, consumer_id):
        self.created.append((device_id, consumer_id))

    def renew_internal_consumer(self, device_id, consumer_id):
        return True

    def remove_internal_consumer(self, device_id, consumer_id):
        self.removed.append((device_id, consumer_id))
        return True


class FakeDetector:
    def __init__(self, detections=None):
        self.detections = detections or []
        self.calls = 0

    def predict(self, image):
        self.calls += 1
        return self.detections


class InferenceManagerTests(TestCase):
    def setUp(self):
        image = np.zeros((24, 32, 3), dtype=np.uint8)
        ok, encoded = cv2.imencode(".jpg", image)
        self.jpeg = encoded.tobytes()
        self.acquisition = FakeAcquisition()
        self.frames = {}
        self.store = type("Store", (), {"get": lambda s, device_id: self.frames.get(device_id)})()
        self.results = InferenceStore()
        self.detector = FakeDetector()
        self.manager = InferenceManager(
            acquisition=self.acquisition,
            frame_store=self.store,
            result_store=self.results,
            detector_factory=lambda: self.detector,
            min_interval_ms=10,
        )

    def frame(self, frame_id=1, received_at=None, age=0):
        return StoredFrame(
            self.jpeg, frame_id, age, received_at or datetime.now(timezone.utc), 32, 24
        )

    def test_processes_latest_frame_and_keeps_empty_result(self):
        self.frames[4] = self.frame()
        worker = self.manager.start(4)
        deadline = time.monotonic() + 2
        while self.results.get(4) is None and time.monotonic() < deadline:
            time.sleep(0.01)
        self.assertEqual(self.results.get(4).detections, ())
        self.assertEqual(worker.metrics["inference_completed"], 1)
        self.manager.stop(4)
        self.assertEqual(len(self.acquisition.created), 1)
        self.assertEqual(len(self.acquisition.removed), 1)

    def test_same_frame_is_not_inferred_repeatedly(self):
        self.frames[4] = self.frame()
        worker = self.manager.start(4)
        time.sleep(0.08)
        self.manager.stop(4)
        self.assertEqual(self.detector.calls, 1)
        self.assertGreater(worker.metrics["frames_skipped_duplicate"], 0)

    def test_stale_frame_is_discarded(self):
        self.frames[4] = self.frame(received_at=datetime.now(timezone.utc) - timedelta(seconds=10))
        worker = self.manager.start(4)
        time.sleep(0.05)
        self.manager.stop(4)
        self.assertEqual(self.detector.calls, 0)
        self.assertGreater(worker.metrics["frames_skipped_stale"], 0)

    def test_invalid_frame_does_not_kill_worker(self):
        self.frames[4] = StoredFrame(b"invalid", 1, 0, datetime.now(timezone.utc), 32, 24)
        worker = self.manager.start(4)
        time.sleep(0.05)
        self.frames[4] = self.frame(2)
        deadline = time.monotonic() + 2
        while self.results.get(4) is None and time.monotonic() < deadline:
            time.sleep(0.01)
        self.assertIsNotNone(self.results.get(4))
        self.assertGreater(worker.metrics["inference_failed"], 0)
        self.manager.stop(4)
