

#!/bin/bash
# Run everything manually (no Docker):  ./dev.sh        -> http://localhost:9999
#   ./dev.sh --clean   -> wipe the Rust build cache first, then start (slow full rebuild)
#   AD4_CLEAN=1 ./dev.sh does the same thing.
# Needs: node 20+, a recent Rust toolchain.
set -e
cd "$(dirname "$0")"
# v0.0.37: dependency checks — node/npm and cargo/rustc are
# required; install them when missing instead of dying later with
# a confusing error.
if ! command -v npm >/dev/null 2>&1 || ! command -v node >/dev/null 2>&1; then
  echo "dev.sh: node/npm not found — installing…"
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y nodejs npm
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y nodejs npm
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --noconfirm nodejs npm
  else
    echo "dev.sh: no supported package manager found (dnf, apt-get or pacman)." >&2
    echo "Install Node.js 20+ from https://nodejs.org and re-run ./dev.sh" >&2
    exit 1
  fi
fi
if ! command -v cargo >/dev/null 2>&1; then
  echo "dev.sh: cargo not found — installing Rust via rustup (default profile)…"
  if ! command -v curl >/dev/null 2>&1; then
    echo "dev.sh: curl is required to install rustup — install curl first." >&2
    exit 1
  fi
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
fi
# Make a just-installed (or previously installed) cargo visible.
if [ -f "$HOME/.cargo/env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.cargo/env"
fi
command -v npm >/dev/null 2>&1 || { echo "dev.sh: npm is still not available after the install attempt." >&2; exit 1; }
command -v cargo >/dev/null 2>&1 || { echo "dev.sh: cargo is still not available after the install attempt." >&2; exit 1; }
# v0.0.60 (item 6): Docker + bzip2 — same pattern as node/npm
# above (dnf, then apt-get, then pacman), installed when missing
# instead of dying later. Docker is needed by the build scripts
# (Dockerfile_BuildContainer_from_cwd.sh / build-container.sh)
# and by `docker compose up` itself; bzip2 is needed for `bzcat`
# (the load notes tell the VM to `bzcat ... | docker load`, and
# the build script saves images with `docker save | bzip2`).
# Safe and idempotent: when Docker is already installed nothing
# runs at all; when only the compose plugin is missing, only
# that is installed; the docker group is only changed when the
# user is not already in it; nothing is ever wiped. Each step
# prints what it is doing and fails clearly if it fails (a sudo
# password prompt is normal — the install needs root).
# The dnf path is Lock's own commands (his Rocky 9 box): the
# Docker CE repo, then the engine + CLI + containerd + buildx +
# compose plugin. The apt path uses the distro packages
# (docker.io + docker-compose-plugin), the same ones the build
# script already installs on Debian — no third-party repo to
# keep in sync. The pacman path is the Arch equivalent.
# The `lmadmin` line is Lock's own username on HIS box: it only
# runs when an account called lmadmin actually exists on this
# machine, so the script does not break (or add a stranger) on
# any other machine. $(whoami) is always added (when missing).
dev_sh_docker_group_fix() {
  if id -nG "$(whoami)" 2>/dev/null | grep -qw docker; then
    echo "dev.sh: $(whoami) is already in the docker group."
  else
    echo "dev.sh: adding $(whoami) to the docker group (log out and back in, or run 'newgrp docker', for it to take effect)..."
    sudo usermod -a -G docker "$(whoami)" || { echo "dev.sh: could not add $(whoami) to the docker group." >&2; exit 1; }
    DEV_SH_DOCKER_GROUP_FIXED=1
  fi
  if id lmadmin >/dev/null 2>&1; then
    if id -nG lmadmin 2>/dev/null | grep -qw docker; then
      echo "dev.sh: lmadmin is already in the docker group."
    else
      echo "dev.sh: adding lmadmin (Lock's own user on his box) to the docker group..."
      sudo usermod -a -G docker lmadmin || { echo "dev.sh: could not add lmadmin to the docker group." >&2; exit 1; }
    fi
  fi
}
dev_sh_docker_enable() {
  if command -v systemctl >/dev/null 2>&1; then
    echo "dev.sh: enabling + starting the docker service..."
    sudo systemctl --now enable docker || { echo "dev.sh: could not enable/start docker — start it by hand (sudo systemctl --now enable docker) and re-run." >&2; exit 1; }
  else
    echo "dev.sh: no systemctl here — start the docker daemon by hand for this system."
  fi
}
if ! command -v docker >/dev/null 2>&1; then
  echo "dev.sh: docker not found — installing…"
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf config-manager --add-repo https://download.docker.com/linux/rhel/docker-ce.repo || { echo "dev.sh: could not add the Docker CE repo." >&2; exit 1; }
    sudo dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin || { echo "dev.sh: docker install failed." >&2; exit 1; }
    dev_sh_docker_enable
    dev_sh_docker_group_fix
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y docker.io docker-compose-plugin || { echo "dev.sh: docker install failed." >&2; exit 1; }
    dev_sh_docker_enable
    dev_sh_docker_group_fix
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --noconfirm docker docker-compose || { echo "dev.sh: docker install failed." >&2; exit 1; }
    dev_sh_docker_enable
    dev_sh_docker_group_fix
  else
    echo "dev.sh: no supported package manager found (dnf, apt-get or pacman)." >&2
    echo "Install Docker from https://docs.docker.com/engine/install/ and re-run ./dev.sh" >&2
    exit 1
  fi
  command -v docker >/dev/null 2>&1 || { echo "dev.sh: docker is still not available after the install attempt." >&2; exit 1; }
elif ! docker compose version >/dev/null 2>&1; then
  echo "dev.sh: docker is installed but 'docker compose' does not work — installing the compose plugin…"
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf -y install docker-compose-plugin || { echo "dev.sh: compose plugin install failed." >&2; exit 1; }
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y docker-compose-plugin || { echo "dev.sh: compose plugin install failed." >&2; exit 1; }
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --noconfirm docker-compose || { echo "dev.sh: compose plugin install failed." >&2; exit 1; }
  else
    echo "dev.sh: no supported package manager found (dnf, apt-get or pacman) — install the docker compose plugin by hand." >&2
    exit 1
  fi
  docker compose version >/dev/null 2>&1 || { echo "dev.sh: 'docker compose' still does not work after the install attempt." >&2; exit 1; }
fi
# Docker is installed but the user cannot use it yet: warn, do not
# change anything here (the install path above already fixes the
# group when it installs Docker). Re-log-in after the usermod.
# (Skipped when this very run just added the user — the group
# still does not show up in this shell until re-login, and the
# message above already said so.)
if [ "${DEV_SH_DOCKER_GROUP_FIXED:-0}" != "1" ] && command -v docker >/dev/null 2>&1 && ! id -nG "$(whoami)" 2>/dev/null | grep -qw docker; then
  echo "dev.sh: note — $(whoami) is not in the docker group, so 'docker compose up' will fail with 'permission denied'."
  echo "dev.sh: fix it with: sudo usermod -a -G docker $(whoami)   (then log out and back in, or run 'newgrp docker')"
fi
if ! command -v bzip2 >/dev/null 2>&1; then
  echo "dev.sh: bzip2 not found (needed for bzcat) — installing…"
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y bzip2 || { echo "dev.sh: bzip2 install failed." >&2; exit 1; }
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y bzip2 || { echo "dev.sh: bzip2 install failed." >&2; exit 1; }
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --noconfirm bzip2 || { echo "dev.sh: bzip2 install failed." >&2; exit 1; }
  else
    echo "dev.sh: no supported package manager found (dnf, apt-get or pacman) — install bzip2 by hand." >&2
    exit 1
  fi
  command -v bzip2 >/dev/null 2>&1 || { echo "dev.sh: bzip2 is still not available after the install attempt." >&2; exit 1; }
fi
# v0.0.61 (item 2): Playwright — the frontend test suites
# (`npm run test:playwright` in ./frontend, and the node
# harnesses in frontend/tests/ via puppeteer) need a Chromium
# browser. The app pins @playwright/test in
# frontend/package.json (devDependencies), so the version below
# is read from that file — never a hardcoded or mismatched
# major. The check is idempotent: when a working Playwright +
# Chromium is already there (a global `playwright` CLI, or the
# local install in frontend/node_modules, plus a cached
# Chromium — the same caches playwright.config.ts itself looks
# in) it prints that and does nothing. Only when one half is
# missing does it install: `npm install -g playwright@<pinned>`
# then `playwright install chromium` (the browser download needs
# the network once). A failed install step stops dev.sh with a
# clear message and the manual command to run instead.
dev_sh_pw_pinned=$(node -p "require('./frontend/package.json').devDependencies['@playwright/test'].replace(/^[\^~]/,'')" 2>/dev/null || true)
dev_sh_pw_pinned_major=$(printf '%s' "$dev_sh_pw_pinned" | cut -d. -f1)
dev_sh_pw_ver=""
if command -v playwright >/dev/null 2>&1; then
  dev_sh_pw_ver=$(playwright --version 2>/dev/null | grep -o '[0-9][0-9.]*' | head -n 1 || true)
elif [ -x frontend/node_modules/.bin/playwright ]; then
  dev_sh_pw_ver=$( (cd frontend && npx playwright --version 2>/dev/null) | grep -o '[0-9][0-9.]*' | head -n 1 || true)
fi
dev_sh_pw_major=$(printf '%s' "$dev_sh_pw_ver" | cut -d. -f1)
dev_sh_chromium=""
for dev_sh_pw_cand in "$HOME/.cache/ms-playwright/chromium-"*/chrome-linux/chrome "$HOME/.cache/ms-playwright/chromium_headless_shell-"*/chrome-headless-shell-linux64/chrome-headless-shell "$HOME/.cache/puppeteer/chrome/"*/chrome-linux64/chrome; do
  if [ -x "$dev_sh_pw_cand" ]; then dev_sh_chromium="$dev_sh_pw_cand"; break; fi
done
if [ -n "$dev_sh_pw_ver" ] && [ "$dev_sh_pw_major" = "$dev_sh_pw_pinned_major" ] && [ -n "$dev_sh_chromium" ]; then
  echo "dev.sh: Playwright $dev_sh_pw_ver + Chromium already installed ($dev_sh_chromium) — skipping."
else
  if [ -z "$dev_sh_pw_ver" ]; then
    echo "dev.sh: Playwright is not installed — installing playwright@$dev_sh_pw_pinned (pinned in frontend/package.json)…"
  elif [ "$dev_sh_pw_major" != "$dev_sh_pw_pinned_major" ]; then
    echo "dev.sh: Playwright $dev_sh_pw_ver is installed but the app pins major $dev_sh_pw_pinned_major (frontend/package.json) — installing playwright@$dev_sh_pw_pinned…"
  fi
  if [ -z "$dev_sh_chromium" ]; then
    echo "dev.sh: no cached Chromium found — installing the Chromium browser after the Playwright package…"
  fi
  npm install -g "playwright@$dev_sh_pw_pinned" || { echo "dev.sh: Playwright install failed — try it by hand: npm install -g playwright@$dev_sh_pw_pinned (sudo if your global npm dir needs root), then re-run ./dev.sh" >&2; exit 1; }
  command -v playwright >/dev/null 2>&1 || { echo "dev.sh: 'playwright' is still not on PATH after the install — check your npm global bin dir is on PATH, then re-run ./dev.sh" >&2; exit 1; }
  playwright install chromium || { echo "dev.sh: Chromium install failed — try it by hand: npx playwright install chromium (needs the network once), then re-run ./dev.sh" >&2; exit 1; }
  dev_sh_chromium=""
  for dev_sh_pw_cand in "$HOME/.cache/ms-playwright/chromium-"*/chrome-linux/chrome "$HOME/.cache/ms-playwright/chromium_headless_shell-"*/chrome-headless-shell-linux64/chrome-headless-shell "$HOME/.cache/puppeteer/chrome/"*/chrome-linux64/chrome; do
    if [ -x "$dev_sh_pw_cand" ]; then dev_sh_chromium="$dev_sh_pw_cand"; break; fi
  done
  [ -n "$dev_sh_chromium" ] || { echo "dev.sh: Chromium is still not found after the install — try it by hand: npx playwright install chromium, then re-run ./dev.sh" >&2; exit 1; }
  echo "dev.sh: Playwright $(playwright --version 2>/dev/null) + Chromium installed ($dev_sh_chromium)."
fi
unset dev_sh_pw_pinned dev_sh_pw_pinned_major dev_sh_pw_ver dev_sh_pw_major dev_sh_chromium dev_sh_pw_cand
# v0.0.62 (items 2+3): musl target + build dependencies for the
# static binary. The backend now builds for
# x86_64-unknown-linux-musl (see the build line below): a static
# binary with vendored OpenSSL (backend/Cargo.toml) that runs on
# any x86_64 Linux with no system libssl and no system libc — the
# v0.0.61 "recompile on Rocky" reminder is superseded by it (see
# the check after the build). That needs three things on this
# host, all installed here when missing, in the same pattern as
# the node/Docker/bzip2 blocks above:
#   1. the musl Rust target (`rustup target add ...`, skipped
#      when already installed — needs the network once),
#   2. a musl C compiler for the C code the build compiles
#      (vendored OpenSSL, libssh2, zlib): `musl-gcc`,
#   3. the OpenSSL headers + pkg-config, and perl + make. The
#      VENDORED build itself needs NEITHER the headers NOR
#      pkg-config (openssl-sys builds its own sources and never
#      probes the system — verified in the sandbox: the musl
#      binary has no system libssl anywhere near it), but
#      libz-sys still probes pkg-config for a system zlib, and a
#      future non-vendored build would need the headers, so they
#      are installed as belt-and-braces, exactly as Lock asked.
#      perl + make ARE needed (openssl-src runs ./Configure +
#      make to build the vendored OpenSSL).
# Package names per manager (verified):
#   dnf:     musl-gcc (Fedora; EPEL 10 — Rocky 9 / EL9 has no
#            musl-gcc in its repos, see the COPR fallback below),
#            openssl-devel pkgconf-pkg-config perl make
#   apt:     musl-tools musl-dev libssl-dev pkg-config perl make
#   pacman:  musl openssl pkgconf perl make
#   (Arch ships the OpenSSL headers in `openssl` itself — there
#   is no -devel split — and pkg-config comes from `pkgconf`.)
# Idempotent: each check looks for the actual tool/file first
# and installs only what is missing; an already-installed
# package is a no-op for the package manager itself.
if command -v musl-gcc >/dev/null 2>&1; then
  echo "dev.sh: musl-gcc already installed — skipping."
elif command -v dnf >/dev/null 2>&1; then
  echo "dev.sh: musl-gcc not found — installing (dnf)…"
  sudo dnf install -y musl-gcc || {
    echo "dev.sh: dnf could not install musl-gcc." >&2
    echo "dev.sh: Rocky 9 / EL9 has no musl-gcc in its repos (Fedora and EPEL 10 do) — enable the COPR and retry:" >&2
    echo "dev.sh:   sudo dnf copr enable taocris/musl && sudo dnf install -y musl-gcc" >&2
    exit 1
  }
  command -v musl-gcc >/dev/null 2>&1 || { echo "dev.sh: musl-gcc is still not available after the install." >&2; exit 1; }
elif command -v apt-get >/dev/null 2>&1; then
  echo "dev.sh: musl-gcc not found — installing musl-tools + musl-dev (apt)…"
  sudo apt-get update && sudo apt-get install -y musl-tools musl-dev || { echo "dev.sh: apt install failed (musl-tools musl-dev)." >&2; exit 1; }
  command -v musl-gcc >/dev/null 2>&1 || { echo "dev.sh: musl-gcc is still not available after the install." >&2; exit 1; }
elif command -v pacman >/dev/null 2>&1; then
  echo "dev.sh: musl-gcc not found — installing musl (pacman)…"
  sudo pacman -S --noconfirm musl || { echo "dev.sh: pacman install failed (musl)." >&2; exit 1; }
  command -v musl-gcc >/dev/null 2>&1 || { echo "dev.sh: musl-gcc is still not available after the install." >&2; exit 1; }
else
  echo "dev.sh: no supported package manager found (dnf, apt-get or pacman) — install musl-gcc by hand, then re-run ./dev.sh" >&2
  exit 1
fi
if [ -f /usr/include/openssl/ssl.h ] && command -v pkg-config >/dev/null 2>&1 && command -v perl >/dev/null 2>&1 && command -v make >/dev/null 2>&1; then
  echo "dev.sh: OpenSSL headers + pkg-config + perl + make already present — skipping."
elif command -v dnf >/dev/null 2>&1; then
  echo "dev.sh: installing openssl-devel pkgconf-pkg-config perl make (dnf)…"
  sudo dnf install -y openssl-devel pkgconf-pkg-config perl make || { echo "dev.sh: dnf install failed (openssl-devel pkgconf-pkg-config perl make)." >&2; exit 1; }
elif command -v apt-get >/dev/null 2>&1; then
  echo "dev.sh: installing libssl-dev pkg-config perl make (apt)…"
  sudo apt-get update && sudo apt-get install -y libssl-dev pkg-config perl make || { echo "dev.sh: apt install failed (libssl-dev pkg-config perl make)." >&2; exit 1; }
elif command -v pacman >/dev/null 2>&1; then
  echo "dev.sh: installing openssl pkgconf perl make (pacman)…"
  sudo pacman -S --noconfirm openssl pkgconf perl make || { echo "dev.sh: pacman install failed (openssl pkgconf perl make)." >&2; exit 1; }
else
  echo "dev.sh: no supported package manager found (dnf, apt-get or pacman) — install the OpenSSL headers + pkg-config + perl + make by hand, then re-run ./dev.sh" >&2
  exit 1
fi
if ! command -v rustup >/dev/null 2>&1; then
  echo "dev.sh: rustup is not installed, so the musl target cannot be added (cargo here did not come from rustup)." >&2
  echo "dev.sh: install Rust with rustup (https://rustup.rs), then re-run ./dev.sh" >&2
  exit 1
fi
if rustup target list --installed 2>/dev/null | grep -q 'x86_64-unknown-linux-musl'; then
  echo "dev.sh: musl target x86_64-unknown-linux-musl already installed — skipping."
else
  echo "dev.sh: adding the musl target x86_64-unknown-linux-musl (needs the network once)…"
  rustup target add x86_64-unknown-linux-musl || { echo "dev.sh: rustup target add failed — try it by hand: rustup target add x86_64-unknown-linux-musl" >&2; exit 1; }
fi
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
# v0.0.50 (item 0) — install scripts, approved up front. npm 12
# blocks dependency install scripts (preinstall/install/
# postinstall) unless the project approves them in package.json's
# `allowScripts` field, and prints a wall of "npm warn
# install-scripts" when it blocks one. Two of our devDependencies
# have legitimate postinstalls: esbuild's validates that the right
# platform binary is present, and puppeteer's downloads the Chrome
# build the frontend test suites launch. frontend/package.json
# approves both by name ("allowScripts": { "esbuild": true,
# "puppeteer": true }), so a fresh `npm install` runs them and
# stays quiet. One wrinkle: a node_modules created BEFORE the
# approval existed keeps its scripts skipped — npm does not re-run
# them just because the approval appeared. The rebuild below heals
# that: `npm rebuild` re-runs the two packages' install scripts
# (a no-op check when they already ran). It is gated on the npm
# actually having the install-scripts regime (`npm install-scripts
# ls` exits non-zero on npm <= 10, where scripts always run and no
# heal is needed).
if (cd frontend && npm install-scripts ls >/dev/null 2>&1); then
  (cd frontend && npm rebuild esbuild puppeteer)
fi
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
# v0.0.62 (item 2) — MUSL: the backend builds for
# x86_64-unknown-linux-musl (dev profile here — the build scripts
# use --release for the same target), so the binary is static:
# no system libssl, no system libc. `cargo run` below needs the
# same --target or it would run the glibc binary instead.
cargo build --target x86_64-unknown-linux-musl --bin admindash4
# v0.0.62 (items 1+2) — the v0.0.61 REMEMBER reminder is
# SUPERSEDED: this binary is static (musl + vendored OpenSSL),
# so there is no linked libssl to warn about. The check below
# proves it instead of hoping: a static musl binary has NO
# NEEDED entries at all (readelf -d prints nothing). If a
# libssl/libcrypto NEEDED entry ever shows up here, the vendored
# build broke and the binary is host-coupled again — say so
# loudly. (If you ever build WITHOUT the musl target — plain
# `cargo build` — the old rule comes back: that binary links
# this host's libssl, so recompile on the target before
# deploying it elsewhere.)
if command -v readelf >/dev/null 2>&1; then
  musl_linked=$(readelf -d target/x86_64-unknown-linux-musl/debug/admindash4 2>/dev/null | grep -i 'libssl\|libcrypto' || true)
  if [ -n "$musl_linked" ]; then
    echo "dev.sh: WARNING — the musl binary still links a system OpenSSL: $musl_linked" >&2
    echo "dev.sh: the vendored-OpenSSL build broke somewhere — check backend/Cargo.toml (ssh2 vendored-openssl) before deploying." >&2
  else
    echo "dev.sh: musl binary: no libssl/libcrypto linked (static, vendored OpenSSL) — runs on any x86_64 Linux, Rocky 9 included. No recompile-on-target needed."
  fi
else
  echo "dev.sh: (no readelf here — check the musl binary by hand: readelf -d backend/target/x86_64-unknown-linux-musl/debug/admindash4 | grep -i libssl)"
fi
# v0.0.69, exclusive since v0.0.70: DEFAULT_SITE_BOARD —
# this copy's default tree, by NAME (e.g.
# DEFAULT_SITE_BOARD=OR ./dev.sh). Per-deployment override:
# it lives in the environment, NOT in the dataset, and it
# is NOT synced, so synced copies can each default to their
# own site's tree (Site #1 "OR", Site #2 "SW"). If the name
# matches an existing tree, ONLY that tree starts open in
# the left navbar (every other tree starts closed) and the
# home-page ButtonBoard shows ONLY its board. Unset, empty,
# or naming no existing tree = Manage navbar settings and
# only the Bookmarks board on the home page (Manage shows a
# warning for a name that matches nothing). The
# /buttonboard page always shows every board. The tree must
# also be ticked "Show in navbar" / "Show in buttonboard"
# in Manage > Trees. It is passed through below when set;
# unset stays unset.
#DEV=1 DATA_DIR="$ROOT/data" STATIC_DIR="$ROOT/frontend/dist" PORT="${PORT:-9999}" bacon run # <-- doesnt catch my changes to label/blah.rs!!
# v0.0.77: AD4_MAIN_HOST passes through the same way
# (AD4_MAIN_HOST=admindash4 ./dev.sh) — superficial
# per-deployment override of the synced Manage main
# hostname for this copy only; never stored in the
# dataset, never synced. Manage shows it read-only.
# v0.0.78: this copy's navbar also shows it as the site
# title (Manage > Site title keeps the synced value).
DEV=1 DATA_DIR="$ROOT/data" STATIC_DIR="$ROOT/frontend/dist" PORT="${PORT:-9999}" DEFAULT_SITE_BOARD="${DEFAULT_SITE_BOARD:-}" AD4_MAIN_HOST="${AD4_MAIN_HOST:-}" cargo run --target x86_64-unknown-linux-musl --bin admindash4 # <-- Works perfect




