#!/usr/bin/env bash
set -u
base="$1"
printf 'request,start,end,exit,http,local_ip,local_port,time_connect,time_ttfb,time_total,size_download\n' > "$base/results.csv"
for n in $(seq 1 30); do
  start=$(date --iso-8601=ns)
  curl --connect-timeout 5 --max-time 20 -sS \
    -D "$base/headers/$n.txt" -o "$base/captures/$n.jpg" \
    -w "$n,$start,%{time_iso8601},%{exitcode},%{http_code},%{local_ip},%{local_port},%{time_connect},%{time_starttransfer},%{time_total},%{size_download}\n" \
    http://192.168.1.27/capture >> "$base/results.csv" || true
done
