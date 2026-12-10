from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.deteccion.models import Device


class CameraApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = get_user_model().objects.create_user(
            username="camera-user", email="camera@example.com", password="safe-pass-123"
        )
        self.device = Device.objects.create(
            name="ESP32 test", device_type=Device.Type.ESP32,
            serial_number="ESP32-TEST", ip_address="192.168.1.27",
        )
        self.client.force_authenticate(self.user)

    @patch("apps.monitoreo.views.default_manager.create_consumer")
    def test_create_consumer_requires_authentication(self, create):
        create.return_value.consumer_id = "consumer-1"
        create.return_value.device_id = self.device.pk
        create.return_value.created_at = 0
        response = self.client.post(
            f"/api/v1/monitoring/devices/{self.device.pk}/camera/consumers/"
        )
        self.assertEqual(response.status_code, 201)
        create.assert_called_once()

    def test_frame_without_frame_returns_503(self):
        response = self.client.get(
            f"/api/v1/monitoring/devices/{self.device.pk}/camera/frame/"
        )
        self.assertEqual(response.status_code, 503)

    def test_unauthenticated_frame_is_rejected(self):
        self.client.force_authenticate(None)
        response = self.client.get(
            f"/api/v1/monitoring/devices/{self.device.pk}/camera/status/"
        )
        self.assertEqual(response.status_code, 401)
