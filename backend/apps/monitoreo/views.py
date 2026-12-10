"""Módulo 3: consulta de lecturas, cámaras e ingesta desde hardware."""
from django.conf import settings
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.nucleo.permissions import IsAdminOrReadOnly

from .models import Camera, SensorReading
from .serializers import CameraSerializer, SensorReadingSerializer
from .services import broadcast_to_zone
from .camera_acquisition import default_manager
from apps.deteccion.models import Device


class CameraViewSet(viewsets.ModelViewSet):
    queryset = Camera.objects.select_related("zone")
    serializer_class = CameraSerializer
    permission_classes = [IsAdminOrReadOnly]
    filterset_fields = ["zone", "status", "has_night_vision"]

    @action(detail=True, methods=["post"])
    def snapshot(self, request, pk=None):
        camera = self.get_object()
        # La captura real la realiza el servicio de la Raspberry Pi.
        return Response({"detail": f"Captura solicitada a {camera.name}."}, status=202)


class SensorReadingViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = SensorReading.objects.select_related("zone", "device")
    serializer_class = SensorReadingSerializer
    permission_classes = [IsAuthenticated]
    filterset_fields = ["zone", "device", "sensor_type"]
    ordering_fields = ["recorded_at", "value"]

    @action(detail=False, methods=["get"])
    def latest(self, request):
        zone_id = request.query_params.get("zone")
        qs = self.get_queryset()
        if zone_id:
            qs = qs.filter(zone_id=zone_id)
        seen, result = set(), []
        for reading in qs.order_by("zone_id", "sensor_type", "-recorded_at"):
            key = (reading.zone_id, reading.sensor_type)
            if key not in seen:
                seen.add(key)
                result.append(SensorReadingSerializer(reading).data)
        return Response(result)


class SensorIngestView(APIView):
    """Endpoint para que ESP32 / Raspberry Pi envíen lecturas."""

    permission_classes = [AllowAny]

    def post(self, request):
        api_key = request.headers.get("X-Device-Key", "")
        if api_key != settings.DEVICE_API_KEY:
            return Response({"detail": "Dispositivo no autorizado."}, status=status.HTTP_401_UNAUTHORIZED)

        serializer = SensorReadingSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        reading = serializer.save(recorded_at=serializer.validated_data.get("recorded_at") or timezone.now())
        broadcast_to_zone(reading.zone_id, "sensor.reading", SensorReadingSerializer(reading).data)
        return Response(serializer.data, status=status.HTTP_201_CREATED)


def _camera_device(pk):
    return Device.objects.select_related("zone").get(pk=pk, device_type=Device.Type.ESP32)


class CameraConsumerView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, device_id):
        try:
            device = _camera_device(device_id)
        except Device.DoesNotExist:
            return Response({"detail": "Dispositivo no encontrado."}, status=404)
        consumer = default_manager.create_consumer(device, request.user)
        from django.utils import timezone
        return Response({
            "consumer_id": consumer.consumer_id,
            "device_id": consumer.device_id,
            "created_at": timezone.now().isoformat(),
            "expires_in": default_manager.ttl,
        }, status=201)

    def patch(self, request, device_id, consumer_id):
        consumer = default_manager.renew_consumer(device_id, consumer_id, request.user)
        if not consumer:
            return Response({"detail": "Sesión no encontrada o no pertenece al usuario."}, status=404)
        return Response({"consumer_id": consumer.consumer_id, "expires_in": default_manager.ttl})

    def delete(self, request, device_id, consumer_id):
        if not default_manager.remove_consumer(device_id, consumer_id, request.user):
            return Response({"detail": "Sesión no encontrada o no pertenece al usuario."}, status=404)
        return Response(status=204)


class CameraStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, device_id):
        try:
            device = _camera_device(device_id)
        except Device.DoesNotExist:
            return Response({"detail": "Dispositivo no encontrado."}, status=404)
        result = default_manager.status(device.pk)
        result["availability"] = device.status
        return Response(result)


class CameraFrameView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, device_id):
        try:
            _camera_device(device_id)
        except Device.DoesNotExist:
            return Response({"detail": "Dispositivo no encontrado."}, status=404)
        frame = default_manager.store.get(device_id)
        if not frame:
            return Response({"detail": "No existe una imagen válida disponible."}, status=503)
        from django.http import HttpResponse
        response = HttpResponse(frame.data, content_type="image/jpeg")
        response["Cache-Control"] = "no-store"
        response["X-Device-ID"] = str(device_id)
        response["X-Frame-ID"] = "" if frame.frame_id is None else str(frame.frame_id)
        response["X-Frame-Age-Ms"] = "" if frame.frame_age_ms is None else str(frame.frame_age_ms)
        response["X-Received-At"] = frame.received_at.isoformat()
        age = frame.frame_age_ms
        if age is not None:
            age += int((timezone.now() - frame.received_at).total_seconds() * 1000)
        response["X-Image-State"] = "STALE" if age is not None and age > default_manager.stale_after * 1000 else "FRESH"
        return response
