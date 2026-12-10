"""Resultados efímeros de inferencia, limitados a un resultado por dispositivo."""
from dataclasses import dataclass
from datetime import datetime
from threading import RLock


@dataclass(frozen=True)
class InferenceResult:
    device_id: int
    frame_id: int | None
    frame_key: str
    received_at: datetime
    inferred_at: datetime
    width: int
    height: int
    detections: tuple
    decode_duration_ms: int
    inference_duration_ms: int
    total_duration_ms: int
    age_at_start_ms: int | None
    age_at_end_ms: int | None
    status: str = "OK"


class InferenceStore:
    def __init__(self):
        self._results = {}
        self._lock = RLock()

    def put(self, result):
        with self._lock:
            self._results[result.device_id] = result

    def get(self, device_id):
        with self._lock:
            return self._results.get(device_id)

    def clear(self, device_id):
        with self._lock:
            self._results.pop(device_id, None)


default_inference_store = InferenceStore()
