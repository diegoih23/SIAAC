"""Funciones auxiliares compartidas."""
import uuid


def generate_device_token() -> str:
    """Token único para emparejar un ESP32 / Raspberry Pi con la plataforma."""
    return uuid.uuid4().hex
