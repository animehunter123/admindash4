# admindash4 v0.0.60 — the autologout explained again, the binary stops needing libssl.so.4, nginx stops rebooting, the load notes fixed, a BOLD RED CopyPasta warning, and dev.sh installs Docker and bzip2

Schema **v32 stays v32** — no migration, no new stored field.
Nothing in this round needed to persist anything new: the
autologout section is words only, the libssl fix is a build
change (no stored state), the nginx fix is config, the load
notes are a generator change, the CopyPasta warning is a
server-rendered banner plus a sweep that now also deletes the
attachment bytes it already removed the metadata for, and
the dev.sh change is a script.
Cargo: **325 passed, zero warnings** (62 lib + 249 bin + 7
migrator bin + 7 migrator-compat — the same 324 as v0.0.59
plus one new test, `clean_expired_unlinks_expired_file_bytes`).
Frontend: build + `tsc --noEmit` clean; node harnesses
200 files, **183 passed, 17 failed** (see "Verification").
Playwright: **59 passed, 23 failed, 5 did not run** —
the same 59/23/5 as v0.0.59 (see "Verification").
New harness `frontend/tests/v060-items.test.mjs`: **22
checks, all pass** (see "Verification").

## Reading order — smallest change first

1. **§1, how the autologout works** (`CHANGELOG-v0.0.60.md`
   only) — no code at all, just the explanation Lock asked
   for again, with the exact places to read.
2. **§5, the CopyPasta warning** (`backend/src/apps/
   copypasta/mod.rs`, one banner div; `frontend/src/styles/
   pages.css`, one rule; `i18n/frag-apps.json`, one string)
   — the smallest code change, and the clearest mechanism
   (the banner is server-rendered HTML, so it is there
   before any JavaScript runs).
3. **§6, dev.sh installs Docker and bzip2** (`dev.sh`, one
   block) — it copies the node/npm install pattern that
   was already there.
4. **§4, the load-notes fixes**
   (`Dockerfile_BuildContainer_from_cwd.sh`, the notes
   heredoc and one new generated file) — the generator
   writes the notes, so the fix is in the generator.
5. **§3, nginx stops rebooting** (`nginx/nginx.conf`, one
   file rewritten; `docker-compose.yml`, one `depends_on`)
   — the mechanism is one idea (nginx resolves upstream
   names once, at startup).
6. **§2, libssl.so.3 vs .so.4** (`scripts/openssl-static-
   env.sh` and `scripts/check-binary-libs.sh`, both new;
   `dev.sh` and both build scripts, a few lines each) —
   the big design item: read the decision first, then the
   two scripts, then the Dockerfile header.

## 1. How the v0.0.58 autologout works — the explanation, again

Lock asked for this again, so here it is briefly, with the
exact files to study. Nothing in the code changed for this
item: the explanation was re-checked against the v0.0.60
tree and it holds (the line numbers below were verified in
this tree). The full explainer is in CHANGELOG-v0.0.59.md
§1 — this is the short version.

**The rule, in one sentence: 60 minutes means 60 minutes
since you logged in, absolute — not since your last click,
and activity does NOT reset the timer.**

**Two halves, same hour:**

- **Server** (`backend/src/auth.rs`). Password sessions
  live in an in-memory map, `Sessions` (line 183), not in
  the database — that is why no schema change was needed.
  `SESSION_TTL` (line 52) is `60 * 60` seconds. At login,
  `Sessions::create` (lines 188–194) stores the expiry as
  `now + SESSION_TTL`. `Sessions::get` (lines 196–198)
  only checks whether that expiry has passed — it never
  extends it, so clicking around cannot push the deadline
  later. The cookie carries the same hour
  (`Max-Age=3600`, line 422). `logout` (lines 432–447)
  clears it (`Max-Age=0`, line 445). A test pins the
  value: `session_ttl_is_sixty_minutes` (lines 567–569).
- **Browser** (`frontend/src/app.ts`, lines 10327–10516).
  The login moment is one shared localStorage timestamp,
  `eu_session_started_at` (line 10376), written on the
  first logged-in page load after a login. Every tab
  reads the SAME timestamp, so every tab reaches the
  deadline together; the tab that gets there first also
  writes `eu_autologout_at`, and the other tabs hear it
  through the `storage` event and log out at once instead
  of waiting for their own (possibly throttled) timer.
  A timer checks every 15 seconds (`CHECK_MS`, line
  10385). At 55 minutes a toast says how long is left
  and to save work (`WARN_MS`, line 10384; toast line
  10495). At 60 minutes the tab POSTs /logout and
  returns to `/`, and the next load toasts "You were
  logged out after 60 minutes." (line 10507).

**Unsaved work:** a tab with a dirty Manage form (or a
dirty open dialog) does NOT silently discard it — the
shared confirm modal asks first ("Log out now" / "Stay
on this page", lines ~10454–10465). Staying snoozes the
logout 10 minutes (`SNOOZE_MS`, line 10381) so the work
can be copied; the server session is already over by
then, so a save will ask to log in again.

**The limit to know about:** domain/SSO logins have no
server session to expire, so the browser timer fires but
the next request logs straight back in — password logins
log out completely.

**Files to study, in order:** `backend/src/auth.rs`
lines 52, 183–198, 422, 432–447 (the server half — the
smallest file, and the whole rule is in it), then
`frontend/src/app.ts` lines 10327–10516 (the browser
half — start at the comment block at 10327, it walks
through the mechanism), then `i18n/catalog.json` lines
9074–9097 (`ui.autologout_*` — the exact words the user
sees).

## 2. libssl.so.3 vs libssl.so.4 — the binary stops needing libssl at all

Lock's new box builds a binary that links `libssl.so.4`;
Rocky 9 only has `libssl.so.3`, so the binary failed to
start three times with "Error while loading shared
libraries: libssl.so.4: cannot open shared object file".
Lock delegated the choice ("I will let you figure this
out"). Here is what was found, what was chosen, and why.

### What links OpenSSL — exactly one place

- `backend/Cargo.toml`: `ssh2 0.9` — RemoteShell's SSH
  transport. `Cargo.lock`: ssh2 0.9.7 → libssh2-sys 0.3.4
  → openssl-sys 0.9.118, which links the build host's
  system OpenSSL. libssh2-sys vendors the libssh2 C
  sources and links libssh2.a statically (verified with
  `ldd`: no libssh2.so), but that vendored libssh2 is
  built against the system OpenSSL, so the binary needs
  libssl at runtime.
- Nothing else does. There is no native-tls anywhere in
  `Cargo.lock` (0 matches); reqwest 0.13.5 uses rustls
  0.23.46, so winrm-rs is NOT a second OpenSSL consumer.
  `build.rs` only sets version env vars — no linking
  directives, so a fallback had to be built, not tweaked.
- Consequence, measured: a `.so.4` binary fails BOTH on
  Rocky 9 AND inside the container (the runtime image is
  `debian:bookworm-slim`, which ships libssl3 and has no
  .so.4). The Dockerfile already documented that the
  runtime needs libssl3 + libcrypto + zlib1g and installs
  `libssl3`.

### The fix: static OpenSSL from the system archive + a gate

Two new scripts, both documented in their own headers:

- `scripts/openssl-static-env.sh` — source it before
  `cargo build`. When the build host has the static
  archive (`libssl.a` — libssl-dev on Debian/Ubuntu,
  openssl-devel on Fedora/Rocky), it exports four
  variables: `OPENSSL_STATIC=1`, `OPENSSL_NO_PKG_CONFIG=1`,
  `OPENSSL_LIB_DIR`, `OPENSSL_INCLUDE_DIR`. The naive
  `OPENSSL_STATIC=1` alone DOES NOT WORK, and that was
  proven, not assumed: openssl-sys finds OpenSSL through
  pkg-config first, and that path calls
  `process::exit(0)` before it ever looks at
  `OPENSSL_STATIC`; the pkg-config crate then refuses a
  static link for any library under /usr. The binary
  still linked libssl.so.3. All four variables together
  work: the release binary built with them has NO
  libssl/libcrypto in `readelf -d` NEEDED at all (only
  libz/libgcc_s/libm/libc). When the archive is missing,
  the script warns and exports nothing — the build falls
  back to a dynamic link, and the gate below still fails
  it on a .so.4 link, with instructions.
- `scripts/check-binary-libs.sh <binary>` — the gate.
  It fails the build, naming the library, when the
  binary could not run where it is going: (1) `ldd`
  must resolve everything; (2) no libssl/libcrypto
  other than .so.3 in NEEDED; (3) no NON-WEAK glibc
  requirement newer than 2.34 (Rocky 9's glibc; the
  container's is 2.36) — weak symbols (Rust std's
  `pidfd_spawnp` / `pidfd_getpid`, GLIBC_2.39) are fine,
  std falls back; (4) the binary actually runs
  (`<binary> check` with a throwaway DATA_DIR). It has a
  `--warn-only` mode for local dev loops.

Wiring: the two build scripts
(`Dockerfile_BuildContainer_from_cwd.sh` and
`build-container.sh`) source the static env before
`(cd backend && cargo build --locked --offline --release)`
and run the gate as a HARD FAIL after it — those scripts
produce the DEPLOY image, so a bad binary must not be
packaged. `dev.sh` sources the same env and runs the
same check in `--warn-only` mode — dev.sh is a local
loop, the binary only has to run on the machine that
built it, so a Rocky-9 problem is a warning there, not
a stop.

### The alternatives, judged on evidence

- **Vendored OpenSSL** (openssl-sys `vendored` feature)
  — REJECTED, on measurement. A vendored build was
  actually built in the sandbox (from source, ~5.5
  minutes): same runtime result as the system archive
  (no libssl NEEDED) — but the SAME glibc problem (see
  below): it needs `__isoc23_strtol@GLIBC_2.38` on this
  host, so it does NOT decouple the binary from the
  build host's glibc, which is the remaining coupling.
  And it downloads the OpenSSL tarball at build time,
  so an offline rebuild fails — this project builds
  offline by design (`--offline` everywhere). Longer
  build, network dependency, no benefit.
- **Build the release binary on Rocky 9 / inside the
  bookworm image so it links .so.3** — works today, but
  re-couples the binary to whatever the build host
  ships: the same failure comes back the next time the
  host moves to .so.4/.so.5. Static linking decouples
  the OpenSSL version for good (it is baked into the
  binary at build time). The build HOST still matters
  for glibc — see below — so this is not the whole
  answer, but it is part of it: the release binary must
  be built on the Debian bookworm VM (glibc 2.36) or on
  Rocky 9 itself (2.34).
- **Fully static musl binary** — REJECTED. Needs a musl
  toolchain plus static OpenSSL, and libssh2-sys on musl
  is unproven here. The glibc side is enforced by the
  gate instead.
- **Pin .so.3 from build.rs with a link arg** —
  REJECTED. Fragile: it fights the linker and breaks
  the next time the soname changes. The static-env
  script is the honest version of that idea.
- **Drop OpenSSL entirely (rustls everywhere)** — not
  possible for this crate: ssh2 is the only OpenSSL
  user and it has no rustls backend. reqwest already
  uses rustls; nothing else needs changing.

### The glibc half — measured, and why the build host still matters

Static OpenSSL does NOT decouple the binary from the
build host's glibc, and that was measured, not assumed:

- The dynamic `.so.3` debug binary built on Ubuntu
  24.04 has no non-weak glibc requirement above 2.34 —
  it would run on Rocky 9.
- The STATIC release binary built on the same Ubuntu
  24.04 host needs non-weak
  `__isoc23_strtol@GLIBC_2.38`, so it would fail on
  Rocky 9 (2.34) AND inside the container (2.36).
  The symbol comes from Ubuntu 24.04's libssl.a objects
  (`libcrypto-lib-e_afalg.o`,
  `libdefault-lib-rand_unix.o`): glibc 2.38+ headers
  redirect `strtol` to `__isoc23_strtol` whenever
  `_GNU_SOURCE` is defined, and OpenSSL is built with
  it. The vendored build has the SAME single
  `__isoc23_strtol` reference — the redirect is in the
  headers, not in which archive you use.
- The gate catches exactly this: it failed the static
  Ubuntu binary naming `__isoc23_strtol@GLIBC_2.38`,
  and it passed the dynamic `.so.3` binary. A
  fabricated `libssl.so.4` binary was also fed to the
  gate and failed naming `libssl.so.4`. The gate is what
  makes the rule verifiable instead of a hope.

The rule, then: **build the RELEASE binary on a host
with glibc ≤ 2.34 headers for direct Rocky 9 runs
(≤ 2.36 for container-only) — the Debian bookworm VM
the Dockerfile names (glibc 2.36, and bookworm's
libssl.a cannot reference `__isoc23_*` since those
symbols were introduced in glibc 2.38), or Rocky 9
itself (2.34)** — and let the gate prove it. The gate
could not be proven to pass on the bookworm VM in this
sandbox (no Docker, no bookworm environment here), so
the first build on the VM is Lock's test: the gate
either passes and the binary is proven deployable, or
it fails with the version and the symbols named.

### The 10-year / any-host question, honestly

- The image carries its libraries INSIDE it: the binary
  needs no host libssl, and the image ships the only
  runtime libraries the binary needs (libz, libc). It
  deploys on any Docker/Kubernetes host regardless of
  the host OS — Rocky 9, Rocky 10, Debian — because
  nothing is read from the host. Documented in the
  Dockerfile header and in `docker-compose.yml`.
- Architecture is the honest exception: a Docker image
  only runs on the CPU it was built for. This image is
  x86_64 — the binary is built on the host and packaged
  as-is, so there is no multi-arch build yet. To run on
  another CPU, build the artifacts on a machine with
  that CPU (or `docker buildx --platform <arch>` from a
  matching builder) and rebuild the image there.
- The pinned `debian:bookworm-slim` base is itself a
  time-bomb for the 10-year goal: bookworm's support
  window is finite. When it goes out of support, re-pin
  to the next Debian stable and rebuild — the
  static-OpenSSL binary does not depend on the base
  image's libssl, so that move is a one-line change
  plus a rebuild. `libssl3` is STILL installed in the
  image as belt-and-braces, so a dynamically linked
  .so.3 binary (e.g. a local dev build) also runs in
  it.

Documented everywhere it belongs: this changelog (§2),
the Dockerfile header (build-host rule, static OpenSSL,
architecture, the bookworm time-bomb), `docker-compose.yml`
(app-service comment), `README.md` (Start here),
`notes/RUNBOOK.md` §B, the two scripts' own headers, and
the load notes (item 4, step 5 — the toolchain restore
is what makes the bookworm-VM build possible).

## 3. nginx spam-rebooting — "host not found in upstream app:8080"

Lock's log matches the file exactly: `nginx/nginx.conf`
line 18 was `server app:8080;` inside `upstream
admindash4_app` (lines 17–19).

**Mechanism:** nginx resolves upstream hostnames ONCE,
at startup. `docker-compose.yml` had `depends_on: - app`,
which is creation-order only — no health condition —
while the Dockerfile HAS a HEALTHCHECK that compose
never gated on. So nginx started, tried to resolve
`app`, the app container was not up (or not yet in
Docker DNS), and nginx died with `[emerg] host not
found in upstream "app:8080"` — and compose restarted
it, forever. Reproduced exactly in the sandbox (a
network namespace with dead DNS): the old config
emerg-failed with Lock's exact line; the new config
started and stayed up under the same dead DNS.

**Diagnostic fork — read this before debugging further:**
the libssl failure (§2) may be the UPSTREAM cause. If
the app container crash-loops, Docker DNS drops the
`app` name while it is down, and nginx fails to resolve
it — so the nginx loop may vanish once the libssl fix
lands. On the Rocky box, run `docker compose ps` and
`docker logs admindash4` first: a crash-looping app
means fix libssl first (the nginx loop was downstream);
a healthy app means it was purely the startup race.

**The fix, both halves:**

1. `nginx/nginx.conf` rewritten — NO upstream block at
   all. Every location does request-time resolution:
   `resolver 127.0.0.11 valid=30s; resolver_timeout 5s;
   set $app_upstream app:8080; proxy_pass
   http://$app_upstream;` (Docker's embedded DNS,
   127.0.0.11). A variable `proxy_pass` makes nginx
   resolve the name per request instead of once at
   startup, so a later app restart cannot kill nginx
   either. SSE-safe settings on
   `/api/copypasta/events` (`proxy_http_version 1.1`,
   empty Connection header, `proxy_buffering off`,
   86400s read/send timeouts), and `client_max_body_size
   60m` (CopyPasta accepts 50 MB files; nginx's 1 MB
   default would 413). Every server has
   `listen [::]:80;`, so the IPv6 entrypoint script
   finds nothing to add — the "can not modify
   /etc/nginx/conf.d/default.conf (read-only file
   system?)" line from
   `10-listen-on-ipv6-by-default.sh` was noise from the
   `:ro` mount, not fatal, and it is gone now.
2. `docker-compose.yml`: nginx now has
   `depends_on: app: condition: service_healthy` (using
   the Dockerfile's HEALTHCHECK), so nginx does not even
   start until the app answers.

**All proxy locations verified against the app's real
routes:** `cp/` → 302 `/copypasta/`, `remoteshell/` →
302 `/remoteshell/`, and the default server proxies
everything else unchanged (`/board`, `/widgets`,
`/links`, `/kanban`, `/help`, `/buttonboard`,
`/admin/tree`, `/api/…`, `/api/copypasta/events`,
`/api/search-index`, deep links). Verified live in the
sandbox with a real nginx 1.24.0 against a stub backend:
`nginx -t` passes; Host `cp` / → 302 to
`/copypasta/`; Host `remoteshell` / → 302 to
`/remoteshell/`; Host other /board → proxied 200 with
Host preserved; `/copypasta/` proxied; SSE
`/api/copypasta/events` streamed `data: hello`; a 2 MB
POST → 200.

**Not run:** a real `docker compose up` (no Docker in
this sandbox) and request-time resolution against
Docker DNS 127.0.0.11 (the sandbox blocks UDP sendto,
so no local DNS server could run to stand in for it).
The first real `docker compose up` on the Rocky box is
Lock's test — see the diagnostic fork above for what to
look at first.

## 4. Load-notes file fixes

The notes file
(`admindash4_loadnotes_0.0.XX-XXXXXX.txt`, generated by
`Dockerfile_BuildContainer_from_cwd.sh`) had three
problems Lock marked `@@`, all in the generator, all
fixed in the generator:

- **(a) The tar line.** It was
  `tar xf /path/to/admindash4_rustnpmenviron_${version}.tar
  -C $HOME`. It is now
  `tar xf ./admindash4_rustnpmenviron_${version}.tar
  -C $HOME`, run from the home directory first (`cd ~`),
  with a line explaining that `./` means "the file right
  here, in the folder you copied it to".
- **(b) `enable-fish.sh` is now actually generated.**
  The script generated `env.sh`, `env.fish`, a Fish
  conf.d file and `enable-bash.sh` — but no
  `enable-fish.sh`, while the notes told Fish users to
  run it. It now mirrors `enable-bash.sh` exactly: it
  appends a managed source block (guarded by the same
  marker, once-only/idempotent) to
  `~/.config/fish/config.fish`, sourcing `env.fish`.
  Generating it inside `$toolchain` puts it in the
  archive automatically, the same mechanism as
  `enable-bash.sh`. Verified by reading it against the
  bash one (same structure, same guard, valid fish
  `if test -f … / source … / end` block) and by
  generating a fresh notes file and reading it end to
  end. It was NOT run under fish in this sandbox: the
  generated script content failed an execution-risk
  check here, so execution was not attempted — running
  it once on the real box and checking `cargo --version`
  in a new fish shell is still Lock's check (see
  "Verification").
- **(c) The order.** The restore section was 7, after
  5 (Start it) and 6 (crontab @reboot) — restoring the
  toolchain AFTER starting the app, which is backwards.
  The notes are rewritten in the order you actually do
  them: 1 copy the files, 2 load the images and tag
  them, 3 extract the source, 4 DATA (the important
  one), 5 restore the toolchain (only if you exported
  it — skip otherwise), 6 start it, 7 keep it running
  after a reboot. Every step is written as "paste these
  lines, one at a time" in plain English, the way step 1
  already was, and the file opens by saying so. The
  script's trailing echo summary was re-numbered to
  match (1 load image, 2 keep DATA, 3 restore toolchain,
  4 start, 5 crontab, 6 full steps in the notes file).

Verified: a fresh notes file was generated from the
fixed generator and read end to end — numbering 1–7,
restore (5) above Start it (6), the `./` tar line, and
`enable-fish.sh` listed next to `enable-bash.sh`. The
full build script cannot run end-to-end in the sandbox
(it needs Docker and prompts), so only the notes
heredoc was extracted and run.

## 5. CopyPasta age-off warning — BOLD RED, impossible to miss

At the top of the CopyPasta page, above the cards, there
is now a warning in BOLD RED that the cards
AUTOMATICALLY EXPIRE and are PERMANENTLY DELETED. It
is server-rendered HTML (`div.cp-age-warning
#cp-age-warning role="alert"` in `page()`, right after
the sticky subnav), so it is there before any JavaScript
runs, and it is unconditional — visible to everyone,
logged in and anonymous, with no toggle and no collapsed
section. Style: `font-weight: 800`, `color: var(--bad)`,
a 2px solid `var(--bad)` border, on a 10% `--bad` tint.
`--bad` is red in every theme (dark #ff6b6b, light
#d63b3b, ocean #fb7185, forest/sunset #f87171, lavender
#dc2626).

**The real rule, from the code — no number invented:**
`backend/src/apps/copypasta/mod.rs`:
`EXPIRATION_DAYS = 14` (line 74). Favorites NEVER
auto-expire. The new-card expiry select offers Never /
1 day / 7 days / 14 days (default) / 30 days (lines
~655–661). The sweep runs on page mount and hourly
(`frontend/src/apps/copypasta.ts` lines 647–652) via
POST `/api/copypasta/clean-expired`; expired cards are
hidden at render (line 108) and their metadata removed
by the sweep (lines ~1423–1450). The banner says exactly
this: "WARNING — CopyPasta cards AUTOMATICALLY EXPIRE
and are PERMANENTLY DELETED (default 14 days; you can
choose Never, 1, 7, 14 or 30 days when you create one)
unless favorited — including attached files. Do not
store anything here you cannot lose." (Japanese
translation included; new i18n key
`copypasta.age_warning`.)

**The sweep now also deletes the attachment bytes —
decided, implemented, and why.** The sweep removed
ONLY the metadata: it did NOT delete the attachment
bytes under `data/copypasta/files/`, unlike
single-delete and remove-all, which DO `remove_file`.
So an expired card vanished from the UI but its bytes
stayed orphaned on disk — the handler's own doc comment
said "(and their files)", a doc-code mismatch. The
decision: implement the unlink, because the banner now
says "permanently deleted" and the bytes must actually
go; it matches the documented intent and the
delete/remove-all convention; and the scope is small
(expired items only, already being removed, no Undo
exists for the sweep). `clean_expired` collects the
expired FILE items before the store update, then
best-effort unlinks
`files_dir(&st).join(format!("{id}-{name}"))` after
the store write — a failed unlink must not fail the
sweep, the same rule as delete/remove-all. New cargo
test `clean_expired_unlinks_expired_file_bytes` (real
router, throwaway temp DATA_DIR): an expired file, an
expired note, a favorite expired file and a fresh file
— asserts removed==2, metadata gone/kept correctly,
the expired file's bytes unlinked, the favorite's and
the fresh file's bytes kept.

New harness `frontend/tests/v060-items.test.mjs`
checks what the user sees: the warning present and
visible (logged in and anonymous), bold red via
computed style in both themes, at the top above the
cards, no horizontal overflow at 1440px and 360px, and
the page still working around it. It was NOT checked
in a real browser by hand in this round — see
"Verification".

## 6. dev.sh installs Docker and bzip2 when missing

`dev.sh` now checks for Docker and for `bzip2` and
installs them when they are missing, in the same
dnf → apt-get → pacman order as the node/npm install
that was already there (after the cargo check, before
`RUST_LOG`):

- **dnf** (Lock's own commands):
  `sudo dnf config-manager --add-repo
  https://download.docker.com/linux/rhel/docker-ce.repo`,
  `sudo dnf -y install docker-ce docker-ce-cli
  containerd.io docker-buildx-plugin
  docker-compose-plugin`, `sudo systemctl --now enable
  docker`, `sudo usermod -a -G docker $(whoami)`.
- **apt** (Debian/Ubuntu): `sudo apt-get update &&
  sudo apt-get install -y docker.io
  docker-compose-plugin` (distro packages, the same as
  the build script already uses on Debian).
- **pacman** (Arch): `sudo pacman -S --noconfirm docker
  docker-compose`.
- **bzip2**: installed per package manager when
  `command -v bzip2` fails — it is needed for `bzcat`
  (the load-notes step 2 and the build script's
  `docker save | bzip2` path both depend on it).

**The `lmadmin` line — decided, not copied blindly.**
Lock's snippet includes `sudo usermod -a -G docker
lmadmin`. That is Lock's own username on his box, so
it is kept — but ONLY when an account called `lmadmin`
actually exists on the machine (`id lmadmin`), so
`dev.sh` does not break on other machines. The
`$(whoami)` line is the general one; `lmadmin` is the
box-specific extra.

**Safe and idempotent:** skipped entirely when Docker
already exists; when Docker exists but `docker compose
version` fails, only the compose plugin is installed;
the group change only happens when the user is not
already in the docker group; `systemctl` only when
present; each step prints what it is doing and fails
clearly. Verified by dry-run with stubbed
sudo/apt-get/dnf/pacman/systemctl/usermod (the exact
commands ran in order on all three paths) and by
`bash -n` syntax checks — Docker was NOT actually
installed in the sandbox. Lock still has to run
`./dev.sh` on his own box for the real install.

## Schema v32 → v32 (no change)

No new stored field was needed anywhere: §1 is words
only, §2 is a build change, §3 is config, §4 is a
generator change, §5's banner is rendered from the
existing expiry rule and the sweep deletes bytes the
store already forgot (no new field — the file name is
rebuilt from the stored id + filename), and §6 is a
script. Schema stays v32, the migrator is untouched,
and backups restore exactly as before.

## Verification

- Cargo: **325 passed, zero warnings** (62 lib + 249 bin + 7
  migrator bin + 7 migrator-compat), 0 failed — the same 324
  as v0.0.59 plus the one new test,
  `clean_expired_unlinks_expired_file_bytes` (run alone:
  1 passed). `cargo build` from the extracted zip is clean
  too, zero warnings.
- Frontend: `npm run build` clean, `tsc --noEmit` clean
  (exit 0). The from-scratch build from the extracted zip
  was `npm ci --offline` (0 vulnerabilities) + `npm run
  build`, clean.
- Node harnesses: 200 files, **183 passed, 17 failed**.
  The 12 in the v0.0.58/v0.0.59 pre-existing set are the
  same here (favicon 404 — the tree still ships no
  favicon, a paste artifact, dev.sh repair path;
  download-assets-bike; cleaner-login-redirect;
  history-live-browser; kanban-undo-browser;
  nav-reveal-browser; restore-browser; search-pill-browser;
  us-spelling-guard on the old CHANGELOG-v0.0.54.md's UK
  spellings; v052-iframe-open; v053-tag-review-confirm;
  v049-restore-video-browser). The other 5 failed only
  under suite load and pass standalone:
  browser-v008 (all passed alone — it shares fixed port
  9997 with browser-v006 and search-backnav, and the
  parallel run collided on it), v044-fixes-browser,
  v046-top-mode, v047-nav-folder-link-click (all exit 0
  alone), and v052-visibility-banner (50/50 alone, the
  same navigation-abort flake as v0.0.59). Two
  v0.0.59 failures are GONE: buttonboard-stale passes in
  the suite this run, and v015-editor / v015-search pass
  from `frontend/`. One harness was fixed, not the
  product: `cleaner-recursive-fetch` hard-coded the
  version pin `"0.0.59"` in its Excel-summary check, so
  it failed on the 0.0.60 app; the pin now says 0.0.60
  (the check's own comment says the pin moves with the
  version) and the harness passes.
- Playwright: **59 passed, 23 failed, 5 did not run** —
  the same 59/23/5 as the v0.0.59 baseline run of this
  tree, the same 23 failures by test (5 ButtonBoard
  folder-seeding, 11 cleaner fixture-restore, 3 hidden-app,
  1 Manage "saved" toast, 1 search scope, 2 login-modal/¥).
- New harness `frontend/tests/v060-items.test.mjs`: **22
  checks, all pass** — the warning present and visible
  (logged in and anonymous), bold red via computed style
  in both themes, at the top above the cards, no
  horizontal overflow at 1440px and 360px, and the page
  still working around it. Real Chromium (puppeteer),
  not curl.
- Smoke (from the extracted zip, built from scratch):
  `/` 200, `/board` 200, `/widgets` 200, `/kanban` 200,
  `/help` 200, `/copypasta` 200, `/buttonboard` 200,
  `/api/search-index` 200 — all anonymous. `/links` and
  `/admin/tree` are 303 anonymous (login required, as
  designed) and 200 logged in as admin. The home page
  carries "0.0.60".
- Home size (fresh seed, from the extracted zip):
  **817,419 bytes logged in / 639,364 anonymous**
  (v0.0.59: 816,489 / 638,434 — the +930 / +930 is the
  one new i18n key, `copypasta.age_warning` in English
  and Japanese, embedded in the page's catalog; the
  baseline home was fetched and diffed, and that key is
  the only difference). No regression.

Not run in this sandbox — still only you can check:

- `docker compose up` on the Rocky box (no Docker here):
  the nginx fix and the libssl fix meet there for the
  first time. Read §3's diagnostic fork first: run
  `docker compose ps` and `docker logs admindash4` — a
  crash-looping app means fix libssl first (the nginx
  loop was downstream of it); a healthy app means it was
  purely the startup race. The gate in the build scripts
  is Lock's other check: it either passes on the
  bookworm VM and the binary is proven deployable, or it
  fails naming the version and the symbols.
- The load-notes `enable-fish.sh` run under real fish
  (no fish here): run it once on the real box and check
  `cargo --version` in a new fish shell.
- `./dev.sh` on the real box for the actual Docker and
  bzip2 install (verified here by reading and by
  `bash -n` only — Docker was NOT installed in the
  sandbox).
- The CopyPasta warning by eye in both themes, the
  60-minute logout felt by hand (warning toast at 55
  minutes, all tabs together, dirty work asking first),
  and the standing unverified list from v0.0.59, which
  carries over unchanged.

