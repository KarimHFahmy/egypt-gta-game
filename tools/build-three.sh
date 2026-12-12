#!/usr/bin/env bash
# Rebuild js/three.bundle.min.js from npm (three.js r187 + addons) with esbuild.
set -euo pipefail
cd "$(dirname "$0")"
W=$(mktemp -d)
cp three-entry.js "$W/"
( cd "$W" && npm init -y >/dev/null && npm i --silent three@0.187.0 esbuild@0.25.10 >/dev/null \
  && npx esbuild three-entry.js --bundle --minify --format=iife --target=es2020 \
     --banner:js='/* three.js r187 (MIT, threejs.org) + UnrealBloomPass, ShaderPass. Built by tools/build-three.sh */' \
     --outfile=three.bundle.min.js )
cp "$W/three.bundle.min.js" ../js/three.bundle.min.js
ls -la ../js/three.bundle.min.js
