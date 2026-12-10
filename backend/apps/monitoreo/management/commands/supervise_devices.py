"""Supervisor autónomo de dispositivos físicos autorizados."""
import logging
import fcntl
import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections
from django.utils import timezone

from apps.deteccion.models import Device
from apps.deteccion.serializers import DeviceSerializer
from apps.monitoreo.services import broadcast_global, probe_device_status

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Supervisa ESP32 autorizadas sin depender del frontend."

    def add_arguments(self, parser):
        parser.add_argument("--once", action="store_true")
        parser.add_argument("--interval", type=float, default=15.0)

    def handle(self, *args, **options):
        interval = max(5.0, options["interval"])
        lock = open("/tmp/siaac-device-supervisor.lock", "w")
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            self.stderr.write("Ya existe un supervisor activo.")
            return
        while True:
            self.check_devices()
            if options["once"]:
                return
            time.sleep(interval)

    def check_devices(self):
        close_old_connections()
        devices = Device.objects.filter(
            device_type=Device.Type.ESP32,
            metadata__hardware_monitoring_enabled=True,
        ).select_related("zone")
        for device in devices:
            result = probe_device_status(device, timeout=3.0)
            previous = device.status
            if result["ok"]:
                changed = previous != Device.Status.ONLINE
                device.status = Device.Status.ONLINE
                device.last_seen = timezone.now()
                updates = ["last_seen"]
                if changed:
                    updates.append("status")
                if device.metadata.get("hardware_status") != result["data"]:
                    device.metadata = {**device.metadata, "hardware_status": result["data"]}
                    updates.append("metadata")
                device.save(update_fields=[*updates, "updated_at"])
                if changed:
                    broadcast_global("device.status", DeviceSerializer(device).data)
                    logger.info("Dispositivo %s recuperado", device.serial_number)
            else:
                logger.warning("Fallo de comunicación con %s: %s", device.serial_number, result["error"])
                if previous != Device.Status.OFFLINE:
                    device.status = Device.Status.OFFLINE
                    device.save(update_fields=["status", "updated_at"])
                    broadcast_global("device.status", DeviceSerializer(device).data)
