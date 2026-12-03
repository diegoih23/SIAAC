# Diagnóstico físico SIAAC / ESP32-S3 N16R8

Proyecto independiente del firmware principal. No inicializa cámara ni red MQTT.

## Preparación

1. Copia `include/config.example.h` como `include/config.h`.
2. Configura una red WiFi de 2.4 GHz.
3. Revisa el puerto con `pio device list`.
4. Ejecuta `pio run`.

El buzzer se prueba únicamente con la opción `5` del monitor serial y se apaga automáticamente después de 250 ms.

## Pines

- PIR OUT: GPIO 21.
- Base del 2N2222: GPIO 47 mediante 1 kΩ.
- Buzzer: permanece apagado al iniciar.
- Cámara: deshabilitada hasta confirmar sensor y pinout FPC.

## Monitor serial

```bash
pio device monitor -b 115200
```

La opción `5` hace una prueba breve del buzzer. La opción `6` informa que la cámara aún no está disponible.
