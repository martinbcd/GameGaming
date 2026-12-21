#!/usr/bin/env bash
# Builds the game and launcher, then copies them into apps/web/public so Nitro serves them
# from the same origin as /api:
#   /games/classic-5x3/version.json, /games/classic-5x3/<VERSION>/ (index.html, ui.css,
#   main.js, res.pak), /launcher/launcher.min.js
set -euo pipefail
cd "$(dirname "$0")"

VERSION=$(tr -d '[:space:]' < VERSION)
[[ $VERSION =~ ^[0-9A-Za-z][0-9A-Za-z.-]*$ ]] || { echo "bad VERSION: $VERSION" >&2; exit 1; }

haxe build-release.hxml
haxe launcher.hxml
haxe pak.hxml

GAME=../web/public/games/classic-5x3
mkdir -p "$GAME/$VERSION" ../web/public/launcher
cp index.html ui.css bin/main.js bin/res.pak "$GAME/$VERSION/"
printf '{"version": "%s"}\n' "$VERSION" > "$GAME/version.json"
cp bin/launcher.min.js ../web/public/launcher/
echo "packaged classic-5x3 $VERSION"
