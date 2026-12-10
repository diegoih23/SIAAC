import api from "../../../api/client";
import { endpoints } from "../../../api/endpoints";

const monitoringService = {
  listCameras: (params) => api.get(endpoints.monitoring.cameras, { params }),
  createCamera: (payload) => api.post(endpoints.monitoring.cameras, payload),
  snapshot: (id) => api.post(`${endpoints.monitoring.cameras}${id}/snapshot/`),
  listReadings: (params) => api.get(endpoints.monitoring.readings, { params }),
  latestReadings: (zoneId) => api.get(endpoints.monitoring.latest, { params: { zone: zoneId } }),
  createCameraConsumer: (deviceId) => api.post(endpoints.monitoring.cameraConsumer(deviceId)),
  renewCameraConsumer: (deviceId, consumerId) => api.patch(endpoints.monitoring.cameraSession(deviceId, consumerId)),
  deleteCameraConsumer: (deviceId, consumerId) => api.delete(endpoints.monitoring.cameraSession(deviceId, consumerId)),
  cameraStatus: (deviceId, config) => api.get(endpoints.monitoring.cameraStatus(deviceId), config),
  cameraFrame: (deviceId, signal) => api.get(endpoints.monitoring.cameraFrame(deviceId), {
    responseType: "blob", signal,
  }),
};

export default monitoringService;
