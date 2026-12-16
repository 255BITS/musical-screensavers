#!/bin/sh
# From the repository root, extract a poster and a looping README cover.
set -eu
film=previews/midwinter-express-trailer.mp4
ffmpeg -nostdin -v error -y -ss 50.2 -i "$film" -an \
  -vf "scale=1280:720:flags=lanczos" -frames:v 1 -q:v 1 previews/trailer.jpg

# Start after the signature has settled. Blend the final 18 frames
# into the opening 18, then wrap around from frame 17 to frame 18.
ffmpeg -nostdin -v error -y -ss 48.4 -t 3.2 -i "$film" -an -filter_complex '
  [0:v]fps=30,scale=768:432:flags=lanczos,format=yuv444p,split=2[first][rest];
  [first]trim=end_frame=18,setpts=PTS-STARTPTS[start];
  [rest]trim=start_frame=18:end_frame=96,setpts=PTS-STARTPTS[main];
  [main][start]xfade=transition=fade:duration=0.6:offset=2,format=yuv420p[v]' \
  -map '[v]' -c:v libwebp_anim -quality 73 -loop 0 -compression_level 4 \
  -frames:v 78 previews/trailer.webp
