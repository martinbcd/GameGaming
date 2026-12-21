#!/usr/bin/env bash
# Installs the pinned Haxe libraries into apps/client/.haxelib (local repo, not git).
# Haxe itself: 4.3.7 (winget HaxeFoundation.Haxe / Docker haxe:4.3.7).
set -euo pipefail
cd "$(dirname "$0")"

FORMAT_VERSION=3.8.0
# heaps 2.1.0 on haxelib is from 2025-03, so pin a master commit instead
HEAPS_COMMIT=994d71784c6257ac4ffb2d1d60a759f82eb69c81

[ -d .haxelib ] || haxelib newrepo
if ! haxelib path format 2>/dev/null | grep -q "${FORMAT_VERSION//./,}"; then
  haxelib install format "$FORMAT_VERSION" --always
  haxelib set format "$FORMAT_VERSION" --always
fi
if [ "$(git -C .haxelib/heaps/git rev-parse HEAD 2>/dev/null)" != "$HEAPS_COMMIT" ]; then
  haxelib git heaps https://github.com/HeapsIO/heaps "$HEAPS_COMMIT" --always
fi
haxelib list
