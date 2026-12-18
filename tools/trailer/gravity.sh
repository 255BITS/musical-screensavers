#!/bin/sh
# Two real-time crops of Gravity, 38.4 seconds apart. Run from the repository root.
# Blend the last nine frames into the first nine, then open on the resting words.
set -eu
ffmpeg -nostdin -hide_banner -loglevel error -y \
  -threads 2 -ss 10.8 -t 8.8 -i previews/gravity.mp4 \
  -threads 2 -ss 49.2 -t 8.8 -i previews/gravity.mp4 \
  -filter_complex_threads 1 -filter_complex '
  [0:v]crop=1248:936:0:144,scale=384:288:flags=lanczos,pad=770:288:0:0:color=0x0b0e22[l];
  [1:v]crop=1248:936:0:144,scale=384:288:flags=lanczos[r];
  [l][r]overlay=386:0:shortest=1,format=yuv444p[duet];
  [duet]fps=15,split[head][body];
  [head]trim=end_frame=9,setpts=PTS-STARTPTS[intro];
  [body]trim=start_frame=9:end_frame=132,setpts=PTS-STARTPTS[main];
  [main][intro]xfade=transition=custom:expr=A*P*P*(3-2*P)+B*(1-P*P*(3-2*P)):duration=0.6:offset=7.6,format=yuv420p,trim=end_frame=123,split=2[early][body2];
  [early]trim=end_frame=37,setpts=PTS-STARTPTS[ending];
  [body2]trim=start_frame=37,setpts=PTS-STARTPTS[opening];
  [opening][ending]concat=n=2:v=1:a=0,fps=15[v]' \
  -map '[v]' -an -frames:v 123 -c:v libwebp_anim -quality 56 -compression_level 5 -loop 0 \
  previews/gravity-duet.webp
