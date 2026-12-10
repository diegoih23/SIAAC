"""Almacenamiento del último frame de cámara.

La implementación actual vive en un único proceso Django. La interfaz permite
reemplazarla por Redis sin cambiar el adquisidor ni las vistas.
"""
from dataclasses import dataclass
from datetime import datetime
from threading import RLock
from typing import Optional


@dataclass(frozen=True)
class StoredFrame:
    data: bytes
    frame_id: Optional[int]
    frame_age_ms: Optional[int]
    received_at: datetime
    width: int
    height: int


class CameraStore:
    def __init__(self):
        self._frames = {}
        self._lock = RLock()

    def put(self, device_id, frame: StoredFrame):
        with self._lock:
            self._frames[device_id] = frame

    def get(self, device_id):
        with self._lock:
            return self._frames.get(device_id)

    def clear(self, device_id):
        with self._lock:
            self._frames.pop(device_id, None)


default_camera_store = CameraStore()
