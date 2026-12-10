import os
from pathlib import Path
from unittest.mock import patch

import pytest

from ml.yolo.detector import YoloDetector, resolve_weights_path


def test_relative_model_path_resolves_from_django_base_dir():
    with patch.dict(os.environ, {"DJANGO_SETTINGS_MODULE": "config.settings.development"}):
        import django
        django.setup()
    resolved = Path(resolve_weights_path("ml/yolo/weights/yolo11n.pt"))
    assert resolved.is_absolute()
    assert resolved.name == "yolo11n.pt"
    assert resolved.is_file()


def test_absolute_model_path_is_preserved():
    path = Path(__file__).resolve().parent / "weights" / "yolo11n.pt"
    assert Path(resolve_weights_path(str(path))) == path.resolve()


def test_missing_model_fails_before_yolo_constructor():
    detector = YoloDetector("/tmp/siaac-model-does-not-exist.pt")
    with patch("ultralytics.YOLO") as constructor:
        with pytest.raises(FileNotFoundError):
            detector.load()
    constructor.assert_not_called()
