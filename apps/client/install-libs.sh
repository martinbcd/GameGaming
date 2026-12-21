#!/usr/bin/env bash
# Installs the pinned Haxe libraries into apps/client/.haxelib (local repo, not git).
# Haxe itself: 4.3.7 (winget HaxeFoundation.Haxe / Docker haxe:4.3.7).
set -euo pipefail
cd "$(dirname "$0")"

FORMAT_VERSION=3.8.0
# heaps 2.1.0 on haxelib is from 2025-03, so pin a master commit instead
HEAPS_COMMIT=994d71784c6257ac4ffb2d1d60a759f82eb69c81
# Basis Universal v2_50 (Apache-2.0): the basisu CLI as WASI (run by node) and the browser transcoder
BASISU_COMMIT=9bebe16726b3a61c8c213eeee3b7cffb462ef34e

[ -d .haxelib ] || haxelib newrepo
if ! haxelib path format 2>/dev/null | grep -q "${FORMAT_VERSION//./,}"; then
  haxelib install format "$FORMAT_VERSION" --always
  haxelib set format "$FORMAT_VERSION" --always
fi
if [ "$(git -C .haxelib/heaps/git rev-parse HEAD 2>/dev/null)" != "$HEAPS_COMMIT" ]; then
  haxelib git heaps https://github.com/HeapsIO/heaps "$HEAPS_COMMIT" --always
fi

# fetch <repo path> <sha256> <dest>: download once, always verify the hash
fetch() {
  if ! echo "$2  $3" | sha256sum -c --status 2>/dev/null; then
    curl -fsSL -o "$3.tmp" "https://raw.githubusercontent.com/BinomialLLC/basis_universal/$BASISU_COMMIT/$1"
    echo "$2  $3.tmp" | sha256sum -c --quiet
    mv "$3.tmp" "$3"
  fi
}
mkdir -p .tools/basisu
fetch bin/basisu_st.wasm b42d951b1bf146133578e8c7927ad4a4a857552846a46a3ee33b541b2a06bc7d .tools/basisu/basisu_st.wasm
fetch webgl/transcoder/build/basis_transcoder.js 720dd9bd09c7cada6d87f1b7b70cec713df04da88cd641ac3212559353834dc8 .tools/basisu/basis_transcoder.js
fetch webgl/transcoder/build/basis_transcoder.wasm a0f65d4a30ecb3269d01ead7d0a3477d2b0208146d083625a90623f473f6c139 .tools/basisu/basis_transcoder.wasm

haxelib list
