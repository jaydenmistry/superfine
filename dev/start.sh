#!/bin/bash
# Start a throwaway Jellyfin with a fictional library, themed with your working copy.
#
#   dev/start.sh <path-to-SF-Pro.ttf>     then open http://127.0.0.1:8097  (user: dev, password: dev)
#   docker rm -f superfine-dev            to remove it; delete .dev/ to forget its data
set -euo pipefail
cd "$(dirname "$0")/.."
IMAGE=jellyfin/jellyfin:12.4 NAME=superfine-dev PORT=8097 ME="$(id -u):$(id -g)"

[ -d .dev/media/movies ] || uv run --quiet dev/make-media.py "${1:?path to SF-Pro.ttf}" .dev/media
docker run --rm --user "$ME" --cpus 6 -v "$PWD/.dev/media:/media" -v "$PWD/dev/make-av.sh:/make-av.sh:ro" \
  --entrypoint /bin/bash "$IMAGE" /make-av.sh

mkdir -p .dev/config .dev/cache
docker rm -f "$NAME" >/dev/null 2>&1 || true
# DNS points nowhere so the test server never calls out.
# The working copy is mounted inside the web client, so the test import is same-origin.
docker run -d --name "$NAME" --user "$ME" --cpus 4 --memory 2g --dns 127.0.0.1 -p "127.0.0.1:$PORT:8096" \
  -v "$PWD/.dev/config:/config" -v "$PWD/.dev/cache:/cache" -v "$PWD/.dev/media:/media:ro" \
  -v "$PWD:/jellyfin/jellyfin-web/superfine:ro" "$IMAGE" >/dev/null
node dev/setup.mjs "http://127.0.0.1:$PORT"
