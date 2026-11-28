#!/usr/bin/env bash
# Rebuild everything and check that all four languages agree on every test vector.
set -euo pipefail
cd "$(dirname "$0")"
python3 tools/gen_data.py
( cd ts && npx --yes tsc -p . 2>/dev/null || tsc -p . )
( cd ts && node tests-gen.mjs )          # TypeScript is the reference: regenerates tests/vectors.json
# Rust tests use the dev profile: the release profile sets panic=abort, which cannot link the unwind-based test harness
( cd rust && cargo build --release && cargo test )
( cd go && go build -o voca ./cmd/voca )
python3 tests/run_python.py
python3 tests/run_cli.py typescript node ts/dist/cli.js
python3 tests/run_cli.py rust rust/target/release/voca
python3 tests/run_cli.py go go/voca
cp ts/dist/core.js ts/dist/data.js web/js/
echo "ALL LANGUAGES AGREE"
