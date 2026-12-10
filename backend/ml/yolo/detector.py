"""Servicio de inferencia YOLO reutilizable por el backend y la Raspberry Pi."""
from __future__ import annotations

import logging
from pathlib import Path
import threading

import cv2
import numpy as np

logger = logging.getLogger(__name__)


def resolve_weights_path(weights: str) -> str:
    """Resolve an existing local model and prevent implicit downloads."""
    candidate = Path(weights).expanduser()
    if not candidate.is_absolute():
        try:
            from django.conf import settings
            candidate = Path(settings.BASE_DIR) / candidate
        except Exception:
            candidate = Path(__file__).resolve().parents[2] / candidate
    candidate = candidate.resolve()
    if not candidate.is_file():
        raise FileNotFoundError(f"Peso YOLO local no encontrado: {candidate}")
    return str(candidate)

SUPPORTED_SPECIES = {
    "bird": "bird", "ave": "bird",
    "cow": "cow", "vaca": "cow",
    "sheep": "sheep", "oveja": "sheep",
    "dog": "dog", "perro": "dog",
    "horse": "horse", "caballo": "horse",
}

SPECIES_LABELS = {
    "bird": "Ave",
    "cow": "Vaca",
    "sheep": "Oveja",
    "dog": "Perro",
    "horse": "Caballo",
}


class YoloDetector:
    """Singleton que mantiene el modelo cargado en memoria (una sola instancia)."""

    _instance: "YoloDetector | None" = None
    _model = None
    _model_lock = threading.RLock()

    def __new__(cls, *args, **kwargs):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self, weights: str = "yolo11n.pt", device: str = "cpu", confidence: float = 0.45):
        self.weights = weights
        self.device = device
        self.confidence = confidence

    def load(self):
        with self._model_lock:
            if self._model is None:
                from ultralytics import YOLO

                logger.info("Cargando modelo YOLO: %s en %s", self.weights, self.device)
                weights_path = resolve_weights_path(self.weights)
                logger.info("Cargando modelo YOLO local: %s en %s", weights_path, self.device)
                self._model = YOLO(weights_path)
        return self._model

    def predict(self, source, conf: float | None = None, classes: list[int] | None = None) -> list[dict]:
        """Ejecuta inferencia sobre una ruta, frame numpy o PIL.Image."""
        model = self.load()
        with self._model_lock:
            results = model.predict(
                source=source,
                conf=conf if conf is not None else self.confidence,
                device=self.device,
                classes=classes,
                verbose=False,
            )
        detections: list[dict] = []
        for result in results:
            names = result.names
            for box in result.boxes:
                x1, y1, x2, y2 = [round(float(v), 2) for v in box.xyxy[0].tolist()]
                class_id = int(box.cls[0])
                detections.append(
                    {
                        "class_id": class_id,
                        "object_class": SUPPORTED_SPECIES.get(
                            str(names.get(class_id, str(class_id))).lower()
                        ),
                        "confidence": round(float(box.conf[0]), 4),
                        "bbox": [x1, y1, x2, y2],
                    }
                )
        return [detection for detection in detections if detection["object_class"]]

    def annotated_frame(self, frame: np.ndarray, detections: list[dict]) -> np.ndarray:
        """Dibuja cajas y etiquetas sobre el frame (para streaming MJPEG)."""
        output = frame.copy()
        for det in detections:
            x1, y1, x2, y2 = map(int, det["bbox"])
            label = f"{SPECIES_LABELS.get(det['object_class'], 'No identificado')} {det['confidence']:.0%}"
            cv2.rectangle(output, (x1, y1), (x2, y2), (0, 200, 0), 2)
            cv2.putText(
                output, label, (x1, max(y1 - 8, 12)),
                cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 200, 0), 2, cv2.LINE_AA,
            )
        return output

    def process_image(self, image_path: str, output_path: str | None = None) -> list[dict]:
        detections = self.predict(image_path)
        if output_path:
            frame = cv2.imread(image_path)
            cv2.imwrite(output_path, self.annotated_frame(frame, detections))
        return detections


def get_detector() -> YoloDetector:
    """Construye el detector con la configuración de Django si está disponible."""
    try:
        from django.conf import settings

        return YoloDetector(settings.YOLO_MODEL_PATH, settings.YOLO_DEVICE, settings.YOLO_CONFIDENCE)
    except Exception:
        return YoloDetector()


if __name__ == "__main__":
    import argparse
    import json

    parser = argparse.ArgumentParser(description="Prueba local del detector YOLO")
    parser.add_argument("image", help="Ruta de la imagen a analizar")
    parser.add_argument("--weights", default="ml/yolo/weights/yolo11n.pt")
    parser.add_argument("--output", default=None)
    args = parser.parse_args()

    detector = YoloDetector(args.weights)
    print(json.dumps(detector.process_image(args.image, args.output), indent=2, ensure_ascii=False))
