#!/bin/sh
# One frame from each movement, including all the live typography.
set -eu
ffmpeg -nostdin -hide_banner -loglevel error -y -threads 3 -filter_threads 2 \
  -i previews/overtones.mp4 -an -vf "
  select='eq(n,105)+eq(n,526)+eq(n,709)+eq(n,1005)+eq(n,1426)+eq(n,1624)',
  scale=640:360:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt601,
  tile=3x2:padding=4:color=0x091320" \
  -frames:v 1 -pix_fmt yuvj444p -q:v 2 previews/overtones.jpg
