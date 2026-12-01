#!/bin/bash
# Run everything manually (no Docker):  ./dev.sh        -> http://localhost:9999
#   ./dev.sh --clean   -> wipe the Rust build cache first, then start (slow full rebuild)
#   AD4_CLEAN=1 ./dev.sh does the same thing.
# Needs: node 20+, a recent Rust toolchain.
set -e
cd "$(dirname "$0")"
# Logging: debug by default (override with RUST_LOG=info ./dev.sh —
# the server reads RUST_LOG first, LOG_LEVEL as an alias; see
# backend/src/config.rs). The `:=` keeps an RUST_LOG you already
# exported; it only fills in the default when none is set.
: "${RUST_LOG:=debug}"
export RUST_LOG
# Assets (v0.0.36): verify the vendored icons, sprite and favicons, and
# download/repair them ONLY when the check fails — never on every run.
# (Invoked via `bash`: the scripts are not +x in the tree, so a bare
# ./scripts/check-icons.sh dies with "Permission denied" — which the
# `if !` then misreads as "assets missing" and tries to repair.)
# check-icons.sh is the single gate: every manifest icon must have a
# valid frontend/static/icons/<name>.svg file AND a <symbol> in the
# sprite, and favicon.ico/favicon.png must be valid. A fresh checkout
# has no icon files (they are fetched, not committed), so the check
# fails there and this repairs it once; on later runs the check passes
# in milliseconds with no network. If the repair still leaves the
# assets incomplete, the second check fails and dev.sh stops here
# instead of starting with broken icons.
if ! bash ./scripts/check-icons.sh; then
  echo "dev.sh: asset check failed — running scripts/download-assets.sh to repair (needs the network once)..."
  bash ./scripts/download-assets.sh
  bash ./scripts/check-icons.sh
fi
ROOT="$PWD"
(cd frontend && { [ -d node_modules ] || npm install; } && npm run build)
# rebuild the frontend in the background whenever you edit it; DEV=1 re-reads inlined CSS/JS per request
(cd frontend && npm run watch >/dev/null 2>&1) &
WATCH=$!
trap 'kill $WATCH 2>/dev/null' EXIT
cd backend

# Clean build is OPT-IN now (v0.0.30). It used to be an unconditional
# `cargo clean` on every start — to emulate HMR/Dioxus and catch icon
# changes — but that threw away the whole incremental cache, so every
# restart was a full rebuild (minutes, every time). Pass --clean, or
# AD4_CLEAN=1, only when you really want it (e.g. after a toolchain
# upgrade, or a corrupted target/ dir). The icon check above already
# catches icon changes without a clean build.
if [ "${AD4_CLEAN:-0}" = "1" ] || [ "${1:-}" = "--clean" ]; then
  cargo clean
fi
#DEV=1 DATA_DIR="$ROOT/data" STATIC_DIR="$ROOT/frontend/dist" PORT="${PORT:-9999}" bacon run # <-- doesnt catch my changes to label/blah.rs!!
DEV=1 DATA_DIR="$ROOT/data" STATIC_DIR="$ROOT/frontend/dist" PORT="${PORT:-9999}" cargo run --bin admindash4 # <-- Works perfect
