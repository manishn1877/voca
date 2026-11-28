#!/usr/bin/env bash
# Builds the folder that GitHub Pages publishes:  _site/  = the Voca app (site/)  +  _site/core/ = the core demo (web/)
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf _site && mkdir -p _site/core
cp -r site/. _site/
python3 tools/build_site.py _site      # splices src/ modules + fixes into the legacy single-file page
cp -r web/. _site/core/
touch _site/.nojekyll
if [ -f rust/target/wasm32-unknown-unknown/release/voca_core.wasm ]; then
  cp rust/target/wasm32-unknown-unknown/release/voca_core.wasm _site/core/voca_core.wasm
  echo "included Rust/WebAssembly engine"
else
  echo "no wasm build found - the core demo will use the TypeScript engine"
fi
ls -R _site | head -30
