from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    AIModelViewSet,
    DetectionEventViewSet,
    DetectionAnalyzeView,
    DetectionIngestView,
    DeviceViewSet,
)
from .inference_views import InferenceControlView, InferenceResultView

router = DefaultRouter()
router.register("devices", DeviceViewSet, basename="device")
router.register("models", AIModelViewSet, basename="ai-model")
router.register("events", DetectionEventViewSet, basename="detection-event")

urlpatterns = [
    path("events/analyze/", DetectionAnalyzeView.as_view(), name="detection-analyze"),
    path("events/ingest/", DetectionIngestView.as_view(), name="detection-ingest"),
    path("inference/devices/<int:device_id>/", InferenceControlView.as_view(), name="inference-control"),
    path("inference/devices/<int:device_id>/result/", InferenceResultView.as_view(), name="inference-result"),
    *router.urls,
]
