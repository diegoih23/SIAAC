#include <Arduino.h>
#include <inttypes.h>
#include <WiFi.h>
#include <esp_camera.h>
#include <esp_http_server.h>
#include <esp_chip_info.h>
#include <esp_system.h>
#include <esp_timer.h>
#include <lwip/sockets.h>
#include <errno.h>
#include "config.h"

namespace {
static constexpr const char *FIRMWARE_VARIANT = "C1.4b-fixed-http-camera";
static constexpr const char *TRANSPORT_IMPLEMENTATION = "esp_http_server-nonblocking-send-select";
bool pirWarmed = false;
bool lastPirState = false;
bool buzzerActive = false;
bool wifiAttempted = false;
unsigned long bootAt = 0;
unsigned long lastPirEvent = 0;
unsigned long buzzerUntil = 0;
unsigned long wifiStartedAt = 0;
unsigned long motionCount = 0;
httpd_handle_t httpServer = nullptr;
struct ControlledSendContext {
  bool active = false;
  bool headerSeen = false;
  size_t bodyBytes = 0;
  int64_t deadlineUs = 0;
  int lastErrno = 0;
  uint32_t wouldBlock = 0;
  uint32_t partialWrites = 0;
  uint32_t zeroWrites = 0;
};
ControlledSendContext controlledSendContext;
bool httpStarted = false;
bool scanRunning = false;
unsigned long scanStartedAt = 0;
String wifiFailure = "sin intento";
bool cameraInitialized = false;
esp_err_t cameraInitError = ESP_OK;
uint16_t cameraSensorPid = 0;
unsigned long lastCaptureMs = 0;
size_t lastFrameBytes = 0;
uint32_t framesCaptured = 0;
uint32_t framesFailed = 0;
uint32_t streamClients = 0;
uint32_t transferAttempts = 0;
uint32_t transferCompleted = 0;
uint32_t transferFailed = 0;
uint32_t transferPartialWrites = 0;
uint32_t transferZeroWrites = 0;
uint32_t transferTimeouts = 0;
uint32_t transferDisconnects = 0;
size_t lastTransferExpectedBytes = 0;
size_t lastTransferWrittenBytes = 0;
uint32_t lastTransferDurationMs = 0;
char lastTransferError[32] = "";
portMUX_TYPE transferMetricsMux = portMUX_INITIALIZER_UNLOCKED;
float captureFps = 0.0f;
float deliveryFps = 0.0f;
uint32_t captureWindowFrames = 0;
uint32_t deliveryWindowFrames = 0;
unsigned long captureWindowAt = 0;
unsigned long deliveryWindowAt = 0;
uint32_t minFreeHeap = UINT32_MAX;
SemaphoreHandle_t cameraMutex = nullptr;
#if SIAAC_STREAM_ENABLED
httpd_handle_t streamServer = nullptr;
bool streamServerStarted = false;
#endif
unsigned long fpsWindowAt = 0;
#if SIAAC_STREAM_ENABLED
uint32_t fpsWindowFrames = 0;
#endif
uint8_t *latestFrame = nullptr;
size_t latestFrameBytes = 0;
uint32_t latestFrameId = 0;
unsigned long latestFrameAt = 0;
TaskHandle_t cameraTask = nullptr;
void cameraProducerTask(void *);

void initializeCamera() {
  camera_config_t config = {};
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = CAM_PIN_D0;
  config.pin_d1 = CAM_PIN_D1;
  config.pin_d2 = CAM_PIN_D2;
  config.pin_d3 = CAM_PIN_D3;
  config.pin_d4 = CAM_PIN_D4;
  config.pin_d5 = CAM_PIN_D5;
  config.pin_d6 = CAM_PIN_D6;
  config.pin_d7 = CAM_PIN_D7;
  config.pin_xclk = CAM_PIN_XCLK;
  config.pin_pclk = CAM_PIN_PCLK;
  config.pin_vsync = CAM_PIN_VSYNC;
  config.pin_href = CAM_PIN_HREF;
  config.pin_sccb_sda = CAM_PIN_SIOD;
  config.pin_sccb_scl = CAM_PIN_SIOC;
  config.pin_pwdn = CAM_PIN_PWDN;
  config.pin_reset = CAM_PIN_RESET;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size = FRAMESIZE_VGA;
  config.jpeg_quality = 12;
  config.fb_count = 2;
  config.fb_location = CAMERA_FB_IN_PSRAM;
  config.grab_mode = CAMERA_GRAB_LATEST;
  cameraInitError = esp_camera_init(&config);
  cameraInitialized = cameraInitError == ESP_OK;
  if (cameraInitialized) {
    cameraMutex = xSemaphoreCreateMutex();
    if (cameraMutex == nullptr) {
      cameraInitialized = false;
      cameraInitError = ESP_ERR_NO_MEM;
      Serial.println(F("[CAMARA] no se pudo crear mutex de cámara"));
      return;
    }
    sensor_t *sensor = esp_camera_sensor_get();
    cameraSensorPid = sensor ? sensor->id.PID : 0;
    if (sensor != nullptr) {
      const int vflipResult = sensor->set_vflip(sensor, 1);
      const int hmirrorResult = sensor->set_hmirror(sensor, 1);
      Serial.printf("[CAMARA] orientación 180: vflip=%d hmirror=%d\n",
        vflipResult, hmirrorResult);
    }
    Serial.printf("[CAMARA] inicializada; PID: 0x%04X | PSRAM libre: %" PRIu32 "\n",
      cameraSensorPid, ESP.getFreePsram());
    const BaseType_t taskResult = xTaskCreatePinnedToCore(
      cameraProducerTask, "camera-producer", 8192, nullptr, 1, &cameraTask, 1);
    if (taskResult != pdPASS) {
      Serial.println(F("[CAMARA] no se pudo iniciar productor"));
    }
  } else {
    Serial.printf("[CAMARA] error esp_camera_init: 0x%08" PRIX32 "\n",
      static_cast<uint32_t>(cameraInitError));
  }
}

void cameraProducerTask(void *) {
  Serial.println(F("[CAMARA] productor iniciado; objetivo 5 FPS"));
  const TickType_t period = pdMS_TO_TICKS(200);
  while (true) {
    TickType_t started = xTaskGetTickCount();
    camera_fb_t *frame = esp_camera_fb_get();
    if (!frame) {
      framesFailed++;
    } else {
      uint8_t *copy = static_cast<uint8_t *>(ps_malloc(frame->len));
      if (!copy) {
        framesFailed++;
      } else {
        memcpy(copy, frame->buf, frame->len);
        if (xSemaphoreTake(cameraMutex, pdMS_TO_TICKS(100)) == pdTRUE) {
          uint8_t *old = latestFrame;
          latestFrame = copy;
          latestFrameBytes = frame->len;
          latestFrameId++;
          latestFrameAt = millis();
          lastFrameBytes = frame->len;
          lastCaptureMs = millis() - (started * portTICK_PERIOD_MS);
          framesCaptured++;
          captureWindowFrames++;
          if (millis() - captureWindowAt >= 1000) {
            captureFps = static_cast<float>(captureWindowFrames) * 1000.0f /
              static_cast<float>(millis() - captureWindowAt);
            captureWindowFrames = 0;
            captureWindowAt = millis();
          }
          minFreeHeap = min(minFreeHeap, ESP.getFreeHeap());
          xSemaphoreGive(cameraMutex);
          if (old) free(old);
        } else {
          free(copy);
          framesFailed++;
        }
      }
      esp_camera_fb_return(frame);
    }
    vTaskDelayUntil(&started, period);
  }
}

#if SIAAC_STREAM_ENABLED
esp_err_t streamHandler(httpd_req_t *request) {
  if (!cameraInitialized || cameraMutex == nullptr) {
    httpd_resp_set_status(request, "503 Service Unavailable");
    httpd_resp_set_type(request, "application/json");
    return httpd_resp_sendstr(request, "{\"error\":\"camera_unavailable\"}");
  }
  if (streamClients >= 1) {
    httpd_resp_set_status(request, "503 Service Unavailable");
    httpd_resp_set_type(request, "application/json");
    return httpd_resp_sendstr(request, "{\"error\":\"stream_busy\"}");
  }
  httpd_resp_set_type(request, "multipart/x-mixed-replace; boundary=frame");
  httpd_resp_set_hdr(request, "Cache-Control", "no-store");
  streamClients++;
  const char *boundary = "--frame\r\n";
  esp_err_t result = ESP_OK;
  while (result == ESP_OK) {
    if (xSemaphoreTake(cameraMutex, pdMS_TO_TICKS(1000)) != pdTRUE) {
      framesFailed++;
      vTaskDelay(pdMS_TO_TICKS(10));
      continue;
    }
    const unsigned long started = millis();
    camera_fb_t *frame = esp_camera_fb_get();
    if (!frame) {
      xSemaphoreGive(cameraMutex);
      framesFailed++;
      vTaskDelay(pdMS_TO_TICKS(50));
      continue;
    }
    lastCaptureMs = millis() - started;
    lastFrameBytes = frame->len;
    framesCaptured++;
    fpsWindowFrames++;
    if (millis() - fpsWindowAt >= 1000) {
      deliveryFps = static_cast<float>(fpsWindowFrames) * 1000.0f /
        static_cast<float>(millis() - fpsWindowAt);
      fpsWindowFrames = 0;
      fpsWindowAt = millis();
    }
    char header[96];
    const int headerLength = snprintf(header, sizeof(header),
      "%sContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n",
      boundary, static_cast<unsigned>(frame->len));
    result = httpd_resp_send_chunk(request, header, headerLength);
    if (result == ESP_OK) {
      result = httpd_resp_send_chunk(request,
        reinterpret_cast<const char *>(frame->buf), frame->len);
    }
    if (result == ESP_OK) result = httpd_resp_send_chunk(request, "\r\n", 2);
    esp_camera_fb_return(frame);
    xSemaphoreGive(cameraMutex);
    vTaskDelay(pdMS_TO_TICKS(10));
  }
  streamClients--;
  httpd_resp_send_chunk(request, nullptr, 0);
  return result;
}
#endif

#if SIAAC_STREAM_ENABLED
void startStreamServer() {
  if (streamServerStarted || WiFi.status() != WL_CONNECTED) return;
  Serial.println(F("[CAMARA] iniciando servidor MJPEG tras obtener IP"));
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 81;
  config.max_open_sockets = 4;
  config.stack_size = 8192;
  httpd_uri_t streamUri = {
    .uri = "/stream",
    .method = HTTP_GET,
    .handler = streamHandler,
    .user_ctx = nullptr,
  };
  if (httpd_start(&streamServer, &config) == ESP_OK &&
      httpd_register_uri_handler(streamServer, &streamUri) == ESP_OK) {
    streamServerStarted = true;
    Serial.println(F("[CAMARA] streaming MJPEG iniciado en puerto 81"));
  } else {
    Serial.println(F("[CAMARA] no se pudo iniciar servidor de streaming"));
  }
}
#endif

esp_err_t sendJson(httpd_req_t *request, int status, const String &body) {
  httpd_resp_set_status(request, status == 200 ? "200 OK" : "503 Service Unavailable");
  httpd_resp_set_type(request, "application/json");
  httpd_resp_set_hdr(request, "Cache-Control", "no-store");
  httpd_resp_set_hdr(request, "Connection", "close");
  return httpd_resp_send(request, body.c_str(), body.length());
}

esp_err_t sendCameraStatus(httpd_req_t *request) {
  uint32_t attempts, completed, failed, partialWrites, zeroWrites, timeouts, disconnects;
  size_t expected, written;
  uint32_t duration;
  char transferError[32] = "";
  portENTER_CRITICAL(&transferMetricsMux);
  attempts = transferAttempts;
  completed = transferCompleted;
  failed = transferFailed;
  partialWrites = transferPartialWrites;
  zeroWrites = transferZeroWrites;
  timeouts = transferTimeouts;
  disconnects = transferDisconnects;
  expected = lastTransferExpectedBytes;
  written = lastTransferWrittenBytes;
  duration = lastTransferDurationMs;
  strncpy(transferError, lastTransferError, sizeof(transferError) - 1);
  transferError[sizeof(transferError) - 1] = '\0';
  portEXIT_CRITICAL(&transferMetricsMux);
  String body = F("{\"enabled\":true,\"initialized\":");
  body += cameraInitialized ? F("true") : F("false");
  body += F(",\"sensor\":\"OV3660\",\"sensor_pid\":");
  body += cameraSensorPid;
  body += F(",\"init_error\":");
  body += static_cast<uint32_t>(cameraInitError);
  body += F(",\"psram_free\":");
  body += ESP.getFreePsram();
  body += F(",\"last_frame_bytes\":");
  body += lastFrameBytes;
  body += F(",\"last_capture_ms\":");
  body += lastCaptureMs;
  body += F(",\"frame_id\":");
  body += latestFrameId;
  body += F(",\"frame_age_ms\":");
  body += latestFrameAt ? millis() - latestFrameAt : 0;
  body += F(",\"resolution\":\"VGA\",\"jpeg_quality\":12,\"fps\":");
  body += captureFps;
  body += F(",\"capture_fps\":");
  body += captureFps;
  body += F(",\"delivery_fps\":");
  body += deliveryFps;
  body += F(",\"frames_captured\":");
  body += framesCaptured;
  body += F(",\"frames_failed\":");
  body += framesFailed;
  body += F(",\"stream_clients\":");
  body += streamClients;
  body += F(",\"streaming\":");
  body += streamClients > 0 ? F("true") : F("false");
  body += F(",\"free_heap\":");
  body += ESP.getFreeHeap();
  body += F(",\"min_free_heap\":");
  body += minFreeHeap;
  body += F(",\"uptime_ms\":");
  body += millis();
  body += F(",\"transfer_attempts\":");
  body += attempts;
  body += F(",\"transfer_completed\":");
  body += completed;
  body += F(",\"transfer_failed\":");
  body += failed;
  body += F(",\"transfer_partial_writes\":");
  body += partialWrites;
  body += F(",\"transfer_zero_writes\":");
  body += zeroWrites;
  body += F(",\"transfer_timeouts\":");
  body += timeouts;
  body += F(",\"transfer_disconnects\":");
  body += disconnects;
  body += F(",\"last_transfer_expected_bytes\":");
  body += expected;
  body += F(",\"last_transfer_written_bytes\":");
  body += written;
  body += F(",\"last_transfer_duration_ms\":");
  body += duration;
  body += F(",\"last_transfer_error\":");
  if (transferError[0] != '\0') {
    body += "\"";
    body += transferError;
    body += "\"";
  } else {
    body += F("null");
  }
  body.remove(body.length() - 1);
  body += F(",\"firmware_variant\":\"");
  body += FIRMWARE_VARIANT;
  body += F("\",\"transport_implementation\":\"");
  body += TRANSPORT_IMPLEMENTATION;
  body += F("\",\"build_date\":\"");
  body += __DATE__;
  body += F("\",\"build_time\":\"");
  body += __TIME__;
  body += F("\"}");
  return sendJson(request, cameraInitialized ? 200 : 503, body);
}

int controlledSend(httpd_handle_t handle, int socketFd, const char *buffer,
  size_t length, int flags) {
  static constexpr size_t BLOCK_SIZE = 1024;
  size_t sent = 0;
  while (sent < length) {
    if (controlledSendContext.active &&
        esp_timer_get_time() >= controlledSendContext.deadlineUs) {
      return HTTPD_SOCK_ERR_TIMEOUT;
    }
    const size_t requested = min(BLOCK_SIZE, length - sent);
    const int accepted = send(socketFd, buffer + sent, requested, flags | MSG_DONTWAIT);
    if (accepted < 0) {
      controlledSendContext.lastErrno = errno;
      if (errno == EINTR) continue;
      if (errno != EAGAIN && errno != EWOULDBLOCK) {
        return HTTPD_SOCK_ERR_FAIL;
      }
      controlledSendContext.wouldBlock++;
      fd_set writable;
      FD_ZERO(&writable);
      FD_SET(socketFd, &writable);
      const int64_t remainingUs = controlledSendContext.deadlineUs - esp_timer_get_time();
      if (remainingUs <= 0) return HTTPD_SOCK_ERR_TIMEOUT;
      timeval wait = {};
      wait.tv_sec = static_cast<long>(min<int64_t>(remainingUs / 1000000, 1));
      wait.tv_usec = static_cast<long>(remainingUs % 1000000);
      const int ready = select(socketFd + 1, nullptr, &writable, nullptr, &wait);
      if (ready < 0) {
        controlledSendContext.lastErrno = errno;
        if (errno == EINTR) continue;
        return HTTPD_SOCK_ERR_FAIL;
      }
      if (ready == 0) return HTTPD_SOCK_ERR_TIMEOUT;
      continue;
    }
    if (accepted == 0) {
      controlledSendContext.zeroWrites++;
      return HTTPD_SOCK_ERR_FAIL;
    }
    if (controlledSendContext.active) {
      const char *part = buffer + sent;
      if (!controlledSendContext.headerSeen) {
        for (size_t i = 0; i + 3 < static_cast<size_t>(accepted); ++i) {
          if (part[i] == '\r' && part[i + 1] == '\n' &&
              part[i + 2] == '\r' && part[i + 3] == '\n') {
            controlledSendContext.headerSeen = true;
            controlledSendContext.bodyBytes +=
              static_cast<size_t>(accepted) - i - 4;
            break;
          }
        }
      } else {
        controlledSendContext.bodyBytes += static_cast<size_t>(accepted);
      }
    }
    if (static_cast<size_t>(accepted) < requested) {
      controlledSendContext.partialWrites++;
    }
    sent += static_cast<size_t>(accepted);
  }
  return static_cast<int>(sent);
}

bool sendControlledFrame(httpd_req_t *request, const uint8_t *data, size_t size,
  uint32_t frameId, unsigned long frameAge) {
  static constexpr uint32_t TRANSFER_TIMEOUT_MS = 12000;
  const unsigned long started = millis();
  portENTER_CRITICAL(&transferMetricsMux);
  transferAttempts++;
  lastTransferExpectedBytes = size;
  lastTransferWrittenBytes = 0;
  lastTransferDurationMs = 0;
  lastTransferError[0] = '\0';
  portEXIT_CRITICAL(&transferMetricsMux);

  const int socketFd = httpd_req_to_sockfd(request);
  if (socketFd < 0 ||
      httpd_sess_set_send_override(httpServer, socketFd, controlledSend) != ESP_OK) {
    portENTER_CRITICAL(&transferMetricsMux);
    transferFailed++;
    strncpy(lastTransferError, "send_override_failed", sizeof(lastTransferError) - 1);
    lastTransferError[sizeof(lastTransferError) - 1] = '\0';
    lastTransferDurationMs = millis() - started;
    portEXIT_CRITICAL(&transferMetricsMux);
    return false;
  }
  controlledSendContext = {true, false, 0,
    esp_timer_get_time() + static_cast<int64_t>(TRANSFER_TIMEOUT_MS) * 1000,
    0, 0, 0, 0};
  httpd_resp_set_type(request, "image/jpeg");
  httpd_resp_set_hdr(request, "Cache-Control", "no-store");
  httpd_resp_set_hdr(request, "Connection", "close");
  char frameIdHeader[16];
  char frameAgeHeader[16];
  snprintf(frameIdHeader, sizeof(frameIdHeader), "%" PRIu32, frameId);
  snprintf(frameAgeHeader, sizeof(frameAgeHeader), "%lu", frameAge);
  httpd_resp_set_hdr(request, "X-Frame-ID", frameIdHeader);
  httpd_resp_set_hdr(request, "X-Frame-Age-Ms", frameAgeHeader);
  const esp_err_t result = httpd_resp_send(request, reinterpret_cast<const char *>(data), size);
  const bool complete = result == ESP_OK;
  const size_t written = controlledSendContext.bodyBytes;
  const char *error = complete ? "" : "httpd_send_failed";
  const uint32_t partialWrites = controlledSendContext.partialWrites;
  const uint32_t zeroWrites = controlledSendContext.zeroWrites;
  const int transportErrno = controlledSendContext.lastErrno;
  controlledSendContext.active = false;
  portENTER_CRITICAL(&transferMetricsMux);
  transferPartialWrites += partialWrites;
  transferZeroWrites += zeroWrites;
  if (transportErrno == ETIMEDOUT) transferTimeouts++;
  if (transportErrno == ECONNRESET || transportErrno == EPIPE) transferDisconnects++;
  portEXIT_CRITICAL(&transferMetricsMux);
  portENTER_CRITICAL(&transferMetricsMux);
  lastTransferWrittenBytes = written;
  lastTransferDurationMs = millis() - started;
  strncpy(lastTransferError, error, sizeof(lastTransferError) - 1);
  lastTransferError[sizeof(lastTransferError) - 1] = '\0';
  if (complete) transferCompleted++;
  else transferFailed++;
  portEXIT_CRITICAL(&transferMetricsMux);
  if (!complete) Serial.printf("[CAMARA] httpd envio fallido: %u bytes (%s)\n",
    static_cast<unsigned>(size), error);
  return complete;
}

bool sendCapturedFrame(httpd_req_t *request) {
  if (!cameraInitialized || !latestFrame) return false;
  if (xSemaphoreTake(cameraMutex, pdMS_TO_TICKS(100)) != pdTRUE) return false;
  const size_t size = latestFrameBytes;
  uint8_t *copy = static_cast<uint8_t *>(ps_malloc(size));
  if (!copy) {
    xSemaphoreGive(cameraMutex);
    return false;
  }
  memcpy(copy, latestFrame, size);
  const uint32_t frameId = latestFrameId;
  const unsigned long frameAge = latestFrameAt ? millis() - latestFrameAt : 0;
  xSemaphoreGive(cameraMutex);
  minFreeHeap = min(minFreeHeap, ESP.getFreeHeap());
  const bool complete = sendControlledFrame(request, copy, size, frameId, frameAge);
  free(copy);
  if (complete) {
    deliveryWindowFrames++;
    if (millis() - deliveryWindowAt >= 1000) {
      deliveryFps = static_cast<float>(deliveryWindowFrames) * 1000.0f /
        static_cast<float>(millis() - deliveryWindowAt);
      deliveryWindowFrames = 0;
      deliveryWindowAt = millis();
    }
  }
  Serial.printf("[CAMARA] captura: %" PRIu32 " bytes en %lu ms\n",
    static_cast<uint32_t>(size), lastCaptureMs);
  return complete;
}

esp_err_t rootHandler(httpd_req_t *request) {
  const char *body = "<!doctype html><meta charset='utf-8'><title>SIAAC</title><h1>SIAAC / ESP32-S3</h1><p>Diagnóstico activo.</p><ul><li><a href='/status'>/status</a></li><li><a href='/health'>/health</a></li></ul>";
  httpd_resp_set_type(request, "text/html; charset=utf-8");
  httpd_resp_set_hdr(request, "Connection", "close");
  return httpd_resp_send(request, body, HTTPD_RESP_USE_STRLEN);
}

esp_err_t statusHandler(httpd_req_t *request) {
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
  body += F("\",\"pir_warmed\":");
  body += pirWarmed ? F("true") : F("false");
  body += F(",\"motion_count\":");
  body += motionCount;
  body += F(",\"camera\":");
  body += cameraInitialized ? F("\"ready\"") : F("\"disabled\"");
  body += F("}");
  return sendJson(request, 200, body);
}

esp_err_t healthHandler(httpd_req_t *request) {
  const bool connected = WiFi.status() == WL_CONNECTED;
  return sendJson(request, connected ? 200 : 503,
    connected ? String("{\"status\":\"ok\"}") : String("{\"status\":\"offline\"}"));
}

esp_err_t cameraStatusHandler(httpd_req_t *request) {
  return sendCameraStatus(request);
}

esp_err_t captureHandler(httpd_req_t *request) {
  if (!cameraInitialized || !latestFrame) {
    return sendJson(request, 503, "{\"error\":\"camera_unavailable\"}");
  }
  // httpd_resp_send() owns the response lifecycle. Never send a second
  // response after a body transmission has started.
  sendCapturedFrame(request);
  return ESP_OK;
}

bool startNativeHttpServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 80;
  config.max_open_sockets = 4;
  config.max_uri_handlers = 8;
  config.recv_wait_timeout = 5;
  config.send_wait_timeout = 5;
  config.lru_purge_enable = true;
  config.stack_size = 6144;
  config.task_priority = tskIDLE_PRIORITY + 4;
  config.core_id = 0;
  config.keep_alive_enable = false;
  if (httpd_start(&httpServer, &config) != ESP_OK) return false;
  static httpd_uri_t root = {"/", HTTP_GET, rootHandler, nullptr};
  static httpd_uri_t status = {"/status", HTTP_GET, statusHandler, nullptr};
  static httpd_uri_t health = {"/health", HTTP_GET, healthHandler, nullptr};
  static httpd_uri_t cameraStatus = {"/camera/status", HTTP_GET, cameraStatusHandler, nullptr};
  static httpd_uri_t capture = {"/capture", HTTP_GET, captureHandler, nullptr};
  const httpd_uri_t *handlers[] = {&root, &status, &health, &cameraStatus, &capture};
  for (const httpd_uri_t *handler : handlers) {
    if (httpd_register_uri_handler(httpServer, handler) != ESP_OK) {
      httpd_stop(httpServer);
      httpServer = nullptr;
      return false;
    }
  }
  return true;
}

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
#if WIFI_DISABLE_SLEEP
  WiFi.setSleep(false);
  Serial.println(F("[WIFI] ahorro energetico deshabilitado para experimento"));
#endif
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
      if (WiFi.localIP() != IPAddress(0, 0, 0, 0) && startNativeHttpServer()) {
        httpStarted = true;
        Serial.printf("[HTTP] esp_http_server diagnóstico disponible en http://%s/\n",
          WiFi.localIP().toString().c_str());
      } else {
        Serial.println(F("[HTTP] no se pudo iniciar esp_http_server"));
      }
#if SIAAC_STREAM_ENABLED
      startStreamServer();
#else
      Serial.println(F("[CAMARA] streaming puerto 81 deshabilitado para recuperación"));
#endif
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
  captureWindowAt = bootAt;
  deliveryWindowAt = bootAt;
  minFreeHeap = ESP.getFreeHeap();
  WiFi.onEvent(onWiFiEvent);
  pinMode(PIN_PIR, INPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  digitalWrite(PIN_BUZZER, LOW);
  Serial.println(F("\n[SIAAC] diagnostico iniciado; buzzer apagado"));
  printBoardInfo();
  initializeCamera();
  fpsWindowAt = millis();
  Serial.println(F("[SIAAC] cámara preparada; streaming esperará conexión WiFi"));
  startWiFi();
  printMenu();
}

void loop() {
  serviceWiFi();
  serviceWiFiScan();
  servicePir();
  serviceBuzzer();
  handleSerial();
  delay(5);
}
