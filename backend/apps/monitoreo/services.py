"""Publicación de datos en tiempo real a los WebSocket del frontend."""
import ipaddress
import json
from urllib.error import URLError, HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer


def probe_device_status(device, timeout: float = 3.0) -> dict:
    """Consulta un ESP32 registrado, nunca una dirección proporcionada por el cliente."""
    if not device.ip_address:
        return {"ok": False, "error": "El dispositivo no tiene IP registrada."}
    try:
        address = ipaddress.ip_address(str(device.ip_address))
        if not (
            address.version == 4
            and address.is_private
            and not address.is_loopback
            and not address.is_link_local
            and not address.is_reserved
        ):
            return {"ok": False, "error": "La IP del dispositivo no pertenece a la red privada."}
    except ValueError:
        return {"ok": False, "error": "IP registrada inválida."}
    request = Request(f"http://{address}/status", headers={"Accept": "application/json"})
    try:
        class NoRedirect(HTTPRedirectHandler):
            def redirect_request(self, req, fp, code, msg, headers, newurl):
                return None

        with build_opener(NoRedirect).open(request, timeout=timeout) as response:
            if response.status != 200:
                return {"ok": False, "error": f"HTTP {response.status}"}
            data = json.loads(response.read().decode("utf-8"))
            expected_mac = str(device.metadata.get("mac", "")).replace(":", "").lower()
            actual_mac = str(data.get("mac", "")).replace(":", "").lower()
            if expected_mac and actual_mac != expected_mac:
                return {"ok": False, "error": "La MAC recibida no coincide con el dispositivo registrado."}
            return {"ok": True, "data": data}
    except (HTTPError, URLError, TimeoutError, ValueError, json.JSONDecodeError) as exc:
        return {"ok": False, "error": str(exc)[:200]}


def broadcast_to_zone(zone_id: int, event_type: str, payload: dict) -> None:
    layer = get_channel_layer()
    if layer is None:
        return
    async_to_sync(layer.group_send)(
        f"zone_{zone_id}",
        {"type": "zone.event", "event": event_type, "payload": payload},
    )


def broadcast_global(event_type: str, payload: dict) -> None:
    layer = get_channel_layer()
    if layer is None:
        return
    async_to_sync(layer.group_send)(
        "monitoring",
        {"type": "zone.event", "event": event_type, "payload": payload},
    )
