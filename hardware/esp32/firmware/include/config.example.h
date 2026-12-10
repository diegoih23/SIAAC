// Copiar este archivo como config.h y ajustar los valores del prototipo.
#pragma once

// ------------------------- Red -------------------------
#define WIFI_SSID       "NOMBRE_DE_RED_2_4_GHZ"
#define WIFI_PASSWORD   "CAMBIAR_CONTRASENA_LOCAL"

// ---------------------- Backend SIAAC ------------------
// IP de la computadora que ejecuta Django (no usar localhost en el ESP32)
#define API_HOST        "192.168.1.100"
#define API_PORT        8000
#define API_BASE_PATH   "/api/v1"
#define DEVICE_SERIAL   "ESP32-SIAAC-001"
#define DEVICE_API_KEY  "CAMBIAR_CLAVE_LOCAL"
#define ZONE_ID         1

// ------------------------- MQTT ------------------------
#define MQTT_HOST       "192.168.1.100"
#define MQTT_PORT       1883
#define MQTT_CLIENT_ID  "siaac-esp32-001"
#define MQTT_TOPIC_CMD  "siaac/zones/1/commands"
#define MQTT_TOPIC_HB   "siaac/zones/1/heartbeat"

// ------------------------- Pines -----------------------
#define PIN_PIR         21   // HC-SR501 OUT
#define PIN_BUZZER      47   // Base 2N2222 mediante resistencia de 1 kΩ
#define PIN_LIGHT       -1   // No hay luz física conectada en este montaje
#define PIN_LED_STATUS  48   // LED RGB integrado del DevKitC-1

// ---------------------- Comportamiento -----------------
#define PIR_WARMUP_MS       30000UL  // Calibración del PIR al iniciar
#define PIR_COOLDOWN_MS     8000UL   // Evita lecturas duplicadas
#define HEARTBEAT_MS        60000UL  // Latido hacia el backend
#define DEFAULT_SIREN_MS    15000UL  // Duración por defecto de la sirena

// ------------------------ Cámara ESP32-CAM ----------------
// Cambiar a 1 únicamente si la placa tiene una cámara compatible.
#define SIAAC_CAMERA_ENABLED 0
#define CAMERA_FRAME_SIZE    FRAMESIZE_VGA
#define CAMERA_JPEG_QUALITY  12

// Pinout pendiente: la cámara FPC integrada no debe usar el pinout
// AI-Thinker ESP32-CAM sin confirmar el modelo exacto del sensor y la placa.
#define CAM_PIN_PWDN         32
#define CAM_PIN_RESET        -1
#define CAM_PIN_XCLK         0
#define CAM_PIN_SIOD         26
#define CAM_PIN_SIOC         27
#define CAM_PIN_D7           35
#define CAM_PIN_D6           34
#define CAM_PIN_D5           39
#define CAM_PIN_D4           36
#define CAM_PIN_D3           21
#define CAM_PIN_D2           19
#define CAM_PIN_D1           18
#define CAM_PIN_D0           5
#define CAM_PIN_VSYNC        25
#define CAM_PIN_HREF         23
#define CAM_PIN_PCLK         22
