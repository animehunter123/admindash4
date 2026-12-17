

#!/bin/bash
# Build the image tagged with  <VERSION>-<git hash>  and :latest (quick version of
# Dockerfile_BuildContainer_from_cwd.sh — build + optional export, no prompts).
# The frontend and backend are built ON THE HOST first (offline, using the
# caches already on this machine), and the Dockerfile only packages the
# two results — so the image build needs no network. The host needs
# Rust + Node 20+ and frontend/node_modules already installed.
set -e
cd "$(dirname "$0")"
# v0.0.36: check-icons.sh is the single asset gate (every manifest
# icon file + sprite symbols + both favicons). Repair via
# download-assets.sh ONLY when the check fails — never on every run.
if ! bash ./scripts/check-icons.sh; then
  echo "BUILD: asset check failed — running scripts/download-assets.sh to repair (needs the network once)..."
  bash ./scripts/download-assets.sh
  bash ./scripts/check-icons.sh
fi
# Version comes from the top-level VERSION file (single source of truth),
# Cargo.toml is kept in sync for package tooling.
version=$(tr -d ' \t\r\n' < VERSION)
if git rev-parse --short HEAD >/dev/null 2>&1; then version="${version}-$(git rev-parse --short HEAD)"; fi
echo "BUILD: building the frontend + backend on this host (offline)..."
(cd frontend && npm run build)
if [[ ! -f backend/Cargo.lock ]]; then
  echo "WARNING: backend/Cargo.lock is missing; generating one from the local Cargo cache (offline)."
  (cd backend && cargo generate-lockfile --offline)
fi
# v0.0.62 (items 1+2) — MUSL + vendored OpenSSL: the backend
# builds for x86_64-unknown-linux-musl (the build script and
# dev.sh install the musl target + musl-gcc for you — run one of
# those first if this fails on a missing target or linker), so
# the binary is STATIC — no system libssl, no system libc at
# runtime. That replaces the v0.0.61 REMEMBER reminder (recompile
# on Rocky): the check below proves the binary has no libssl
# NEEDED entries instead of hoping. The musl binary lands at
# backend/target/x86_64-unknown-linux-musl/release/admindash4
# (the Dockerfile COPY and .dockerignore use that path).
(cd backend && cargo build --locked --offline --release --target x86_64-unknown-linux-musl)
if command -v readelf >/dev/null 2>&1; then
  musl_linked=$(readelf -d backend/target/x86_64-unknown-linux-musl/release/admindash4 2>/dev/null | grep -i 'libssl\|libcrypto' || true)
  if [ -n "$musl_linked" ]; then
    echo "BUILD: WARNING — the musl binary still links a system OpenSSL: $musl_linked" >&2
    echo "BUILD: the vendored-OpenSSL build broke somewhere — check backend/Cargo.toml (ssh2 vendored-openssl) before deploying." >&2
  else
    echo "BUILD: musl binary: no libssl/libcrypto linked (static, vendored OpenSSL) — runs on any x86_64 Linux, Rocky 9 included. No recompile-on-target needed."
  fi
else
  echo "BUILD: (no readelf here — check the musl binary by hand: readelf -d backend/target/x86_64-unknown-linux-musl/release/admindash4 | grep -i libssl)"
fi
echo "DOCKER: stopping any running container first..."
docker compose down || true
echo "DOCKER: building admindash4:$version (packaging only, no network)..."
docker build -t "admindash4:$version" -t admindash4:latest .
read -p "EXPORT: save image to /tmp/admindash4_$version.tar.bz2 ? (y/N): " a
if [[ "$a" =~ ^[Yy]$ ]]; then
  docker save admindash4:latest | bzip2 > "/tmp/admindash4_$version.tar.bz2"
  ls -lh "/tmp/admindash4_$version.tar.bz2"
  echo "On the destination:  bzcat admindash4_$version.tar.bz2 | docker load"
fi
echo "Done. Start it with ./docker-restart-containers.sh (stop: ./docker-stop-containers.sh; upgrade in place with backup: ./docker-upgrade-inplace.sh)"








