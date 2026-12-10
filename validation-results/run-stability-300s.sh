#!/usr/bin/env bash
set -u
base="$(cd "$(dirname "$0")" && pwd)/stability-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$base/captures"
start=$(date +%s)
while [ $(( $(date +%s) - start )) -lt 300 ]; do
  now=$(date --iso-8601=seconds)
  curl --connect-timeout 5 --max-time 8 -sS -D "$base/headers-$(date +%s%N)" -o "$base/captures/frame-$(date +%s%N).jpg" -w "$now,capture,%{http_code},%{time_total},%{size_download}\n" http://192.168.1.27/capture >> "$base/events.csv" 2>&1 || echo "$now,capture,ERROR" >> "$base/events.csv"
  curl --connect-timeout 5 --max-time 8 -sS -o /dev/null -w "$now,health,%{http_code},%{time_total}\n" http://192.168.1.27/health >> "$base/events.csv" 2>&1 || echo "$now,health,ERROR" >> "$base/events.csv"
  curl --connect-timeout 5 --max-time 8 -sS http://192.168.1.27/camera/status >> "$base/camera-status.ndjson" 2>/dev/null || echo '{"error":"request_failed"}' >> "$base/camera-status.ndjson"
  sleep 10
done
