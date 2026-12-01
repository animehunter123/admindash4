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
# from build-essential) against the system OpenSSL, so the host
# needs libssl-dev (in the apt line below) and pkg-config; the
# runtime image needs only libssl3 + zlib1g (see the Dockerfile).
# cmake is NOT needed. No libssh2-1-dev is needed anywhere:
# libssh2-sys vendors the library and links it statically.
read -p "INSTALL: Do you need to install Rust/Node on this Debian host? (y/N): " user_choice
if [[ "$user_choice" =~ ^[Yy]$ ]]; then
  # 1. Update and install packages cleanly.
  apt-get update && apt-get install -y curl git build-essential pkg-config libssl-dev nodejs npm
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
(cd backend && cargo build --locked --offline --release)
echo "BUILD: host artifacts ready (backend/target/release/admindash4 + frontend/dist/)."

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
  echo "Saving load notes..."
  rm -f "/tmp/admindash4_loadnotes_${version}.txt"
  {
    echo "admindash4 $version — offline upgrade notes"
    echo ""
    echo "Files in /tmp on the build machine:"
    echo "  admindash4_dockerimage_${version}.tar.bz2  (the image)"
    echo "  admindash4_sourcecode_${version}.tar.gz     (the source, NO ./data inside)"
    echo "  admindash4_rustnpmenviron_${version}.tar     (optional Rust + Node/npm toolchain, if exported)"
    echo ""
    echo "1. Copy the image + source tarballs to the VM (scp, USB, whatever you use)."
    echo "2. Load the image, tag it:  
	           bzcat admindash4_dockerimage_${version}.tar.bz2 | docker load
	           docker image tag admindash4:latest admindash4:${version}
	           bzcat admindash4_dockerimage_nginx_alpine_${version}.tar.bz2 | docker load
	           docker image tag nginx:alpine nginx:latest	     
	     "
    echo "3. Extract the source:  mkdir -p /opt/admindash4 && tar xzf admindash4_sourcecode_${version}.tar.gz -C /opt/admindash4"
    echo "4. DATA — THE IMPORTANT ONE: the source tarball contains NO ./data."
    echo "   Keep the VM's LIVE ./data (or copy the live ./data from the old host) next to"
    echo "   docker-compose.yml in /opt/admindash4. The container mounts ./data:/data"
    echo "   and loads whatever is there on startup. Never unpack an old ./data over it."
    echo "   (When the backend moves to SQLite, the .db file lives in ./data too — same"
    echo "   mount, same steps, nothing changes here.)"
    echo "5. Start it:  cd /opt/admindash4 && docker compose up -d"
    echo "   Confirm the port in docker-compose.yml (8080 by default — change the left"
    echo "   side, e.g. \"80:8080\", to publish on another port) and the admin login"
    echo "   (ADMIN_USERNAME / ADMIN_PASSWORD in docker-compose.yml, default admin/admin)."
    echo "6. Keep it running after a reboot, e.g. in crontab -e:"
    echo "     @reboot cd /opt/admindash4 && /usr/bin/docker compose up -d"
    echo "7. To restore the Rust + Node environment (if exported): from your HOME directory run:"
    echo "     tar xf /path/to/admindash4_rustnpmenviron_${version}.tar -C \$HOME"
    echo "     . \$HOME/.local/admindash4-toolchain/env.sh"
    echo "     \$HOME/.local/admindash4-toolchain/enable-bash.sh   # once, for future Bash shells"
    echo "     cargo --version && rustc --version && node --version && npm --version"
    echo "   The archive includes the Rust/Cargo caches, npm cache and Node/npm runtime."
    echo "   The source archive still excludes frontend/node_modules; run npm ci"
    echo "   there if project dependencies are not already cached (try npm ci --offline when the cache is complete)."
    echo "   Bash: run enable-bash.sh once; Fish: the archive installs a conf.d startup file."
    echo "   For a one-off Fish session: source \$HOME/.local/admindash4-toolchain/env.fish"
  } >"/tmp/admindash4_loadnotes_${version}.txt"
  echo "Saving source code (excluding target/, node_modules/, dist/, and ./data)..."
  tar czf "/tmp/admindash4_sourcecode_${version}.tar.gz" \
    --exclude="./backend/target" \
    --exclude="./frontend/node_modules" \
    --exclude="./frontend/dist" \
    --exclude="./data" \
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
  echo "Finished."
  echo "1. On the VM, load the image: 
           bzcat admindash4_dockerimage_${version}.tar.bz2 | docker load
           bzcat admindash4_dockerimage_nginx_alpine_${version}.tar.bz2 | docker load
           docker image tag admindash4:latest admindash4:${version}
           docker image tag nginx:alpine nginx:latest
	   
	   "
  echo "2. Keep the VM's LIVE ./data next to docker-compose.yml — the source tarball has NO ./data in it."
  echo "3. Confirm the port (8080) and admin creds in docker-compose.yml, then: docker compose up -d"
  echo "4. To keep it running after a reboot, add to crontab -e: @reboot cd /opt/admindash4 && /usr/bin/docker compose up -d"
  echo "5. Full steps are in /tmp/admindash4_loadnotes_${version}.txt"
fi

echo "Script complete."




