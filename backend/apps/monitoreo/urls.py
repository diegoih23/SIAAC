from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    CameraConsumerView, CameraFrameView, CameraStatusView,
    CameraViewSet, SensorIngestView, SensorReadingViewSet,
)

router = DefaultRouter()
router.register("cameras", CameraViewSet, basename="camera")
router.register("readings", SensorReadingViewSet, basename="sensor-reading")

urlpatterns = [
    path("readings/ingest/", SensorIngestView.as_view(), name="sensor-ingest"),
    path("devices/<int:device_id>/camera/consumers/", CameraConsumerView.as_view()),
    path("devices/<int:device_id>/camera/consumers/<str:consumer_id>/", CameraConsumerView.as_view()),
    path("devices/<int:device_id>/camera/status/", CameraStatusView.as_view()),
    path("devices/<int:device_id>/camera/frame/", CameraFrameView.as_view()),
    *router.urls,
]
