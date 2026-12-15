#!/bin/sh
# Бір команда: кадрлар → дыбыс → қаттылық −14 LUFS → tauelsizdik-35.mp4
set -e
LIB=${LIB:-/root/lemo-opuscar}
export LIB
HERE=$(cd "$(dirname "$0")" && pwd)
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the library folder"; exit 1; }
cd "$LIB"
node core/render/events.mjs "$HERE" --size 1080x1920
node core/render/video.mjs "$HERE" --fps 24 --workers 4 --size 1080x1920 --out "$HERE/out/video.mp4"
node core/render/video.mjs "$HERE" --fps 24 --workers 4 --size 1920x1080 --out "$HERE/out/video_16x9.mp4"
"$LIB/.venv/bin/python" "$HERE/mix.py"
"$LIB/.venv/bin/python" "$HERE/master.py"
# ffmpeg 7+ болса, мұның орнына: sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/out/mix.wav" "$HERE/tauelsizdik-35.mp4" 24 0
ffmpeg -nostdin -y -hide_banner -loglevel error -i "$HERE/out/video.mp4" -i "$HERE/out/mix_master.wav" -map 0:v -map 1:a \
  -c:v copy -c:a aac -b:a 256k -t 15 -movflags +faststart "$HERE/tauelsizdik-35.mp4"
ffmpeg -nostdin -y -hide_banner -loglevel error -i "$HERE/out/video_16x9.mp4" -i "$HERE/out/mix_master.wav" -map 0:v -map 1:a \
  -c:v copy -c:a aac -b:a 256k -t 15 -movflags +faststart "$HERE/tauelsizdik-35_16x9.mp4"
echo "→ $HERE/tauelsizdik-35.mp4 (9:16), $HERE/tauelsizdik-35_16x9.mp4 (16:9)"
