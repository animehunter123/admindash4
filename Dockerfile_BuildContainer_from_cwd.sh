

#!/bin/bash
# Dockerfile_BuildContainer_from_cwd.sh — build admindash4 and stage
# everything the offline homelab VM needs to upgrade, in /tmp.
#
# Run it from anywhere: it cds to its own directory (the project root,
# the folder with VERSION, Dockerfile and docker-compose.yml). It asks
# yes/no at each step, in the style of the old admindash3 script this
# is adapted from — press y only for the steps you want.
#
# What it produces, in /tmp (all named with the version):
#   admindash4_dockerimage_<version>.tar.bz2   the image, ready to `docker load`
#   admindash4_sourcecode_<version>.tar.gz     the source (no target/, no
#                                               node_modules/, no dist/, NO data/)
#   admindash4_loadnotes_<version>.txt         step-by-step load + upgrade notes
#   admindash4_rustnpmenviron_<version>.tar     (optional) ~/.cargo + ~/.rustup
#                                               + a portable Node/npm toolchain
#
# THE DATA RULE — read this before you upgrade anything:
#   The image contains NO data. The container mounts your live data
#   directory as a volume (docker-compose.yml: ./data:/data), and the
#   app loads whatever is in it on startup. The source tarball in /tmp
#   therefore deliberately EXCLUDES ./data — an old copy of the data
#   must never overwrite the live one. On the VM, keep (or copy) your
#   LIVE ./data next to docker-compose.yml and `docker compose up -d`.
#   When the backend moves from JSON to SQLite, the database file will
#   live in ./data too, so the same mount — and the same upgrade steps
#   in the load notes — keep working unchanged.
#
# The quick version of this script is ./build-container.sh (build +
# optional image export only, no prompts, no source tarball).

set -euo pipefail
cd "$(dirname "$0")"

# Grab the version from the top-level VERSION file (single source of
# truth — Cargo.toml package version is kept in sync; VERSION remains the release source of truth), plus the
# git hash when this is a checkout.
version=$(tr -d ' \t\r\n' <VERSION)
if git rev-parse --short HEAD >/dev/null 2>&1; then version="${version}-$(git rev-parse --short HEAD)"; fi
echo "Building admindash4:$version"

# --- 0. Docker -----------------------------------------------------------
if ! command -v docker >/dev/null 2>&1; then
  read -p "INSTALL: docker is not installed. Install it with apt (docker.io + compose plugin)? (y/N): " docker_choice
  if [[ "$docker_choice" =~ ^[Yy]$ ]]; then
    apt-get update && apt-get install -y docker.io docker-compose-plugin
  else
    echo "Cannot build without docker. Install it and re-run this script."
    exit 1
  fi
fi

# --- 1. Host toolchain (REQUIRED for the build below) ---------------
# The image does NOT compile anything (see the Dockerfile header):
# the frontend and the backend are built ON THIS HOST, and the
# Dockerfile only packages the two results. That is what makes the
# image build work with NO network access at all. So the host DOES
# need Rust and Node, and the dependency caches already populated
# (run `npm install` in ./frontend and one online `cargo build`
# once, while you have internet). The BUILD step below proves the
# offline build works before anything is packaged.
# v0.0.2: the backend now also builds C code on the host —
# RemoteShell's ssh2 transport vendors libssh2 (compiled with cc
# from build-essential) against OpenSSL, so the host needs
# libssl-dev (in the apt line below) and pkg-config.
# cmake is NOT needed. No libssh2-1-dev is needed anywhere:
# libssh2-sys vendors the library and links it statically.
# (v0.0.62: the runtime image no longer installs libssl3 +
# zlib1g — the musl binary is static; see the Dockerfile.)
# v0.0.62 (items 1+2): the backend now builds for musl with
# VENDORED OpenSSL (backend/Cargo.toml: ssh2 vendored-openssl),
# so the binary is static — no system libssl at runtime. The
# host still needs the musl C compiler (musl-gcc: the vendored
# OpenSSL, libssh2 and zlib are C code) and perl + make (the
# vendored OpenSSL build runs ./Configure + make), plus the
# OpenSSL headers + pkg-config as belt-and-braces (the vendored
# build itself never probes the system — openssl-sys builds its
# own sources — but libz-sys still probes pkg-config, and a
# future non-vendored build would need the headers). The apt
# line below installs them for Debian; the unconditional block
# after this step installs the same set on dnf / pacman when
# the host has those instead (the prompt above is Debian-only
# because this script grew up on the Debian VM — the block
# below is not).
read -p "INSTALL: Do you need to install Rust/Node on this Debian host? (y/N): " user_choice
if [[ "$user_choice" =~ ^[Yy]$ ]]; then
  # 1. Update and install packages cleanly.
  apt-get update && apt-get install -y curl git build-essential pkg-config libssl-dev musl-tools musl-dev perl make nodejs npm
  # 2. Install Rustup safely.
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # 3. Source the environment instead of hardcoding a broken tilde path.
  . "$HOME/.cargo/env"
  # 4. Warn, don't fail, if the distro Node is too old: the frontend
  #    wants Node 20+ (see dev.sh) and Debian's nodejs is older. The
  #    Docker build is unaffected (it packages the host build), but
  #    the host frontend build below needs Node 20+.
  if command -v node >/dev/null 2>&1; then
    node_major=$(node -v | sed 's/^v//; s/\..*//')
    if [ "$node_major" -lt 20 ]; then
      echo "WARNING: node $(node -v) is older than 20 — install a newer Node before building the frontend."
    fi
  fi
fi

# v0.0.62 (items 2+3): musl build dependencies — UNCONDITIONAL
# but idempotent (nothing is installed twice, nothing prompts):
# this runs whether or not the INSTALL prompt above was taken,
# because the BUILD step below needs these even on a host whose
# Rust/Node are already installed. Package names per manager:
#   dnf:     musl-gcc openssl-devel pkgconf-pkg-config perl make
#            (musl-gcc: Fedora / EPEL 10 only — Rocky 9 / EL9 has
#            no musl-gcc in its repos, see the COPR fallback below)
#   apt:     musl-tools musl-dev libssl-dev pkg-config perl make
#   pacman:  musl openssl pkgconf perl make
#            (Arch ships the OpenSSL headers in `openssl` itself —
#            there is no -devel split — and pkg-config comes from
#            `pkgconf`.)
# Each check looks for the actual tool/file first and installs
# only what is missing. Anything that cannot be installed stops
# the script with the command to run by hand — a musl build
# without musl-gcc fails much later and much more confusingly.
if ! command -v musl-gcc >/dev/null 2>&1; then
  echo "MUSL: musl-gcc not found — installing the musl C compiler…"
  if command -v dnf >/dev/null 2>&1; then
    sudo dnf install -y musl-gcc || {
      echo "ERROR: dnf could not install musl-gcc." >&2
      echo "Rocky 9 / EL9 has no musl-gcc in its repos (Fedora and EPEL 10 do) — enable the COPR and retry:" >&2
      echo "  sudo dnf copr enable taocris/musl && sudo dnf install -y musl-gcc" >&2
      exit 1
    }
  elif command -v apt-get >/dev/null 2>&1; then
    sudo apt-get update && sudo apt-get install -y musl-tools musl-dev || { echo "ERROR: apt install failed (musl-tools musl-dev)." >&2; exit 1; }
  elif command -v pacman >/dev/null 2>&1; then
    sudo pacman -S --noconfirm musl || { echo "ERROR: pacman install failed (musl)." >&2; exit 1; }
  else
    echo "ERROR: no supported package manager found (dnf, apt-get or pacman) — install musl-gcc by hand, then re-run this script." >&2
    exit 1
  fi
  command -v musl-gcc >/dev/null 2>&1 || { echo "ERROR: musl-gcc is still not available after the install." >&2; exit 1; }
else
  echo "MUSL: musl-gcc already installed — skipping."
fi
if [ -f /usr/include/openssl/ssl.h ] && command -v pkg-config >/dev/null 2>&1 && command -v perl >/dev/null 2>&1 && command -v make >/dev/null 2>&1; then
  echo "MUSL: OpenSSL headers + pkg-config + perl + make already present — skipping."
elif command -v dnf >/dev/null 2>&1; then
  echo "MUSL: installing openssl-devel pkgconf-pkg-config perl make (dnf)…"
  sudo dnf install -y openssl-devel pkgconf-pkg-config perl make || { echo "ERROR: dnf install failed (openssl-devel pkgconf-pkg-config perl make)." >&2; exit 1; }
elif command -v apt-get >/dev/null 2>&1; then
  echo "MUSL: installing libssl-dev pkg-config perl make (apt)…"
  sudo apt-get update && sudo apt-get install -y libssl-dev pkg-config perl make || { echo "ERROR: apt install failed (libssl-dev pkg-config perl make)." >&2; exit 1; }
elif command -v pacman >/dev/null 2>&1; then
  echo "MUSL: installing openssl pkgconf perl make (pacman)…"
  sudo pacman -S --noconfirm openssl pkgconf perl make || { echo "ERROR: pacman install failed (openssl pkgconf perl make)." >&2; exit 1; }
else
  echo "ERROR: no supported package manager found (dnf, apt-get or pacman) — install the OpenSSL headers + pkg-config + perl + make by hand, then re-run this script." >&2
  exit 1
fi
# The musl Rust target (idempotent — rustup skips it when installed).
if ! command -v rustup >/dev/null 2>&1; then
  echo "ERROR: rustup is not installed, so the musl target cannot be added (cargo here did not come from rustup)." >&2
  echo "Install Rust with rustup (https://rustup.rs), then re-run this script." >&2
  exit 1
fi
if rustup target list --installed 2>/dev/null | grep -q 'x86_64-unknown-linux-musl'; then
  echo "MUSL: target x86_64-unknown-linux-musl already installed — skipping."
else
  echo "MUSL: adding the musl target x86_64-unknown-linux-musl (needs the network once)…"
  rustup target add x86_64-unknown-linux-musl || { echo "ERROR: rustup target add failed — try it by hand: rustup target add x86_64-unknown-linux-musl" >&2; exit 1; }
fi

# RUSTENV: deliberately NOT done (the old admindash3 script did this):
#   rm -rf "$HOME/.cargo/registry" "$HOME/.cargo/git"
# That wipes the dependency cache of EVERY other Rust project on this
# machine. admindash4 doesn't need it: the offline build below only
# reads the cache, never cleans it.

# BUILD: compile the frontend and the backend ON THIS HOST, fully
# offline, using the caches already on this machine. This step is
# REQUIRED — the Dockerfile only packages the two results, so if
# this fails (no cache, no toolchain) the image build cannot work.
# The backend uses --locked (Cargo.lock is the truth) and --offline
# (no network, ever). The frontend needs frontend/node_modules
# already installed (npm ci / npm install needs the network once);
# if it is missing, offer to install it now, or stop.
echo "BUILD: building the frontend + backend on this host (offline)..."
echo "ASSETS: verifying the vendored SVG icons, sprite and favicons..."
# v0.0.36: check-icons.sh is the single gate (every manifest icon file
# + sprite symbols + both favicons). Download/repair ONLY when it
# fails — a fresh checkout has no icon files, so the check fails there
# and this repairs it once; on later runs the check passes with no
# network. If the repair still leaves the assets incomplete, the
# second check fails and the build stops here.
if ! bash ./scripts/check-icons.sh; then
  echo "ASSETS: check failed — running scripts/download-assets.sh to repair (needs the network once)..."
  bash ./scripts/download-assets.sh
  bash ./scripts/check-icons.sh
fi
if [ -d frontend/node_modules ] && command -v node >/dev/null 2>&1; then
  node_major=$(node -v | sed 's/^v//; s/\..*//')
  if [ "$node_major" -ge 20 ]; then
    (cd frontend && npm run build)
  else
    echo "BUILD FAILED: node $(node -v) is older than 20 — install a newer Node, then re-run."
    exit 1
  fi
else
  read -p "BUILD: frontend/node_modules is missing (npm install needs the network once). Install it now? (y/N): " npm_choice
  if [[ "$npm_choice" =~ ^[Yy]$ ]]; then
    (cd frontend && npm install --no-audit --no-fund && npm run build)
  else
    echo "BUILD FAILED: cannot build the frontend offline without node_modules. Run 'npm install' in ./frontend once (while online), then re-run."
    exit 1
  fi
fi
if [[ ! -f backend/Cargo.lock ]]; then
  echo "WARNING: backend/Cargo.lock is missing; generating one from the local Cargo cache (offline)."
  (cd backend && cargo generate-lockfile --offline)
fi
# v0.0.62 (items 1+2) — MUSL + vendored OpenSSL: the backend
# builds for x86_64-unknown-linux-musl (see the block above for
# the toolchain setup), so the binary is STATIC — no system
# libssl, no system libc at runtime. That replaces the v0.0.61
# REMEMBER reminder (recompile on Rocky): the check below proves
# the binary has no libssl NEEDED entries instead of hoping.
# The musl binary lands at
# backend/target/x86_64-unknown-linux-musl/release/admindash4
# (NOT backend/target/release/admindash4) — the Dockerfile COPY,
# .dockerignore and the notes below all use that path. (If you
# ever build WITHOUT the musl target — plain `cargo build` — the
# old rule comes back: that binary links this host's libssl, so
# recompile on the target before deploying it elsewhere.)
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
echo "BUILD: host artifacts ready (backend/target/x86_64-unknown-linux-musl/release/admindash4 + frontend/dist/)."

# DOCKER: the image only packages the host-built artifacts (see the
# Dockerfile header), so there are no host file handles to clear —
# stopping the live container is optional, and stopping the homepage
# in the middle of the day is rude. Only stop it if you are about to
# rebuild in place on this same machine.
read -p "DOCKER: Stop the running admindash4 container first? (y/N): " stop_choice
if [[ "$stop_choice" =~ ^[Yy]$ ]]; then
  docker compose down || true
fi

# Build the image (packaging only — the host already built the
# binary + dist/, so this needs no network; see the Dockerfile
# header). The .dockerignore keeps the build context to just the
# two artifacts, so no live data or dependency cache is ever sent
# to the Docker daemon.
echo "DOCKER: building admindash4:$version"
docker build \
  -t "admindash4:$version" \
  -t admindash4:latest \
  .

# BACKUP: the build never touches ./data, but the upgrade on the VM
# will — and a backup is cheaper than a restore. This copies the live
# data directory next to this script's /tmp exports.
if [ -d ./data ]; then
  read -p "BACKUP: Copy your live ./data to a timestamped backup in /tmp first? (y/N): " backup_choice
  if [[ "$backup_choice" =~ ^[Yy]$ ]]; then
    stamp=$(date +%Y%m%d-%H%M%S)
    cp -a ./data "/tmp/admindash4_data_backup_${stamp}"
    echo "BACKUP: live data copied to /tmp/admindash4_data_backup_${stamp}"
  fi
fi

# TOOLCHAIN: Export Rust/Cargo AND Node/npm so the destination VM can
# run both `cargo` and `node`/`npm` after restoring this archive.
# Cargo keeps its registry/git cache under ~/.cargo; Rustup keeps the
# compiler under ~/.rustup. Node is copied into a self-contained
# ~/.local/admindash4-toolchain tree, with npm's CLI package alongside.
read -p "EXPORT: Do you want to export the Rust + Node compile environment of admindash4:$version to /tmp? (y/N): " rustnpmenv_choice
if [[ "$rustnpmenv_choice" =~ ^[Yy]$ ]]; then
  command -v node >/dev/null 2>&1 || { echo "EXPORT FAILED: node is not installed."; exit 1; }
  command -v npm >/dev/null 2>&1 || { echo "EXPORT FAILED: npm is not installed."; exit 1; }
  command -v cargo >/dev/null 2>&1 || { echo "EXPORT FAILED: cargo is not installed."; exit 1; }
  command -v rustc >/dev/null 2>&1 || { echo "EXPORT FAILED: rustc is not installed."; exit 1; }
  # The tar restores ~/.cargo + ~/.rustup, so the Rust side only works
  # when the toolchain lives there (rustup layout). An apt-installed
  # cargo in /usr/bin would NOT be in the archive — warn, don't guess.
  if [ ! -x "$HOME/.cargo/bin/cargo" ]; then
    echo "EXPORT WARNING: cargo is not under ~/.cargo/bin — the archive restores"
    echo "  ~/.cargo + ~/.rustup, so a cargo installed elsewhere (e.g. apt) will"
    echo "  NOT be on the destination. Install Rust with rustup first if you"
    echo "  want the destination to have cargo."
  fi

  toolchain="$HOME/.local/admindash4-toolchain"
  rm -rf "$toolchain"
  mkdir -p "$toolchain/bin" "$toolchain/lib/node_modules" "$toolchain/share" "$HOME/.npm"

  node_real=$(readlink -f "$(command -v node)")
  npm_real=$(readlink -f "$(command -v npm)")
  npm_root=$(dirname "$(dirname "$npm_real")")
  npm_modules_root=$(dirname "$npm_root")
  if [[ ! -f "$npm_root/package.json" || ! -f "$npm_root/bin/npm-cli.js" ]]; then
    echo "EXPORT FAILED: could not locate npm's package directory from $npm_real"
    exit 1
  fi
  # Copy npm's own package directory to lib/node_modules/npm — the
  # exact path the bin/npm wrapper below execs. Never copy the whole
  # parent directory: on some hosts it is NOT a node_modules folder
  # (e.g. /opt/hatch-image/bin, which also holds unrelated tools, or
  # any prefix whose npm package is named something other than
  # "npm"), so a blind copy both bloats the archive and lands npm
  # under the wrong name, breaking the wrapper.
  # Debian/Ubuntu split npm's runtime dependencies into sibling
  # packages under /usr/share/nodejs (semver, nopt, ...). Those are
  # only copied when they are actual npm dependencies: read the names
  # out of npm's own package.json and copy just those siblings.
  # destination only needs the files readable and executable, not
  # the build host's uid/gid — and `cp -a` aborts the whole script
  # under `set -e` when it cannot chown (e.g. copying root-owned
  # /usr/share/nodejs files as a non-root user).
  cp -L --no-preserve=ownership "$node_real" "$toolchain/bin/node"
  cp -a --no-preserve=ownership "$npm_root" "$toolchain/lib/node_modules/npm"
  if [ -f "$npm_root/package.json" ] && command -v node >/dev/null 2>&1; then
    node -e 'const fs=require("fs");const p=JSON.parse(fs.readFileSync(process.argv[1],"utf8"));console.log(Object.keys({...p.dependencies,...p.optionalDependencies}))' "$npm_root/package.json" 2>/dev/null | tr ' ' '\n' | while read -r dep; do
      [ -n "$dep" ] || continue
      [ "$dep" = "npm" ] && continue
      if [ -e "$npm_modules_root/$dep" ]; then
        cp -a --no-preserve=ownership "$npm_modules_root/$dep" "$toolchain/lib/node_modules/"
      fi
    done
  fi
  cat >"$toolchain/bin/npm" <<'NPM_WRAPPER'
#!/bin/sh
HERE="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
exec "$HERE/node" "$HERE/../lib/node_modules/npm/bin/npm-cli.js" "$@"
NPM_WRAPPER
  cat >"$toolchain/bin/npx" <<'NPX_WRAPPER'
#!/bin/sh
HERE="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
exec "$HERE/node" "$HERE/../lib/node_modules/npm/bin/npx-cli.js" "$@"
NPX_WRAPPER
  chmod +x "$toolchain/bin/npm" "$toolchain/bin/npx"

  # Portable environment entry points. Fish loads its conf.d file
  # automatically once extracted; Bash gets a safe one-time installer
  # that appends a managed source block without replacing ~/.bashrc.
  cat >"$toolchain/env.sh" <<'ENV_SH'
# Source this file from ~/.bashrc or ~/.profile.
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
export PATH="$HOME/.local/admindash4-toolchain/bin:$PATH"
ENV_SH
  cat >"$toolchain/env.fish" <<'ENV_FISH'
# Source this file from ~/.config/fish/config.fish, or copy the conf.d file.
fish_add_path --prepend $HOME/.cargo/bin $HOME/.local/admindash4-toolchain/bin
ENV_FISH
  mkdir -p "$HOME/.config/fish/conf.d"
  cat >"$HOME/.config/fish/conf.d/admindash4-toolchain.fish" <<'FISH_CONF'
# Added by admindash4 offline toolchain export.
fish_add_path --prepend $HOME/.cargo/bin $HOME/.local/admindash4-toolchain/bin
FISH_CONF
  cat >"$toolchain/enable-bash.sh" <<'ENABLE_BASH'
#!/bin/sh
set -eu
rc="$HOME/.bashrc"
marker='# >>> admindash4 offline toolchain >>>'
if ! grep -Fq "$marker" "$rc" 2>/dev/null; then
  mkdir -p "$(dirname "$rc")"
  {
    printf '\n%s\n' "$marker"
    printf '[ -f "$HOME/.local/admindash4-toolchain/env.sh" ] && . "$HOME/.local/admindash4-toolchain/env.sh"\n'
    printf '%s\n' '# <<< admindash4 offline toolchain <<<'
  } >> "$rc"
fi
printf 'Bash integration enabled. Open a new Bash shell or run: . "$HOME/.local/admindash4-toolchain/env.sh"\n'
ENABLE_BASH
  chmod +x "$toolchain/enable-bash.sh"
  # v0.0.60 (item 4b): enable-fish.sh, mirroring enable-bash.sh
  # for Fish. The notes used to name this file, but it was never
  # generated — only env.fish and the conf.d file existed, so a
  # Fish user following the notes hit a missing file. This one
  # appends the same kind of managed source block to
  # ~/.config/fish/config.fish (once only — re-running it adds
  # nothing). The archive ALSO installs the conf.d file, so a
  # fresh Fish shell usually has the toolchain already; this
  # script is the explicit once-only step, exactly like
  # enable-bash.sh is for Bash.
  cat >"$toolchain/enable-fish.sh" <<'ENABLE_FISH'
#!/bin/sh
set -eu
config="$HOME/.config/fish/config.fish"
marker='# >>> admindash4 offline toolchain >>>'
if ! grep -Fq "$marker" "$config" 2>/dev/null; then
  mkdir -p "$(dirname "$config")"
  {
    printf '\n%s\n' "$marker"
    printf 'if test -f "$HOME/.local/admindash4-toolchain/env.fish"\n'
    printf '    source "$HOME/.local/admindash4-toolchain/env.fish"\n'
    printf 'end\n'
    printf '%s\n' '# <<< admindash4 offline toolchain <<<'
  } >> "$config"
fi
printf 'Fish integration enabled. Open a new Fish shell or run: source "$HOME/.local/admindash4-toolchain/env.fish"\n'
ENABLE_FISH
  chmod +x "$toolchain/enable-fish.sh"
  if command -v ldd >/dev/null 2>&1; then
    if ldd "$node_real" 2>/dev/null | grep -q 'not found'; then
      echo "EXPORT FAILED: the source Node binary has unresolved shared libraries."
      ldd "$node_real" | grep 'not found' || true
      exit 1
    fi
    ldd "$node_real" > "$toolchain/share/node-ldd.txt" || true
  fi
  echo "EXPORT: Node $(node -v), npm $(npm -v)"
  # SMOKE TEST (v0.0.27): run the STAGED copies before tarring them.
  # The old script only ever ran the system node/npm, so a broken
  # staging (wrong npm path, missing sibling package) shipped
  # silently. If the staged npm cannot print its version, the
  # archive would be useless on the destination — fail here instead.
  staged_node="$("$toolchain/bin/node" --version)" || { echo "EXPORT FAILED: staged node does not run."; exit 1; }
  staged_npm="$("$toolchain/bin/npm" --version)" || { echo "EXPORT FAILED: staged npm does not run (check the npm copy above)."; exit 1; }
  echo "EXPORT: staged copies work: node $staged_node, npm $staged_npm"
  echo "EXPORT: Creating Rust + Node environment archive..."
  rm -f "/tmp/admindash4_rustnpmenviron_${version}.tar"
  tar --create --file "/tmp/admindash4_rustnpmenviron_${version}.tar" \
    --directory "$HOME" .cargo .rustup .npm .local/admindash4-toolchain .config/fish/conf.d/admindash4-toolchain.fish
  ls -lh "/tmp/admindash4_rustnpmenviron_${version}.tar"
fi

# EXPORT: docker image + source code + load notes, all to /tmp.
read -p "EXPORT: Do you want to export the docker image + source code of admindash4:$version to /tmp? (y/N): " export_choice
if [[ "$export_choice" =~ ^[Yy]$ ]]; then
  # v0.0.78 (item 2): name the toolchain tar that ACTUALLY
  # exists in /tmp, not one derived from $version. The
  # toolchain export is its own prompt, often answered in
  # a different run than the image/source export, and
  # $version embeds the git hash of the run that computed
  # it — so runs straddling a commit produce a toolchain
  # tar whose hash differs from the notes/image hash
  # (Lock's paste: every line 0.0.77-69aea6d except the
  # toolchain line, 0.0.77-2760f3b). Deriving the name from
  # $version can therefore name a file that does not
  # exist. Newest admindash4_rustnpmenviron_*.tar in /tmp
  # wins; if
  # none exists, fall back to this build's name (the notes
  # already say "if exported").
  toolchain_file="admindash4_rustnpmenviron_${version}.tar"
  toolchain_count=$(ls /tmp/admindash4_rustnpmenviron_*.tar 2>/dev/null | wc -l || true)
  newest_toolchain=$(ls -t /tmp/admindash4_rustnpmenviron_*.tar 2>/dev/null | head -n 1 || true)
  if [ -n "$newest_toolchain" ]; then
    toolchain_file=$(basename "$newest_toolchain")
    if [ "$toolchain_count" -gt 1 ]; then
      echo "WARNING: $toolchain_count toolchain tars in /tmp — the load notes name the newest ($toolchain_file). Delete the older ones if that is not the one you mean to copy."
      ls -lt /tmp/admindash4_rustnpmenviron_*.tar
    elif [ "$toolchain_file" != "admindash4_rustnpmenviron_${version}.tar" ]; then
      echo "NOTE: toolchain tar in /tmp is $toolchain_file (exported in an earlier run) — the load notes name that actual file."
    fi
  else
    echo "WARNING: no admindash4_rustnpmenviron_*.tar in /tmp — the load notes name $toolchain_file, which does not exist yet. Export the compile environment first if you want step 3 to work."
  fi
  echo "Saving load notes..."
  rm -f "/tmp/admindash4_loadnotes_${version}.txt"
  {
    echo "admindash4 $version — offline upgrade notes"
    echo ""
    echo "How to use this file: copy the files below to the VM first"
    echo "(scp, USB, whatever you use), then run 'cat' on this file,"
    echo "highlight a numbered block (they are at the BOTTOM of"
    echo "this file), and paste it into bash. Every"
    echo "command is ready to paste as-is; run the blocks from the"
    echo "folder you copied the files to."
    echo ""
    echo "Files in /tmp on the build machine:"
    echo "  admindash4_dockerimage_${version}.tar.bz2  (the image)"
    echo "  admindash4_sourcecode_${version}.tar.gz     (the source, NO ./data inside)"
    echo "  ${toolchain_file:-admindash4_rustnpmenviron_${version}.tar}     (optional Rust + Node/npm toolchain, if exported)"
    echo "Copy the image + source tarballs to the VM. If you exported"
    echo "the toolchain tarball too, copy that as well — it unpacks"
    echo "into your HOME directory on the VM, not /opt/admindash4."
    echo "Notes:"
    echo "(bzcat needs bzip2 installed — ./dev.sh installs it for you.)"
    echo "Step 1's first line runs BEFORE anything is overwritten:"
    echo "it tags the current image admindash4:prev-YYYYMMDD-HHMM and"
    echo "copies the whole /opt/admindash4 to"
    echo "/opt/admindash4.bak.YYYYMMDD-HHMM (skipped on first install),"
    echo "because docker load replaces admindash4:latest and the tar"
    echo "overwrites docker-compose.yml with your AD4_MAIN_HOST /"
    echo "DEFAULT_SITE_BOARD / port edits. The marker file it leaves"
    echo "tells step 2's upgrade script to reuse that backup."
    echo "Step 2, the 'or...' line: ./docker-upgrade-inplace.sh is the"
    echo "safer start for an UPGRADE — it reuses that pre-overwrite"
    echo "backup, diffs docker-compose.yml against it and warns if"
    echo "your edits were overwritten, reminds you to upgrade ALL"
    echo "sync servers simultaneously, then does docker compose down"
    echo "+ up -d, waits 5 seconds and greps the startup logs for"
    echo "errors, shouting if it finds any. Use plain"
    echo "'docker compose up -d' for a first install."
    echo "Step 3 is only if you exported the toolchain tarball; the"
    echo "./ in front of it means 'the file right here', and -C ~"
    echo "unpacks it into your HOME directory. The first time, also"
    echo "make the toolchain permanent — once only, for your shell:"
    echo "     ~/.local/admindash4-toolchain/enable-bash.sh   # once, for Bash"
    echo "     ~/.local/admindash4-toolchain/enable-fish.sh   # once, for Fish"
    echo "(Fish also gets the tools automatically from the conf.d file"
    echo "the archive installs, so new Fish shells usually need"
    echo "nothing at all; for a one-off Fish session without enabling"
    echo "anything, paste:)"
    echo "     source ~/.local/admindash4-toolchain/env.fish"
    echo "Check the toolchain worked:"
    echo "     cargo --version && rustc --version && node --version && npm --version"
    echo "The archive includes the Rust/Cargo caches, npm cache and"
    echo "Node/npm runtime. The source archive still excludes"
    echo "frontend/node_modules; run npm ci there if project"
    echo "dependencies are not already cached (try npm ci --offline"
    echo "when the cache is complete)."
    echo "Confirm the port in docker-compose.yml (8080 by default —"
    echo "change the left side, e.g. \"80:8080\", to publish on"
    echo "another port) and the admin login (ADMIN_USERNAME /"
    echo "ADMIN_PASSWORD in docker-compose.yml, default admin/admin)."
    echo ""
    echo "DATA — THE IMPORTANT ONE: the source tarball contains NO ./data."
    echo "Keep the VM's LIVE ./data (or copy the live ./data from the"
    echo "old host) next to docker-compose.yml in /opt/admindash4. The"
    echo "container mounts ./data:/data and loads whatever is there on"
    echo "startup. Never unpack an old ./data over it. (In SQLite mode"
    echo "the .db file lives in ./data too — same mount, same steps.)"
    echo ""
    echo "Keep it running after a reboot — paste into crontab -e:"
    echo "     @reboot cd /opt/admindash4 && /usr/bin/docker compose up -d"
    echo ""
    echo "REMEMBER — NO RECOMPILE NEEDED (v0.0.62): this image's"
    echo "binary is STATIC — built for musl with vendored OpenSSL,"
    echo "so it links no system libssl and no system libc at all."
    echo "It runs on any x86_64 Linux, Rocky 9 included, whichever"
    echo "host built it. The old v0.0.61 rule (recompile on the"
    echo "target, because the binary linked the build host's"
    echo "libssl.so.3 or .so.4) no longer applies — only if you"
    echo "build WITHOUT the musl target (plain 'cargo build') does a"
    echo "binary link the host's libssl again."
    # v0.0.78 (item 2): the numbered paste blocks live at
    # the BOTTOM of the notes file now (Lock's ask) — the
    # explanation above them, the highlight-and-paste
    # commands last, still blank-line separated.
    echo ""
    echo "     # 1. Load it"
    echo "     TS=\$(date +%Y%m%d-%H%M); docker image tag admindash4:latest admindash4:prev-\$TS 2>/dev/null; [ -d /opt/admindash4 ] && [ ! -e /opt/admindash4.bak.\$TS ] && cp -rpv /opt/admindash4 /opt/admindash4.bak.\$TS && printf '%s\\n%s\\n' /opt/admindash4.bak.\$TS admindash4:prev-\$TS > /opt/admindash4/.ad4-upgrade-backup; echo prev-image-and-backup-saved-or-first-install"
    echo "     bzcat admindash4_dockerimage_${version}.tar.bz2 | docker load"
    echo "     docker image tag admindash4:latest admindash4:${version}"
    echo "     bzcat admindash4_dockerimage_nginx_alpine_${version}.tar.bz2 | docker load"
    echo "     docker image tag nginx:alpine nginx:latest"
    echo "     mkdir -p /opt/admindash4 && tar xzf admindash4_sourcecode_${version}.tar.gz -C /opt/admindash4"
    echo ""
    echo "     # 2. Start it"
    echo "     cd /opt/admindash4 && docker compose up -d"
    echo "     or..."
    echo "     cd /opt/admindash4 && ./docker-upgrade-inplace.sh"
    echo ""
    echo "     # 3. Optionally install compile environment"
    echo "     tar xf ./${toolchain_file:-admindash4_rustnpmenviron_${version}.tar} -C ~"
    echo "     . ~/.local/admindash4-toolchain/env.sh"
    echo ""
  } >"/tmp/admindash4_loadnotes_${version}.txt"
  echo "Saving source code (excluding target/, node_modules/, dist/, and ./data)..."
  tar czf "/tmp/admindash4_sourcecode_${version}.tar.gz" \
    --exclude="./backend/target" \
    --exclude="./frontend/node_modules" \
    --exclude="./frontend/dist" \
    --exclude="./data" \
    --exclude="./logs" \
    .
  echo "admindash4 currently also requires image: nginx:alpine, so pulling..."
  docker pull nginx:alpine
  echo "Saving Docker image..."
  if command -v bzip2 >/dev/null 2>&1; then
    docker save nginx:alpine | bzip2 >"/tmp/admindash4_dockerimage_nginx_alpine_${version}.tar.bz2"
    ls -lh "/tmp/admindash4_dockerimage_nginx_alpine_${version}.tar.bz2"
    docker save admindash4:latest | bzip2 >"/tmp/admindash4_dockerimage_${version}.tar.bz2"
    ls -lh "/tmp/admindash4_dockerimage_${version}.tar.bz2"
  else
    echo "NOTE: bzip2 is not installed — saving uncompressed instead (install bzip2 for a smaller file)."
    docker save nginx:alpine >"/tmp/admindash4_dockerimage_nginx_alpine_${version}.tar"
    ls -lh "/tmp/admindash4_dockerimage_nginx_alpine_${version}.tar"
    docker save admindash4:latest >"/tmp/admindash4_dockerimage_${version}.tar"
    ls -lh "/tmp/admindash4_dockerimage_${version}.tar"
  fi
  echo "Here is /tmp now of *admindash4*..."
  ls -lrtha /tmp/*admindash4*
  echo "Finished. On the VM (full steps in /tmp/admindash4_loadnotes_${version}.txt):"
  echo ""
  echo "     # 1. Load it"
  echo "     TS=\$(date +%Y%m%d-%H%M); docker image tag admindash4:latest admindash4:prev-\$TS 2>/dev/null; [ -d /opt/admindash4 ] && [ ! -e /opt/admindash4.bak.\$TS ] && cp -rpv /opt/admindash4 /opt/admindash4.bak.\$TS && printf '%s\\n%s\\n' /opt/admindash4.bak.\$TS admindash4:prev-\$TS > /opt/admindash4/.ad4-upgrade-backup; echo prev-image-and-backup-saved-or-first-install"
  echo "     bzcat admindash4_dockerimage_${version}.tar.bz2 | docker load"
  echo "     docker image tag admindash4:latest admindash4:${version}"
  echo "     bzcat admindash4_dockerimage_nginx_alpine_${version}.tar.bz2 | docker load"
  echo "     docker image tag nginx:alpine nginx:latest"
  echo "     mkdir -p /opt/admindash4 && tar xzf admindash4_sourcecode_${version}.tar.gz -C /opt/admindash4"
  echo ""
  echo "     # 2. Start it"
  echo "     cd /opt/admindash4 && docker compose up -d"
  echo "     or..."
  echo "     cd /opt/admindash4 && ./docker-upgrade-inplace.sh"
  echo ""
  echo "     # 3. Optionally install compile environment"
  echo "     tar xf ./${toolchain_file:-admindash4_rustnpmenviron_${version}.tar} -C ~"
  echo "     . ~/.local/admindash4-toolchain/env.sh"
  echo ""
  echo "Keep the VM's LIVE ./data next to docker-compose.yml — the source tarball has NO ./data in it."
  echo "Confirm the port (8080) and admin creds in docker-compose.yml."
  echo "To keep it running after a reboot, add to crontab -e: @reboot cd /opt/admindash4 && /usr/bin/docker compose up -d"
  echo "The binary is static (musl + vendored OpenSSL) — no libssl linked, no recompile-on-target needed."
fi

echo "Script complete."








