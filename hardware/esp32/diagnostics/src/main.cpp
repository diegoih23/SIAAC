#include <Arduino.h>
#include <inttypes.h>
#include <WiFi.h>
#include <WebServer.h>
#include <esp_chip_info.h>
#include <esp_system.h>
#include "config.h"

namespace {
bool pirWarmed = false;
bool lastPirState = false;
bool buzzerActive = false;
bool wifiAttempted = false;
unsigned long bootAt = 0;
unsigned long lastPirEvent = 0;
unsigned long buzzerUntil = 0;
unsigned long wifiStartedAt = 0;
unsigned long motionCount = 0;
WebServer server(80);
bool httpStarted = false;
bool scanRunning = false;
unsigned long scanStartedAt = 0;
String wifiFailure = "sin intento";

const char* disconnectReason(int reason) {
  switch (reason) {
    case 15: return "clave incorrecta";
    case 201: return "red no encontrada";
    case 202: return "autenticacion fallida";
    case 203: return "asociacion fallida";
    case 204: return "tiempo de handshake agotado";
    case 205: return "fallo de conexion";
    default: return "motivo no clasificado";
  }
}

const char* authName(uint8_t encryption) {
  switch (encryption) {
    case WIFI_AUTH_OPEN: return "abierta";
    case WIFI_AUTH_WEP: return "WEP";
    case WIFI_AUTH_WPA_PSK: return "WPA";
    case WIFI_AUTH_WPA2_PSK: return "WPA2";
    case WIFI_AUTH_WPA_WPA2_PSK: return "WPA/WPA2";
    case WIFI_AUTH_WPA2_ENTERPRISE: return "WPA2-Enterprise";
    case WIFI_AUTH_WPA3_PSK: return "WPA3";
    case WIFI_AUTH_WPA2_WPA3_PSK: return "WPA2/WPA3";
    default: return "desconocida";
  }
}

void onWiFiEvent(WiFiEvent_t event, WiFiEventInfo_t info) {
  switch (event) {
    case ARDUINO_EVENT_WIFI_STA_START:
      Serial.println(F("[WIFI] interfaz STA iniciada"));
      break;
    case ARDUINO_EVENT_WIFI_STA_CONNECTED:
      Serial.println(F("[WIFI] asociacion completada; esperando IP"));
      wifiFailure = "asociado, esperando IP";
      break;
    case ARDUINO_EVENT_WIFI_STA_GOT_IP:
      Serial.printf("[WIFI] IP asignada: %s | gateway: %s | mascara: %s\n",
        WiFi.localIP().toString().c_str(), WiFi.gatewayIP().toString().c_str(),
        WiFi.subnetMask().toString().c_str());
      wifiFailure = "ninguno";
      break;
    case ARDUINO_EVENT_WIFI_STA_DISCONNECTED:
      wifiFailure = String(disconnectReason(info.wifi_sta_disconnected.reason));
      Serial.printf("[WIFI] desconectado: razon %d (%s)\n",
        info.wifi_sta_disconnected.reason, disconnectReason(info.wifi_sta_disconnected.reason));
      break;
    default:
      break;
  }
}

void printScanResults(int count) {
  if (count < 0) {
    Serial.printf("[WIFI] escaneo fallo: %d\n", count);
    scanRunning = false;
    return;
  }
  bool configuredFound = false;
  Serial.printf("\n[WIFI] redes detectadas: %d\n", count);
  for (int i = 0; i < count; ++i) {
    const String ssid = WiFi.SSID(i);
    const bool match = ssid == WIFI_SSID;
    configuredFound = configuredFound || match;
    Serial.printf("  %d. SSID: %s | RSSI: %d dBm | canal: %d | seguridad: %s%s\n",
      i + 1, ssid.c_str(), static_cast<int>(WiFi.RSSI(i)), static_cast<int>(WiFi.channel(i)),
      authName(WiFi.encryptionType(i)), match ? " | SSID configurado" : "");
  }
  Serial.printf("[WIFI] SSID configurado: %s\n",
    configuredFound ? "encontrado" : "NO encontrado");
  WiFi.scanDelete();
  scanRunning = false;
}

void requestWiFiScan() {
  if (scanRunning) {
    Serial.println(F("[WIFI] escaneo ya en curso"));
    return;
  }
  const int result = WiFi.scanNetworks(true, true);
  scanRunning = result == WIFI_SCAN_RUNNING;
  scanStartedAt = millis();
  if (result == WIFI_SCAN_FAILED) {
    Serial.println(F("[WIFI] no se pudo iniciar el escaneo"));
    scanRunning = false;
  } else if (!scanRunning && result >= 0) {
    printScanResults(result);
  } else {
    Serial.println(F("[WIFI] escaneo iniciado; no bloqueante"));
  }
}

void serviceWiFiScan() {
  if (!scanRunning) return;
  const int result = WiFi.scanComplete();
  if (result == WIFI_SCAN_RUNNING) {
    if (millis() - scanStartedAt > WIFI_TIMEOUT_MS) {
      WiFi.scanDelete();
      scanRunning = false;
      Serial.println(F("[WIFI] escaneo agotado"));
    }
  } else if (result >= 0) {
    printScanResults(result);
  } else {
    Serial.printf("[WIFI] escaneo finalizo con error: %d\n", result);
    scanRunning = false;
  }
}

void printMenu() {
  Serial.println(F("\n===================================="));
  Serial.println(F("       SIAAC HARDWARE DIAGNOSTICS"));
  Serial.println(F("===================================="));
  Serial.println(F("1. Informacion de la placa"));
  Serial.println(F("2. Estado de memoria Flash y PSRAM"));
  Serial.println(F("3. Estado de conexion WiFi"));
  Serial.println(F("4. Diagnostico del sensor PIR"));
  Serial.println(F("5. Diagnostico del buzzer"));
  Serial.println(F("6. Estado de camara"));
  Serial.println(F("7. Estado general"));
  Serial.println(F("8. Reconectar WiFi"));
  Serial.println(F("9. Mostrar menu"));
  Serial.println(F("0. Escanear redes WiFi"));
  Serial.println(F("Seleccione una opcion:"));
}

void printBoardInfo() {
  esp_chip_info_t chip;
  esp_chip_info(&chip);
  Serial.printf("\n[PLACA] modelo ESP32-S3 / revision %d\n", chip.revision);
  Serial.printf("[PLACA] nucleos: %d | frecuencia: %" PRIu32 " MHz\n", chip.cores, getCpuFrequencyMhz());
  Serial.printf("[PLACA] Flash: %" PRIu32 " bytes\n", ESP.getFlashChipSize());
  Serial.printf("[PLACA] PSRAM: %s (%" PRIu32 " bytes)\n", psramFound() ? "disponible" : "no disponible", ESP.getPsramSize());
  Serial.printf("[PLACA] RAM libre: %" PRIu32 " bytes\n", ESP.getFreeHeap());
  Serial.printf("[PLACA] MAC: %s\n", WiFi.macAddress().c_str());
  Serial.printf("[PLACA] reinicio: %d\n", static_cast<int>(esp_reset_reason()));
  Serial.printf("[PLACA] uptime: %lu s\n", (millis() - bootAt) / 1000UL);
}

void printMemoryInfo() {
  Serial.printf("\n[MEMORIA] Flash detectada: %" PRIu32 " bytes\n", ESP.getFlashChipSize());
  Serial.printf("[MEMORIA] PSRAM detectada: %s\n", psramFound() ? "SI" : "NO");
  Serial.printf("[MEMORIA] PSRAM libre: %" PRIu32 " bytes\n", ESP.getFreePsram());
  Serial.printf("[MEMORIA] heap libre: %" PRIu32 " bytes\n", ESP.getFreeHeap());
}

void startWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  Serial.printf("[WIFI] MAC STA: %s\n", WiFi.macAddress().c_str());
  WiFi.disconnect(false, true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  wifiStartedAt = millis();
  wifiAttempted = true;
  wifiFailure = "conectando";
  Serial.printf("[WIFI] iniciando conexion 2.4 GHz a SSID configurado (longitud %u)\n",
    static_cast<unsigned>(strlen(WIFI_SSID)));
}

void serviceWiFi() {
  if (!wifiAttempted) return;
  if (WiFi.status() == WL_CONNECTED) {
    if (!httpStarted) {
      server.on("/", HTTP_GET, []() {
        String body = F("<!doctype html><meta charset='utf-8'><title>SIAAC</title><h1>SIAAC / ESP32-S3</h1><p>Diagnóstico activo.</p><ul><li><a href='/status'>/status</a></li><li><a href='/health'>/health</a></li></ul>");
        server.send(200, "text/html; charset=utf-8", body);
      });
      server.on("/status", HTTP_GET, []() {
        String body = F("{\"chip\":\"ESP32-S3\",\"flash_bytes\":");
        body += ESP.getFlashChipSize();
        body += F(",\"psram_detected\":");
        body += psramFound() ? F("true") : F("false");
        body += F(",\"psram_bytes\":");
        body += ESP.getPsramSize();
        body += F(",\"free_heap\":");
        body += ESP.getFreeHeap();
        body += F(",\"mac\":\"");
        body += WiFi.macAddress();
        body += F("\",\"ip\":\"");
        body += WiFi.localIP().toString();
        body += F("\",\"rssi\":");
        body += WiFi.RSSI();
        body += F(",\"gateway\":\"");
        body += WiFi.gatewayIP().toString();
        body += F("\",\"subnet\":\"");
        body += WiFi.subnetMask().toString();
        body += F("\",\"wifi_failure\":\"");
        body += wifiFailure;
        body += F("\"");
        body += F(",\"pir_warmed\":");
        body += pirWarmed ? F("true") : F("false");
        body += F(",\"motion_count\":");
        body += motionCount;
        body += F(",\"camera\":\"disabled\"}");
        server.send(200, "application/json", body);
      });
      server.on("/health", HTTP_GET, []() {
        const bool connected = WiFi.status() == WL_CONNECTED;
        server.send(connected ? 200 : 503, "application/json",
          connected ? "{\"status\":\"ok\"}" : "{\"status\":\"offline\"}");
      });
      server.begin();
      httpStarted = true;
      Serial.printf("[HTTP] diagnóstico disponible en http://%s/\n", WiFi.localIP().toString().c_str());
    }
    return;
  }
  if (millis() - wifiStartedAt > WIFI_TIMEOUT_MS) {
    Serial.println(F("[WIFI] tiempo agotado; use 8 para reintentar"));
    wifiAttempted = false;
  }
}

void printWiFiInfo() {
  Serial.printf("\n[WIFI] MAC STA: %s | estado: %s\n", WiFi.macAddress().c_str(),
    WiFi.status() == WL_CONNECTED ? "CONECTADO" : "DESCONECTADO");
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[WIFI] IP: %s | gateway: %s | mascara: %s | RSSI: %d dBm\n",
      WiFi.localIP().toString().c_str(), WiFi.gatewayIP().toString().c_str(),
      WiFi.subnetMask().toString().c_str(), WiFi.RSSI());
  } else {
    Serial.printf("[WIFI] diagnostico: %s\n", wifiFailure.c_str());
  }
}

void servicePir() {
  const bool state = digitalRead(PIN_PIR) == HIGH;
  if (!pirWarmed) {
    if (millis() - bootAt >= PIR_WARMUP_MS) {
      pirWarmed = true;
      lastPirState = state;
      Serial.println(F("[PIR] estabilizacion terminada; monitoreo activo"));
    }
    return;
  }
  if (state == lastPirState) return;
  lastPirState = state;
  if (millis() - lastPirEvent < PIR_MIN_INTERVAL_MS) return;
  lastPirEvent = millis();
  if (state) {
    motionCount++;
    Serial.printf("[PIR] movimiento detectado #%lu en %lu ms\n", motionCount, millis());
  } else {
    Serial.printf("[PIR] ausencia de movimiento en %lu ms\n", millis());
  }
}

void startBuzzerTest() {
  if (buzzerActive) return;
  buzzerActive = true;
  buzzerUntil = millis() + BUZZER_TEST_MS;
  digitalWrite(PIN_BUZZER, HIGH);
  Serial.printf("[BUZZER] prueba digital iniciada durante %lu ms\n", BUZZER_TEST_MS);
}

void serviceBuzzer() {
  if (buzzerActive && millis() >= buzzerUntil) {
    digitalWrite(PIN_BUZZER, LOW);
    buzzerActive = false;
    Serial.println(F("[BUZZER] apagado"));
  }
}

void printGeneralInfo() {
  Serial.printf("\n[GENERAL] PIR: %s | detecciones: %lu | buzzer: %s\n",
    pirWarmed ? (digitalRead(PIN_PIR) ? "MOVIMIENTO" : "SIN MOVIMIENTO") : "CALIBRANDO",
    motionCount, buzzerActive ? "ACTIVO" : "APAGADO");
  printWiFiInfo();
  Serial.printf("[GENERAL] camara: DESHABILITADA (pinout FPC pendiente)\n");
}

void handleSerial() {
  if (!Serial.available()) return;
  const char option = static_cast<char>(Serial.read());
  switch (option) {
    case '1': printBoardInfo(); break;
    case '2': printMemoryInfo(); break;
    case '3': printWiFiInfo(); break;
    case '0': requestWiFiScan(); break;
    case '4': Serial.printf("[PIR] GPIO %d | %s | contador %lu\n", PIN_PIR, pirWarmed ? "activo" : "calibrando", motionCount); break;
    case '5': startBuzzerTest(); break;
    case '6': Serial.println(F("[CAMARA] deshabilitada: falta confirmar sensor y pinout FPC")); break;
    case '7': printGeneralInfo(); break;
    case '8': startWiFi(); break;
    case '9': printMenu(); break;
    case '\n':
    case '\r': break;
    default: Serial.println(F("[MENU] opcion no reconocida")); break;
  }
}
} // namespace

void setup() {
  Serial.begin(115200);
  delay(300);
  bootAt = millis();
  WiFi.onEvent(onWiFiEvent);
  pinMode(PIN_PIR, INPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  Serial.println(F("\n[SIAAC] diagnostico iniciado; buzzer apagado"));
  printBoardInfo();
  startWiFi();
  printMenu();
}

void loop() {
  serviceWiFi();
  serviceWiFiScan();
  if (httpStarted) server.handleClient();
  servicePir();
  serviceBuzzer();
  handleSerial();
  delay(5);
}
