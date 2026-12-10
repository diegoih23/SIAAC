import time
from datetime import datetime, timezone
from unittest.mock import Mock, patch

from django.test import SimpleTestCase

from apps.monitoreo.camera_acquisition import CameraAcquisitionManager
from apps.monitoreo.camera_store import CameraStore, StoredFrame


class CameraAcquisitionUnitTests(SimpleTestCase):
    def test_store_replaces_only_last_frame(self):
        store = CameraStore()
        first = StoredFrame(b"one", 1, 0, datetime.now(timezone.utc), 320, 240)
        second = StoredFrame(b"two", 2, 0, datetime.now(timezone.utc), 320, 240)
        store.put(4, first)
        store.put(4, second)
        self.assertEqual(store.get(4), second)

    def test_sessions_are_owned_and_expire(self):
        manager = CameraAcquisitionManager(ttl=0.01)
        device = Mock(pk=4)
        user = Mock(pk=7)
        with patch.object(manager, "_run"):
            consumer = manager.create_consumer(device, user)
        self.assertIsNotNone(manager.renew_consumer(4, consumer.consumer_id, user))
        other = Mock(pk=8)
        self.assertIsNone(manager.renew_consumer(4, consumer.consumer_id, other))
        time.sleep(0.02)
        manager.status(4)
        self.assertEqual(manager.status(4)["active_consumers"], 0)

    def test_two_consumers_share_one_session(self):
        manager = CameraAcquisitionManager()
        device = Mock(pk=4)
        first, second = Mock(pk=1), Mock(pk=2)
        with patch.object(manager, "_run") as runner:
            manager.create_consumer(device, first)
            manager._session(4).thread = Mock(is_alive=lambda: True)
            manager.create_consumer(device, second)
        self.assertEqual(runner.call_count, 1)

    def test_status_marks_stale_frame(self):
        manager = CameraAcquisitionManager(stale_after=1)
        frame = StoredFrame(
            b"jpeg", 9, 2000, datetime.now(timezone.utc), 320, 240
        )
        manager.store.put(4, frame)
        self.assertEqual(manager.status(4)["image_state"], "STALE")

    def test_shutdown_signals_workers(self):
        manager = CameraAcquisitionManager()
        session = manager._session(4)
        manager.shutdown_all()
        self.assertTrue(session.stop_event.is_set())

    @patch("apps.monitoreo.camera_acquisition.probe_device_status")
    def test_identity_is_reused_within_ttl(self, probe):
        probe.return_value = {"ok": True, "data": {"mac": "AA:BB:CC", "rssi": -40}}
        manager = CameraAcquisitionManager(identity_ttl=30)
        device = Mock(pk=4, ip_address="192.168.1.27", metadata={"mac": "aabbcc"})
        session = manager._session(4)
        self.assertTrue(manager._ensure_identity(device, session))
        self.assertTrue(manager._ensure_identity(device, session))
        self.assertEqual(probe.call_count, 1)
        self.assertEqual(session.status_requests, 1)
        self.assertEqual(session.identity_reuses, 1)

    @patch("apps.monitoreo.camera_acquisition.probe_device_status")
    def test_identity_expires_and_ip_change_invalidates(self, probe):
        probe.return_value = {"ok": True, "data": {"mac": "AA:BB:CC"}}
        manager = CameraAcquisitionManager(identity_ttl=0)
        device = Mock(pk=4, ip_address="192.168.1.27", metadata={"mac": "aabbcc"})
        session = manager._session(4)
        manager._ensure_identity(device, session)
        device.ip_address = "192.168.1.28"
        manager._ensure_identity(device, session)
        self.assertEqual(probe.call_count, 2)

    @patch("apps.monitoreo.camera_acquisition.probe_device_status")
    def test_identity_mismatch_is_rejected(self, probe):
        probe.return_value = {"ok": True, "data": {"mac": "11:22:33"}}
        manager = CameraAcquisitionManager()
        device = Mock(pk=4, ip_address="192.168.1.27", metadata={"mac": "aabbcc"})
        with self.assertRaises(ValueError):
            manager._ensure_identity(device, manager._session(4))
        self.assertEqual(manager.status(4)["identity_failures"], 1)

    def test_interval_is_configurable_without_changing_default(self):
        self.assertEqual(CameraAcquisitionManager().min_interval, 0.5)
        self.assertEqual(CameraAcquisitionManager(min_interval=0.5).status(4)["interval_ms"], 500)
        self.assertEqual(CameraAcquisitionManager(min_interval=0.2).status(4)["interval_ms"], 200)
