#!/bin/bash
# Start a throwaway Jellyfin with a fictional library, themed with your working copy.
#
#   dev/start.sh <path-to-SF-Pro.ttf>     then open http://127.0.0.1:8097  (user: dev, password: dev)
#   docker rm -f superfine-dev            to remove it; delete .dev/ to forget its data
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=jellyfin/jellyfin:12.4 NAME=superfine-dev PORT=8097 ME="$(id -u):$(id -g)"

FONT="${1:?path to SF-Pro.ttf}"
[ -d .dev/media/movies ] || uv run --quiet dev/make-media.py "$FONT" .dev/media
# Live TV, books, home videos and a mixed library. Again on every start, because the TV guide has to be about today.
uv run --quiet dev/make-extras.py "$FONT" .dev/media
docker run --rm --user "$ME" --cpus 6 -v "$PWD/.dev/media:/media" -v "$PWD/dev/make-av.sh:/make-av.sh:ro" \
  --entrypoint /bin/bash "$IMAGE" /make-av.sh
rm -rf .dev/cache/xmltv

mkdir -p .dev/config .dev/cache
docker rm -f "$NAME" >/dev/null 2>&1 || true
# DNS points nowhere so the test server never calls out.
# The working copy is mounted inside the web client, so the test import is same-origin.
docker run -d --name "$NAME" --user "$ME" --cpus 4 --memory 2g --dns 127.0.0.1 -p "127.0.0.1:$PORT:8096" \
  -v "$PWD/.dev/config:/config" -v "$PWD/.dev/cache:/cache" -v "$PWD/.dev/media:/media:ro" \
  -v "$PWD:/jellyfin/jellyfin-web/superfine:ro" -v "$PWD/.dev/media/livetv:/jellyfin/jellyfin-web/livetv:ro" "$IMAGE" >/dev/null
# The channels: one short clip on repeat, at the speed of real television
docker exec -d "$NAME" bash -c 'while true; do /usr/lib/jellyfin-ffmpeg/ffmpeg -loglevel error -re -stream_loop -1 -i /media/livetv/stream.ts -c copy -f mpegts -listen 1 http://127.0.0.1:8099/stream.ts; sleep 0.2; done'
node dev/setup.mjs "http://127.0.0.1:$PORT"
