import { useCallback, useEffect, useRef, useState } from "react";
import monitoringService from "../services/monitoringService";

const POLL_MS = 200;
const RENEW_MS = 10000;

export default function useCameraMonitoring(deviceId) {
  const [state, setState] = useState({
    phase: "STOPPED", error: null, imageUrl: null, headers: {},
    status: null, displayFps: null,
  });
  const consumerRef = useRef(null);
  const abortRef = useRef(null);
  const urlRef = useRef(null);
  const runRef = useRef(0);
  const framesRef = useRef({
    requests: 0, responses: 0, unique: 0, duplicates: 0,
    shown: 0, started: 0, shownStarted: 0, lastId: null,
  });

  const revokeImage = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, []);

  const stop = useCallback(async () => {
    runRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    const consumer = consumerRef.current;
    consumerRef.current = null;
    revokeImage();
    setState((previous) => ({ ...previous, phase: "STOPPED", imageUrl: null, headers: {} }));
    if (consumer && deviceId) {
      try { await monitoringService.deleteCameraConsumer(deviceId, consumer); } catch { /* TTL libera la sesión */ }
    }
  }, [deviceId, revokeImage]);

  const start = useCallback(async () => {
    if (!deviceId || consumerRef.current) return;
    const run = ++runRef.current;
    setState((previous) => ({ ...previous, phase: "STARTING", error: null }));
    try {
      const { data } = await monitoringService.createCameraConsumer(deviceId);
      if (run !== runRef.current) return;
      consumerRef.current = data.consumer_id;
      setState((previous) => ({ ...previous, phase: "WAITING_IMAGE" }));
      const started = Date.now();
      framesRef.current = {
        requests: 0, responses: 0, unique: 0, duplicates: 0,
        shown: 0, started, shownStarted: started, lastId: null,
      };
      while (run === runRef.current && consumerRef.current) {
        const controller = new AbortController();
        abortRef.current = controller;
        try {
          framesRef.current.requests += 1;
          const requestStarted = performance.now();
          const response = await monitoringService.cameraFrame(deviceId, controller.signal);
          framesRef.current.responses += 1;
          const responseMs = performance.now() - requestStarted;
          const frameId = response.headers["x-frame-id"] || null;
          if (frameId && frameId === framesRef.current.lastId) {
            framesRef.current.duplicates += 1;
          } else if (response.data?.size) {
            const nextUrl = URL.createObjectURL(response.data);
            revokeImage();
            urlRef.current = nextUrl;
            framesRef.current.lastId = frameId;
            framesRef.current.unique += 1;
            const elapsed = Math.max(1, Date.now() - framesRef.current.started);
            setState((previous) => ({
              ...previous, phase: "RUNNING", imageUrl: nextUrl,
              headers: {
                deviceId: response.headers["x-device-id"],
                frameId, frameAgeMs: response.headers["x-frame-age-ms"],
                receivedAt: response.headers["x-received-at"],
                imageState: response.headers["x-image-state"],
              },
              receiveFps: framesRef.current.unique * 1000 / elapsed,
              responseMs,
              requestCount: framesRef.current.requests,
              responseCount: framesRef.current.responses,
              duplicateCount: framesRef.current.duplicates,
              error: null,
            }));
          }
        } catch (error) {
          if (error.code !== "ERR_CANCELED" && error.name !== "CanceledError") {
            setState((previous) => ({ ...previous, phase: "DEGRADED", error: error.response?.data?.detail || "No se pudo obtener la imagen." }));
          }
        } finally {
          abortRef.current = null;
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    } catch (error) {
      if (run === runRef.current) setState((previous) => ({
        ...previous, phase: error.response?.status === 401 ? "AUTH_ERROR" : "ERROR",
        error: error.response?.data?.detail || "No se pudo iniciar el monitoreo.",
      }));
    }
  }, [deviceId, revokeImage]);

  const imageShown = useCallback(() => {
    if (!framesRef.current.shownStarted) return;
    framesRef.current.shown += 1;
    const elapsed = Math.max(1, Date.now() - framesRef.current.shownStarted);
    setState((previous) => ({
      ...previous,
      displayFps: framesRef.current.shown * 1000 / elapsed,
      shownCount: framesRef.current.shown,
    }));
  }, []);

  useEffect(() => {
    if (!deviceId) return undefined;
    let cancelled = false;
    const renew = window.setInterval(() => {
      if (cancelled || !consumerRef.current) return;
      monitoringService.renewCameraConsumer(deviceId, consumerRef.current).catch(() => {
        setState((previous) => ({ ...previous, phase: "RECONNECTING" }));
      });
    }, RENEW_MS);
    return () => {
      cancelled = true;
      window.clearInterval(renew);
      stop();
    };
  }, [deviceId, stop]);

  useEffect(() => () => revokeImage(), [revokeImage]);

  const refreshStatus = useCallback(async () => {
    if (!deviceId) return;
    try {
      const { data } = await monitoringService.cameraStatus(deviceId);
      setState((previous) => ({ ...previous, status: data }));
    } catch {
      setState((previous) => ({ ...previous, status: null }));
    }
  }, [deviceId]);

  return { ...state, start, stop, refreshStatus, imageShown, active: Boolean(consumerRef.current) };
}
