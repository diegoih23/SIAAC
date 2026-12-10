from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.nucleo.permissions import IsOperatorOrAdmin

from .inference_manager import default_inference_manager
from .models import Device


def _device(request, device_id):
    device = Device.objects.filter(pk=device_id).first()
    if not device:
        return None
    # Device-level authorization is deliberately conservative until zone ACLs
    # are introduced: only operators/admins can control workers.
    if not request.user.is_staff and getattr(request.user, "role", None) not in {"ADMIN", "OPERATOR"}:
        return None
    return device


class InferenceControlView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, device_id):
        if _device(request, device_id) is None:
            return Response({"detail": "Dispositivo no disponible."}, status=status.HTTP_404_NOT_FOUND)
        return Response(default_inference_manager.status(device_id))

    def post(self, request, device_id):
        if not IsOperatorOrAdmin().has_permission(request, self):
            return Response({"detail": "Se requiere rol de operador o administrador."},
                            status=status.HTTP_403_FORBIDDEN)
        if _device(request, device_id) is None:
            return Response({"detail": "Dispositivo no disponible."}, status=status.HTTP_404_NOT_FOUND)
        default_inference_manager.start(device_id)
        return Response(default_inference_manager.status(device_id), status=status.HTTP_202_ACCEPTED)

    def delete(self, request, device_id):
        if not IsOperatorOrAdmin().has_permission(request, self):
            return Response({"detail": "Se requiere rol de operador o administrador."},
                            status=status.HTTP_403_FORBIDDEN)
        if _device(request, device_id) is None:
            return Response({"detail": "Dispositivo no disponible."}, status=status.HTTP_404_NOT_FOUND)
        default_inference_manager.stop(device_id)
        return Response(default_inference_manager.status(device_id))


class InferenceResultView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, device_id):
        if _device(request, device_id) is None:
            return Response({"detail": "Dispositivo no disponible."}, status=status.HTTP_404_NOT_FOUND)
        result = default_inference_manager.result_store.get(device_id)
        if result is None:
            return Response({"device_id": device_id, "status": "UNAVAILABLE"})
        return Response({
            "device_id": result.device_id,
            "frame_id": result.frame_id,
            "frame_key": result.frame_key,
            "received_at": result.received_at.isoformat(),
            "inferred_at": result.inferred_at.isoformat(),
            "width": result.width,
            "height": result.height,
            "detections": [dict(item) for item in result.detections],
            "decode_duration_ms": result.decode_duration_ms,
            "inference_duration_ms": result.inference_duration_ms,
            "total_duration_ms": result.total_duration_ms,
            "age_at_start_ms": result.age_at_start_ms,
            "age_at_end_ms": result.age_at_end_ms,
            "status": result.status,
        })
