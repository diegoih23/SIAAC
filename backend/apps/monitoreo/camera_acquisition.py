"""Adquisición controlada de JPEG desde ESP32.

El gestor mantiene un hilo por dispositivo dentro del proceso Django actual.
No es seguro asumir memoria compartida entre múltiples workers: en producción
debe migrarse a un servicio dedicado y/o Redis. El autoreload puede crear dos
gestores durante un reinicio de desarrollo; por eso esta etapa no debe usarse
con autoreload para validar concurrencia. ``shutdown_all`` permite el cierre
ordenado del gestor.
"""
import ipaddress
import json
import logging
import os
import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from io import BytesIO
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from PIL import Image

from apps.deteccion.models import Device

from .camera_store import StoredFrame, default_camera_store
from .services import probe_device_status

logger = logging.getLogger(__name__)


@dataclass
class ConsumerSession:
    consumer_id: str
    user_id: int
    device_id: int
    created_at: float
    renewed_at: float
    expires_at: float


@dataclass
class AcquisitionSession:
    device_id: int
    state: str = "IDLE"
    thread: object = None
    stop_event: object = field(default_factory=threading.Event)
    consumers: dict = field(default_factory=dict)
    lock: object = field(default_factory=threading.RLock)
    frame_ids: set = field(default_factory=set)
    received_count: int = 0
    window_started: float = field(default_factory=time.monotonic)
    receive_fps: float = 0.0
    last_error: str = None
    consecutive_failures: int = 0
    last_request_ms: int = None
    capture_fps: float = None
    rssi: int = None
    identity_valid_until: float = 0.0
    identity_ip: str = None
    identity_mac: str = None
    status_requests: int = 0
    capture_requests: int = 0
    identity_validations: int = 0
    identity_reuses: int = 0
    identity_failures: int = 0
    identity_duration_ms: int = None
    acquisition_duration_ms: int = None
    duplicate_frames: int = 0
    incomplete_frames: int = 0
    connection_errors: int = 0
    reconnects: int = 0
    completed_frames: int = 0
    backoff_seconds: float = 0.0
    errors: dict = field(default_factory=dict)


class CameraAcquisitionManager:
    def __init__(self, store=None, identity_ttl=30, ttl=30, min_interval=0.5, connect_timeout=2.0,
                 read_timeout=8.0, request_timeout=10.0, backoff_initial=2.0,
                 backoff_max=15.0, stale_after=5.0, max_jpeg_bytes=512 * 1024):
        self.store = store or default_camera_store
        self.identity_ttl = identity_ttl
        self.ttl = ttl
        self.min_interval = min_interval
        self.connect_timeout = connect_timeout
        self.read_timeout = read_timeout
        self.request_timeout = request_timeout
        self.backoff_initial = backoff_initial
        self.backoff_max = backoff_max
        self.stale_after = stale_after
        self.max_jpeg_bytes = max_jpeg_bytes
        self._sessions = {}
        self._lock = threading.RLock()

    def _session(self, device_id):
        with self._lock:
            return self._sessions.setdefault(device_id, AcquisitionSession(device_id))

    def create_consumer(self, device, user):
        now = time.monotonic()
        session = self._session(device.pk)
        consumer = ConsumerSession(uuid.uuid4().hex, user.pk, device.pk, now, now, now + self.ttl)
        with session.lock:
            session.consumers[consumer.consumer_id] = consumer
            if session.thread is None or not session.thread.is_alive():
                session.stop_event.clear()
                session.state = "STARTING"
                session.thread = threading.Thread(
                    target=self._run, args=(device.pk,), name=f"camera-{device.pk}", daemon=True
                )
                session.thread.start()
        return consumer

    def create_internal_consumer(self, device_id, consumer_id):
        """Registra un consumidor de servicio sin suplantar a un usuario."""
        now = time.monotonic()
        session = self._session(device_id)
        consumer = ConsumerSession(consumer_id, None, device_id, now, now, now + self.ttl)
        with session.lock:
            session.consumers[consumer_id] = consumer
            if session.thread is None or not session.thread.is_alive():
                session.stop_event.clear()
                session.state = "STARTING"
                session.thread = threading.Thread(
                    target=self._run, args=(device_id,), name=f"camera-{device_id}", daemon=True
                )
                session.thread.start()
        return consumer

    def renew_internal_consumer(self, device_id, consumer_id):
        session = self._session(device_id)
        with session.lock:
            consumer = session.consumers.get(consumer_id)
            if not consumer or consumer.user_id is not None:
                return None
            now = time.monotonic()
            consumer.renewed_at, consumer.expires_at = now, now + self.ttl
            return consumer

    def remove_internal_consumer(self, device_id, consumer_id):
        session = self._session(device_id)
        with session.lock:
            consumer = session.consumers.get(consumer_id)
            if not consumer or consumer.user_id is not None:
                return False
            del session.consumers[consumer_id]
            if not session.consumers:
                session.stop_event.set()
            return True

    def renew_consumer(self, device_id, consumer_id, user):
        session = self._session(device_id)
        with session.lock:
            consumer = session.consumers.get(consumer_id)
            if not consumer or consumer.user_id != user.pk or consumer.expires_at <= time.monotonic():
                return None
            now = time.monotonic()
            consumer.renewed_at, consumer.expires_at = now, now + self.ttl
            return consumer

    def remove_consumer(self, device_id, consumer_id, user):
        session = self._session(device_id)
        with session.lock:
            consumer = session.consumers.get(consumer_id)
            if not consumer or consumer.user_id != user.pk:
                return False
            del session.consumers[consumer_id]
            if not session.consumers:
                session.stop_event.set()
            return True

    def _expire(self, session):
        now = time.monotonic()
        for key, consumer in list(session.consumers.items()):
            if consumer.expires_at <= now:
                del session.consumers[key]
        if not session.consumers:
            session.stop_event.set()

    def _validate_address(self, device):
        if not device.ip_address:
            raise ValueError("El dispositivo no tiene IP registrada.")
        address = ipaddress.ip_address(str(device.ip_address))
        if address.version != 4 or not address.is_private or address.is_loopback or address.is_link_local:
            raise ValueError("La IP del dispositivo no pertenece a la red privada.")
        return address

    def _ensure_identity(self, device, session):
        now = time.monotonic()
        current_ip = str(device.ip_address or "")
        expected_mac = str(device.metadata.get("mac", "")).replace(":", "").lower()
        with session.lock:
            reusable = (
                session.identity_valid_until > now
                and session.identity_ip == current_ip
                and session.identity_mac == expected_mac
            )
            if reusable:
                session.identity_reuses += 1
                return True
            session.identity_validations += 1
            session.status_requests += 1
        started = time.monotonic()
        identity = probe_device_status(device, timeout=self.connect_timeout)
        duration = int((time.monotonic() - started) * 1000)
        with session.lock:
            session.identity_duration_ms = duration
        if not identity["ok"]:
            with session.lock:
                session.identity_failures += 1
                session.identity_valid_until = 0
            raise ValueError(identity["error"])
        actual_mac = str(identity["data"].get("mac", "")).replace(":", "").lower()
        if expected_mac and actual_mac != expected_mac:
            with session.lock:
                session.identity_failures += 1
                session.identity_valid_until = 0
            raise ValueError("La MAC recibida no coincide con el dispositivo registrado.")
        with session.lock:
            session.identity_ip = current_ip
            session.identity_mac = expected_mac
            session.identity_valid_until = time.monotonic() + self.identity_ttl
            session.rssi = identity["data"].get("rssi")
        return True

    def _fetch(self, device, session):
        self._ensure_identity(device, session)
        address = self._validate_address(device)
        request = Request(f"http://{address}:80/capture", headers={"Accept": "image/jpeg"})

        class NoRedirect(HTTPRedirectHandler):
            def redirect_request(self, req, fp, code, msg, headers, newurl):
                return None

        started = time.monotonic()
        with session.lock:
            session.capture_requests += 1
        with build_opener(NoRedirect).open(request, timeout=self.connect_timeout) as response:
            if response.status != 200:
                raise ValueError(f"HTTP {response.status}")
            if not response.headers.get("Content-Type", "").lower().startswith("image/jpeg"):
                raise ValueError("Content-Type no es image/jpeg")
            declared = response.headers.get("Content-Length")
            if declared and int(declared) > self.max_jpeg_bytes:
                raise ValueError("JPEG excede el tamaño máximo")
            data = response.read(self.max_jpeg_bytes + 1)
            if time.monotonic() - started > self.request_timeout:
                raise TimeoutError("La solicitud excedió el tiempo máximo")
            if len(data) > self.max_jpeg_bytes:
                raise ValueError("JPEG excede el tamaño máximo")
            with Image.open(BytesIO(data)) as image:
                image.verify()
            with Image.open(BytesIO(data)) as image:
                width, height = image.size
        frame_id = response.headers.get("X-Frame-ID")
        age = response.headers.get("X-Frame-Age-Ms")
        return data, int(frame_id) if frame_id and frame_id.isdigit() else None, int(age) if age and age.isdigit() else None, width, height, int((time.monotonic() - started) * 1000)

    def _run(self, device_id):
        session = self._session(device_id)
        delay = 0
        try:
            while not session.stop_event.is_set():
                with session.lock:
                    self._expire(session)
                    if not session.consumers:
                        session.state = "STOPPING"
                        break
                if delay:
                    wait_started = time.monotonic()
                    with session.lock:
                        if session.consecutive_failures:
                            session.state = "RECONNECTING"
                        else:
                            session.state = "RUNNING"
                    if session.stop_event.wait(delay):
                        break
                    with session.lock:
                        session.backoff_seconds += time.monotonic() - wait_started
                try:
                    device = Device.objects.get(pk=device_id)
                    data, frame_id, age, width, height, elapsed = self._fetch(device, session)
                    received = time.monotonic()
                    with session.lock:
                        duplicate = frame_id is not None and frame_id in session.frame_ids
                        if duplicate:
                            session.duplicate_frames += 1
                            session.last_request_ms = elapsed
                            session.consecutive_failures = 0
                        else:
                            session.frame_ids = {frame_id} if frame_id is not None else set()
                            session.received_count += 1
                            elapsed_window = received - session.window_started
                            if elapsed_window >= 1:
                                session.receive_fps = session.received_count / elapsed_window
                                session.received_count = 0
                                session.window_started = received
                            session.last_request_ms = elapsed
                            session.last_error = None
                            session.consecutive_failures = 0
                            session.capture_fps = device.metadata.get("hardware_status", {}).get("capture_fps")
                            session.rssi = device.metadata.get("hardware_status", {}).get("rssi")
                            session.acquisition_duration_ms = elapsed
                            session.completed_frames += 1
                        session.state = "RUNNING"
                    if not duplicate:
                        self.store.put(device_id, StoredFrame(
                            data, frame_id, age, datetime.now(timezone.utc), width, height
                        ))
                    delay = self.min_interval
                except Exception as exc:
                    with session.lock:
                        message = str(exc).lower()
                        if isinstance(exc, TimeoutError) or "timed out" in message:
                            category = "timeout"
                        elif "mac" in message or "identidad" in message:
                            category = "identity"
                        elif "jpeg" in message or "content-type" in message or "content-length" in message:
                            category = "invalid_frame"
                            session.incomplete_frames += 1
                        elif isinstance(exc, (URLError, OSError)):
                            category = "connection"
                        else:
                            category = "other"
                        session.errors[category] = session.errors.get(category, 0) + 1
                        if "HTTP" in str(exc) or isinstance(exc, (TimeoutError, URLError, OSError)):
                            session.connection_errors += 1
                            session.reconnects += 1
                        session.identity_valid_until = 0
                        session.last_error = str(exc)[:200]
                        session.consecutive_failures += 1
                        session.state = "DEGRADED"
                    delay = min(self.backoff_max, max(self.backoff_initial, delay * 2 or self.backoff_initial))
                    logger.warning("Adquisición de cámara %s: %s", device_id, exc)
        finally:
            with session.lock:
                session.state = "IDLE"
                session.thread = None

    def status(self, device_id):
        session = self._session(device_id)
        frame = self.store.get(device_id)
        with session.lock:
            self._expire(session)
            age = None
            image_state = "UNAVAILABLE"
            if frame:
                age = frame.frame_age_ms + int((datetime.now(timezone.utc) - frame.received_at).total_seconds() * 1000) if frame.frame_age_ms is not None else int((datetime.now(timezone.utc) - frame.received_at).total_seconds() * 1000)
                image_state = "STALE" if age > self.stale_after * 1000 else "FRESH"
            return {
                "device_id": device_id, "availability": None, "acquisition_state": session.state,
                "image_state": image_state, "image_available": frame is not None,
                "frame_id": frame.frame_id if frame else None, "frame_age_ms": age,
                "received_at": frame.received_at.isoformat() if frame else None,
                "width": frame.width if frame else None, "height": frame.height if frame else None,
                "capture_fps": session.capture_fps, "receive_fps": session.receive_fps or None,
                "rssi": session.rssi, "active_consumers": len(session.consumers),
                "last_error": session.last_error, "consecutive_failures": session.consecutive_failures,
                "last_request_ms": session.last_request_ms, "stale": image_state == "STALE",
                "status_requests": session.status_requests, "capture_requests": session.capture_requests,
                "identity_validations": session.identity_validations,
                "identity_reuses": session.identity_reuses,
                "identity_failures": session.identity_failures,
                "identity_duration_ms": session.identity_duration_ms,
                "acquisition_duration_ms": session.acquisition_duration_ms,
                "duplicate_frames": session.duplicate_frames,
                "incomplete_frames": session.incomplete_frames,
                "connection_errors": session.connection_errors,
                "reconnects": session.reconnects,
                "interval_ms": int(self.min_interval * 1000),
                "completed_frames": session.completed_frames,
                "backoff_seconds": session.backoff_seconds,
                "errors": dict(session.errors),
            }

    def shutdown_all(self):
        with self._lock:
            sessions = list(self._sessions.values())
        for session in sessions:
            session.stop_event.set()


default_manager = CameraAcquisitionManager(
    min_interval=float(os.getenv("SIAAC_CAMERA_MIN_INTERVAL", "0.5"))
)
