# Conexionado del nodo ESP32

## Componentes

| Componente | Modelo sugerido | Alimentación |
| --- | --- | --- |
| Microcontrolador | ESP32-S3 N16R8 (DevKitC-1) | 5 V / 500 mA |
| Sensor de movimiento | HC-SR501 (PIR) | 5 V |
| Buzzer | Buzzer activo 5 V + 2N2222 | 5 V |
| Cámara nocturna | Módulo IR-CUT 1080p (conectada a la Raspberry Pi) | 5 V |
| Fuente | 12 V 3 A + regulador 5 V 3 A (LM2596) | — |

## Tabla de pines

| Señal | GPIO ESP32 | Conexión |
| --- | --- | --- |
| PIR OUT | GPIO 21 | Salida digital del HC-SR501 |
| Buzzer | GPIO 47 | Base del 2N2222 mediante resistencia de 1 kΩ |
| LED de estado | GPIO 48 | LED RGB integrado |
| GND común | GND | GND de todos los módulos y de la fuente |

## Recomendaciones eléctricas

1. Alimentar el ESP32 y los sensores desde una fuente de **5 V regulada**; no
   usar el puerto USB de la computadora para la sirena.
2. Usar un **relé o transistor** para la bocina y las luces: nunca conectar la
   carga directamente al GPIO (máximo ~12 mA por pin).
3. Colocar un **diodo flyback** (1N4007) en paralelo con cargas inductivas.
4. Mantener el PIR alejado de fuentes de calor y del módulo WiFi para evitar
   falsos positivos; ajustar los potenciómetros de sensibilidad y retardo.
5. Instalar un **fusible** en la línea de 12 V y una protección contra
   inversión de polaridad.
6. El PIR requiere ~30 s de calibración al encender (configurable en
   `PIR_WARMUP_MS`).

## Diagrama lógico

```
   Fuente 12V ── fusible ──┬── relé sirena ── sirena 12V
                           ├── relé luz ───── reflector 12V
                           └── LM2596 ── 5V ── ESP32 / PIR

    ESP32-S3 GPIO47 ── 1kΩ ── base 2N2222
    ESP32-S3 GPIO21 ── PIR OUT
    2N2222 emisor ── GND
    2N2222 colector ── buzzer (-)
    buzzer (+) ── 5V
    base ── 10kΩ ── GND
   GND común en todos los módulos
```

## Comunicación

- **HTTP:** lecturas PIR y heartbeat hacia Django (`/monitoring/readings/ingest/`).
- **MQTT:** comandos del backend en `siaac/zones/<zona>/commands`
  (`{"action":"BOTH","duration_seconds":15}`).
- **WiFi:** 2.4 GHz únicamente (el ESP32 no soporta 5 GHz).
