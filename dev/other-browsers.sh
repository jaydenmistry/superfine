#!/bin/bash
# Screenshot the test server in Firefox and in WebKit, the engine inside Safari. Needs Docker and nothing else.
#
#   dev/other-browsers.sh                                  everything, in all three
#   dev/other-browsers.sh safari iphone --only home,movie  some of it; same options as shots.mjs
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=1.66.1
[ -d .dev/playwright/node_modules/playwright-core ] || npm install --silent --no-audit --no-fund --prefix .dev/playwright "playwright-core@$VERSION"
case " $* " in *" safari "*|*" iphone "*|*" firefox "*) ;; *) set -- firefox safari iphone "$@" ;; esac
exec docker run --rm --init --network host --ipc host --user "$(id -u):$(id -g)" --cpus "${CPUS:-5}" -e HOME=/tmp -e LANG=en_US.UTF-8 -e TABS="${TABS:-3}" -e BASE="${BASE:-http://127.0.0.1:8097}" \
  -v "$PWD:/work" -v "$PWD/.dev/playwright/node_modules:/node_modules:ro" -w /work "mcr.microsoft.com/playwright:v$VERSION-noble" xvfb-run -a -s '-screen 0 1920x1200x24' node "${SCRIPT:-dev/shots.mjs}" "$@"
