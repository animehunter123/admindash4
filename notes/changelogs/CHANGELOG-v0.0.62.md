# admindash4 v0.0.62 — the container is future-proof and backwards-proof: vendored OpenSSL + a static musl binary, one pasteable load-notes block, and the collapsed rail flyout fixed

Schema **v32 stays v32** — no migration, no new stored field.
Nothing in this round needed to persist anything new: the
vendored-OpenSSL change is a Cargo feature (no stored state),
the musl build is a target flag (no stored state), the
install blocks are shell, the load-notes change is a text
file, and the rail fix is CSS + one line of TypeScript (no
stored state — the tree open/closed state still lives in
`eu_sidebar_open`, untouched).
Cargo: **325 passed, zero warnings** (62 lib + 249 bin + 7
migrator bin + 7 migrator-compat — the same 325 as the
v0.0.61 baseline run of this tree, before any change).
Frontend: build + `tsc --noEmit` clean; node harnesses
**202 files, 173 passed, 29 failed in the parallel suite**
— after sequential re-runs from `frontend/`, **190 pass
and 12 fail standalone** (see "Verification"). The 13th
and 14th standalone failures, `v052-visibility-banner`
and `v058-items`, are flakes: each failed alone, then
passed on a further standalone run (`v052` on its 2nd
attempt, `v058` on its 4th).
Playwright: **59 passed, 23 failed, 5 did not run** —
the same 59/23/5 as v0.0.59, v0.0.60 and v0.0.61, the
same 23 failures by test (see "Verification").
New harness `frontend/tests/v062-items.test.mjs`: **12
checks, all pass** — in the working tree and again from
the extracted zip (see "Verification").

## Reading order — smallest change first

1. **§5, the collapsed rail flyout** (`frontend/src/
   styles/app.css`, three selectors scoped + one line;
   `frontend/src/app.ts`, one line in `railFlyoutFor`) —
   the smallest change with the clearest mechanism (CSS
   rules leaking into a body-portaled panel, and a lookup
   that could not find the panel once it had moved).
2. **§1, vendored OpenSSL** (`backend/Cargo.toml`, one
   line + a comment) — one dependency feature, and the
   comment carries the honest history of why v0.0.60
   rejected the same idea.
3. **§4, the load notes** (`Dockerfile_BuildContainer_
   from_cwd.sh`, one heredoc) — steps 2, 3, 5 and 6
   become one pasteable block; read the generated notes
   file, not the heredoc.
4. **§3, the auto-installs** (`dev.sh` and the build
   script, one block each) — the same check-first,
   install-when-missing pattern dev.sh already uses for
   node, Docker and bzip2.
5. **§2, the musl builds** (`dev.sh`, both build
   scripts, `Dockerfile`, `.dockerignore`,
   `docker-compose.yml`, `README.md`, `notes/RUNBOOK.md`)
   — the big item: read the build line first, then the
   check that proves the binary is static, then the
   Dockerfile header. Lock's own words are quoted at
   the top of §1 — the vendored OpenSSL and the musl
   build are one idea together, split across two
   sections only because Lock numbered them separately.

## 1. Vendored OpenSSL in Cargo.toml

Lock, in his own words:

> "Ok lets make the container more future proof and
> backwords proof.
> 1. Please change the cargo toml to use this instead of
> the original.
> #ssh2 = "0.9" <-- instead of this, lets do
> vendored-openssl to eliminate the openssl so.3 and so.4:
> ssh2 = { version = "0.9", features = ["vendored-openssl"] }"

The change is one line in `backend/Cargo.toml`:

```toml
ssh2 = { version = "0.9", features = ["vendored-openssl"] }
```

There is no other ssh2 declaration in the tree. `cargo
update --offline -p ssh2` added `openssl-src
v300.6.1+3.6.3` to `backend/Cargo.lock` and nothing else
changed in the lockfile. The feature chain, confirmed
from the registry sources: ssh2 0.9.7 `vendored-openssl`
-> libssh2-sys 0.3.4 `vendored-openssl` ->
openssl-sys 0.9.118 `vendored` -> openssl-src (the
OpenSSL sources, compiled with cc at build time).

The honest history, written in the comment above the
line so the next person to read it knows: **v0.0.60
measured vendored OpenSSL and REJECTED it.** On a glibc
build it kept the same glibc coupling
(`__isoc23_strtol@GLIBC_2.38` from the build host's
headers), so it bought nothing, and it needs the network
once to fetch the openssl-src crate. Lock is choosing it
anyway this round, and the thing that changes the
equation is §2: paired with the musl build, a static
binary has no glibc at all, so vendored OpenSSL + musl
= no system libssl AND no system libc at runtime. The
v0.0.60 objection does not apply to a musl binary.

Measured, in the sandbox:

- Glibc release build (`cargo build --release --bin
  admindash4`): **14m 49s**, binary 23 MB (was 19 MB).
  `readelf -d` NEEDED: libz.so.1, libgcc_s.so.1,
  libm.so.6, libc.so.6, ld-linux — **no libssl, no
  libcrypto, no libssh2**. The vendored OpenSSL works:
  the SSH transport no longer touches the host's
  OpenSSL at all. (libz.so.1 is still dynamically
  linked on the glibc target — libz-sys uses the system
  zlib there — but nothing builds the glibc binary any
  more except a plain `cargo build` fallback; see §2.)
- Musl release build (`cargo build --release --target
  x86_64-unknown-linux-musl --bin admindash4`): first
  build ~12.5 minutes to the main crate (interrupted
  once by a runtime restart, resumed from the cached
  deps in 4m 20s), binary 23 MB, `file` says
  "static-pie linked", `ldd` says "statically linked",
  and `readelf -d` prints **no NEEDED entries at all**
  — no libssl, no libcrypto, no libz, no libc. That
  settles the open libz question from the build notes:
  libz-sys built its bundled zlib for the musl target,
  so no `LIBZ_SYS_STATIC=1` is needed anywhere.
- The musl binary was smoke-tested as a real server
  (see "Verification"): it serves, logs in, and every
  page returns 200.

Costs, also measured and written in the Cargo.toml
comment: the vendored OpenSSL build needs perl + make
+ a C compiler (musl-gcc for the musl target) and takes
minutes on the first build; it needs the network once
to fetch the openssl-src crate, after which the offline
`--locked --offline` builds work from the cargo cache.

## 2. MUSL builds in dev.sh AND the Dockerfile_Build script

Lock, in his own words:

> "2. Please change the dev.sh AND the Dockerfile_Build
> sh to build compile against MUSL:
> rustup target add x86_64-unknown-linux-musl
> cargo build --release --target x86_64-unknown-linux-musl
> (and dev version for dev.sh i guess right?)"

Yes — dev.sh builds the **dev profile** for the musl
target (`cargo build --target x86_64-unknown-linux-musl
--bin admindash4`, then `cargo run` with the same
`--target`, or it would run the glibc binary instead),
and both build scripts build `--release` for the same
target.

What changed, file by file:

- **dev.sh:** a new block (after the Playwright check,
  before the logging section) that (a) installs musl-gcc
  when missing, (b) installs the OpenSSL headers +
  pkg-config + perl + make when missing (see §3), (c)
  adds the musl target when missing (`rustup target
  add`, skipped when already installed). The build line
  is now the musl dev build, and the v0.0.61 REMEMBER
  block is replaced by a check: `readelf -d` on the
  musl binary, warning loudly if a libssl/libcrypto
  NEEDED entry ever shows up (it does not — see §1).
- **`Dockerfile_BuildContainer_from_cwd.sh`:** the same
  musl/openssl/target block, unconditional but
  idempotent (it runs whether or not the INSTALL prompt
  was taken, because the BUILD step needs the tools even
  on a host whose Rust/Node are already installed). The
  apt line in the INSTALL prompt also gains musl-tools,
  musl-dev, perl and make. The BUILD step is now
  `cargo build --locked --offline --release --target
  x86_64-unknown-linux-musl`, with the same readelf
  check, and the "host artifacts ready" line names the
  musl path.
- **`build-container.sh`** (the quick version, not
  named in the ask but the same flow — without this,
  `docker build` breaks after the Dockerfile COPY
  moves): the same musl release build + readelf check.
- **`Dockerfile`:** COPY now takes
  `backend/target/x86_64-unknown-linux-musl/release/
  admindash4`. The `apt-get install libssl3 zlib1g`
  line is **deleted** — it is dead weight now: the image
  contains only the static binary + static files, the
  healthcheck runs the binary itself, and nothing else
  in the image needs a runtime library. The header
  explains the new rule: any x86_64 Linux, any build
  host, no "same libc as the runtime image" rule any
  more. The image build needs no network at all.
- **`.dockerignore`:** the layered re-include now
  follows the musl path
  (`backend/target/x86_64-unknown-linux-musl/release/
  admindash4`) — the old glibc path is no longer
  re-included, so a stale glibc binary can never be
  packaged by accident.
- **`docker-compose.yml`, `README.md`,
  `notes/RUNBOOK.md`:** the v0.0.61 REMEMBER (recompile
  on Rocky) is replaced everywhere by the superseded
  note. The RUNBOOK's hand-build line and its health
  checklist now use the musl paths too.

**The v0.0.61 REMEMBER reminder is SUPERSEDED, not
kept as a fallback.** The musl binary is the thing the
reminder was waiting for: it runs on Rocky 9, CachyOS,
and the Debian VM alike, whichever host built it. The
only place the old rule still applies is a plain
(non-musl) `cargo build` — that binary still links the
host's libssl — and every script says so in the comment
next to its check, so the fallback is written down
where it would be needed instead of printed on every
build.

One thing to know about the musl target: the binary
lands at `backend/target/x86_64-unknown-linux-musl/
release/admindash4`, NOT `backend/target/release/
admindash4`. Every path in the scripts, the Dockerfile,
the .dockerignore and the docs was moved to the musl
path; a grep for the old path in docs/scripts finds
nothing left (the only `target/release` left in the
tree is inside `backend/target/` itself).

## 3. Auto-install openssl-devel + pkgconf-pkg-config in BOTH scripts

Lock, in his own words:

> "- can you make sure that both dev.sh AND
> Dockerfile_Build sh are automatically installing
> "dnf install -y openssl-devel pkgconf-pkg-config",
> and apt, and pacman automatically?"

Both scripts now install the OpenSSL headers +
pkg-config (+ perl + make, which the vendored build
really does need — see below) on all three package
managers, idempotently: each block checks for the
actual tool/file first and installs only what is
missing, prints what it is doing, and fails clearly
with the command to run by hand when it cannot
install. The package names, verified per manager:

| | dnf | apt | pacman |
|---|---|---|---|
| musl C compiler | `musl-gcc` | `musl-tools musl-dev` | `musl` |
| OpenSSL headers + pkg-config | `openssl-devel pkgconf-pkg-config` | `libssl-dev pkg-config` | `openssl pkgconf` |
| build tools | `perl make` | `perl make` | `perl make` |

Two names that look wrong but are right: Debian has no
`pkgconf-pkg-config` package — pkg-config comes from
`pkg-config` — and Arch has no `-devel` split — the
OpenSSL headers ship in `openssl` itself, and
pkg-config comes from `pkgconf`.

The honest answer to the claim in the ask ("vendored
OpenSSL still needs the headers/pkg-config at build
time on some paths"): **the vendored build itself needs
neither.** openssl-sys's vendored path builds its own
sources and never probes the system — verified here:
the musl build in the sandbox has no system libssl
anywhere near it, and the binary has no libssl NEEDED
entry. What IS needed: **perl + make** (openssl-src
runs ./Configure + make), and **musl-gcc** (the
vendored OpenSSL, libssh2 and zlib are C code). The
headers + pkg-config install is belt-and-braces, exactly
as Lock asked: libz-sys still probes pkg-config for a
system zlib, and a future non-vendored build would need
the headers. The scripts say this in their comments so
the install does not get "optimised away" later by
someone who read the vendored docs.

Verified live, in the sandbox (the dev.sh block, run
on its own): musl-gcc was missing (a runtime restart
had rolled back the earlier apt install), so the block
ran `apt-get update && apt-get install -y musl-tools
musl-dev` — the update took 8m 41s because the
sandbox's cogentco mirror kept failing and apt retried
it ("Connection failed", "Some index files failed to
download. They have been ignored, or old ones used
instead"), then installed musl 1.2.4-2 fine. The
OpenSSL set printed "already present — skipping", the
musl target printed "already installed — skipping",
exit 0. The dnf and pacman paths were **not** run here
— there is no Rocky or Arch box in the sandbox — so
they are verified by code review and by the package
names, not by execution. Two things to watch on the
first dnf run: Rocky 9 / EL9 has no musl-gcc in its
repos (Fedora and EPEL 10 do), so the dnf branch fails
clearly with the COPR fallback (`sudo dnf copr enable
taocris/musl && sudo dnf install -y musl-gcc`) instead
of failing later with a confusing linker error.

## 4. Load notes: one pasteable block, `~` not `$HOME`

Lock, in his own words:

> "- Can you make steps 2,3,5,6 combined in the output
> /tmp/*txt so i can just highlight the block and paste
> it to get to work? Also make it use ~ and not home in
> this command:
> tar xf ./admindash4_rustnpmenviron_0.0.61-810a4e1.tar
> -C $HOME
> Its too verbose, since i scp, then cat *.txt and just
> want to copy lines to launch them you know?"

The notes file now has **4 steps** instead of 7. Step 2
is the merged block — load the images, extract the
source, restore the toolchain, start it — nine lines
to highlight and paste in one go:

```
bzcat admindash4_dockerimage_0.0.62.tar.bz2 | docker load
docker image tag admindash4:latest admindash4:0.0.62
bzcat admindash4_dockerimage_nginx_alpine_0.0.62.tar.bz2 | docker load
docker image tag nginx:alpine nginx:latest
mkdir -p /opt/admindash4 && tar xzf admindash4_sourcecode_0.0.62.tar.gz -C /opt/admindash4
cd ~
if [ -f ./admindash4_rustnpmenviron_0.0.62.tar ]; then tar xf ./admindash4_rustnpmenviron_0.0.62.tar -C ~; fi
if [ -f ~/.local/admindash4-toolchain/env.sh ]; then . ~/.local/admindash4-toolchain/env.sh; fi
cd /opt/admindash4 && docker compose up -d
```

The two `if` lines are the toolchain restore: they only
do anything when the toolchain tarball is actually
there, so the block is safe to paste even when the
toolchain was not exported — that is what makes the
merge possible without a "skip this step" branch in the
middle of a paste. The tar line uses `-C ~` now, not
`-C $HOME`, and the enable-bash/enable-fish lines moved
out of the block into the "first time, once only"
explanation below it (they are once-only by marker, so
they do not belong in a block you paste on every
upgrade). Step 3 is DATA (unchanged, still the
important one), step 4 is the reboot crontab. The
REMEMBER at the bottom is the musl one (no recompile
needed), and the script's own end-of-run echo summary
was rewritten to the same 4-step numbering.

Verified by **executing** the generator this round —
v0.0.60 and v0.0.61 only ever verified the heredoc by
reading it, never by running it. The notes block was
extracted from the script with a fake version and run,
and the produced notes file was read end to end (the
block above is copied from that run). The full build
script itself was not run end to end here (it prompts
for Docker, export and image save, and there is no
Docker in the sandbox) — the generator is the part
that changed, and it ran.

## 5. Collapsed rail flyout: vertical alignment + click-to-pin

Lock, in his own words:

> "- i noticed that in navbarleft mode and collapsed, if
> you make the window collapse even... and then you mouse
> over to open bookmarks the rows are not aligned
> vertically like they are supposed to look like in
> normal mode, (see attached photo.)
> also if it is collapsed and then if you click the
> bookmarks, it doesnt pin the bookmarks open can you
> check? (see photo)"

Reproduced in a real Chromium (puppeteer, new harness
`frontend/tests/v062-items.test.mjs`, **12 checks, all
pass** after the fix) before any fix, on `/board`,
logged in as admin, dark theme, at 1440px. The
reproduction harness measured the geometry, not the
screenshot: for every flyout row, the icon's x-offset
and the label's x-offset inside the row.

**Before the fix — 7 passed, 4 failed:**

- Expanded control (hover the Virtualization parent row
  -> Proxmox / Proxmox Backup Server flyout): icon
  offsets [13.2, 13.2], label offsets [34.1, 34.1] —
  uniform, left-aligned, the left photo.
- Collapsed flyout (hover the bookmark icon): icon
  offsets [53.5, 70.8, 79.9, 6, 91.6, 70.2, 80.9],
  label offsets [74.4, 91.6, 100.8, 20.9, 112.5, 91,
  101.8] — every row a different indent, the right
  photo. Every row computed `justify-content: center`.
- Click pin: after clicking the collapsed header, the
  flyout closed immediately (`open: false`) and was
  still closed 1.5 s after the mouse moved away.
- At 360px the flyout rows were already correct
  (`justify-content: normal`, all labels at 109.5) —
  the clue to the mechanism.

**Mechanism, in plain language.** Two separate bugs,
plus a third found while verifying:

1. **Centering.** When a flyout opens, `openFlyout`
   moves the flyout panel out of the sidebar and into
   `<body>` (so it can float over the page). Three
   rules in the >=861px collapsed block of
   `frontend/src/styles/app.css` are written as
   `body.nav-left.sidebar-collapsed.…`, so they follow
   the panel to `<body>` and restyle the rows inside
   it: `body.nav-left.sidebar-collapsed.tree-row {
   justify-content: center; }` (line 683),
   `body.nav-left.sidebar-collapsed.side-link, .tree-row
   > a, .tree-row > .menu-btn { justify-content: center;
   padding: .4rem 0; }` (lines 622–624), and
   `body.nav-left.sidebar-collapsed.side-bookmarks-list {
   padding-left: 0; }` (line 667). The rows were being
   centered *by the collapsed-rail rules themselves*,
   not by the flyout. The <=860px block's equivalents
   are already written as `.sidebar.…`, which is why
   360px was correct and 1440px was not.
2. **Pin.** `railFlyoutFor(details)` in
   `frontend/src/app.ts` only looked for the flyout as
   a *child* of the `<details>` element — but once the
   flyout is open, the panel lives in `<body>` and the
   list is inside it, so the lookup returned null. The
   rail-header click handler gates on that lookup, so a
   click on an open rail flyout fell through to the
   bottom of the handler, `closeAllFlyouts()`, and the
   native `<summary>` toggle then flipped the tree
   closed. Clicking closed the flyout instead of
   pinning it. (`flyoutOf()` already had the correct
   fallback — child query, else the `flyoutByHome` map
   — `railFlyoutFor` did not.)
3. **A squeezed icon**, found while verifying the fix:
   the long-title row's icon rendered 7.9px wide in the
   flyout (label offset 27.6 vs 34.1 for its siblings)
   because `.sidebar .ic { flex: none; }` (app.css line
   501, the v3.10 §6 fix) does not reach a body-portaled
   flyout either.

**The fix:**

- `app.css`: the three leaking selectors are scoped to
  `.sidebar` (each with a v0.0.62 comment explaining
  the leak). `.side-bookmarks-head` and `.nav-vis` were
  left alone — no `.side-bookmarks-head` or `.nav-vis`
  lives inside a flyout, and the `.nav-vis` hide is
  governed by a specificity balance not to disturb.
- `app.css` line 501: `.sidebar .ic { flex: none; }` ->
  `.sidebar .ic, .tree-flyout .ic { flex: none; }`.
- `app.ts` `railFlyoutFor`: the map fallback —
  `details.querySelector(":scope > .tree-flyout") ??
  flyoutByHome.get(details) ?? null` — before the
  create path. This fixes both call sites (the click
  handler and the hover-unit gate).

**After the fix — 12 passed, 0 failed** (same repro
script, rebuilt frontend, `tsc --noEmit` clean). The
collapsed flyout now matches the expanded one exactly:
icon offsets [13.2 ×7], label offsets [34.1 ×7]. Click
pins (open after click, still open 1.5 s after the
mouse moves away), Esc closes the pinned flyout, the
360px flyout opens on hover, and the expanded navbar
is unchanged.

## Verification

- Cargo: **325 passed, zero warnings** (62 lib + 249 bin
  + 7 migrator bin + 7 migrator-compat), 0 failed — run
  on the v0.0.61 baseline tree before any change, and
  again after (same counts). The musl release build from
  the extracted zip (`cargo build --locked --offline
  --release --target x86_64-unknown-linux-musl --bin
  admindash4`, 209 crates) is clean too, zero warnings,
  10m 03s, exit 0 — the binary it produced is the one
  the smoke test below ran.
- Frontend: `npm run build` clean, `tsc --noEmit` clean
  (exit 0), before and after the change. The from-scratch
  build from the extracted zip was `npm ci --offline` +
  `npm run build`, clean.
- Node harnesses: 202 files, **173 passed, 29 failed**
  in the parallel suite (`xargs -P 4`, 180 s timeout each,
  run from the working tree). Every one of the 29 was
  re-run alone, sequentially, from `frontend/`:
  **15 pass alone** (browser-v008 — the fixed-port-9997
  collision v0.0.60 named; kanban-empty-state;
  kanban-search; mybookmarks-topnav; nav-reorder-browser;
  navbar-actions-matrix-browser; responsive-viewports —
  271 checks pass alone, the suite run hit the 180 s
  timeout under load; v044-fixes-browser;
  v046-node-create-icon; v046-top-mode;
  v047-nav-folder-link-click; v048-remoteshell-state;
  v053-menu-ergonomics; v056-new-badge-manage;
  v056-trees-manage). Two more pass on further standalone
  runs: `v052-visibility-banner` (the known 50/50 flake —
  failed once alone, passed on its 2nd attempt) and
  `v058-items` (failed alone 3 times, passed on its 4th
  attempt — see the note below). The **12 that fail
  alone are the same 12 pre-existing failures v0.0.61
  listed** (favicon 404 — the tree still ships no
  favicon, a paste artifact, dev.sh repair path;
  download-assets-bike; cleaner-login-redirect;
  history-live-browser; kanban-undo-browser;
  nav-reveal-browser; restore-browser; search-pill-browser;
  us-spelling-guard on the old CHANGELOG-v0.0.54.md's UK
  spellings; v052-iframe-open; v053-tag-review-confirm;
  v049-restore-video-browser). Effective, after re-runs:
  **190 pass, 12 fail standalone** (v0.0.61 effective:
  188 pass, 12 fail — the +2 is the new v062-items
  harness, which passes). No failure is in any item
  this round touched — the rail change is covered by
  v058-items (passes alone on re-run), v061-items
  (passes) and the new v062-items harness (12/12).
- `v058-items` flake, investigated, not a v0.0.62
  regression: it failed standalone 3 times at the same
  place (item 1, the fresh login after the 9-second
  autologout seam — the submit click hung, then the
  fallback Enter press threw "Session closed"), then
  passed on its 4th standalone run, all on this tree.
  The same hang was reproduced verbatim on the
  untouched v0.0.61 tree with a focused probe (item 1
  only: same click hang, same 180 s protocol timeout,
  same page stuck at /login) — while the full v058
  test passed twice on that tree. The backend binary
  in both runs is the same v0.0.61 code (the debug
  binary predates the Cargo.toml change, strings show
  0.0.61, libssl.so.3), and the only frontend
  differences are the rail-scoped CSS and the one
  railFlyoutFor line, which never run during a login
  (no rail interaction on the login page). The probe
  also showed the page is not closed when it hangs —
  it is unresponsive for the 180 s protocol timeout
  and then answers again — and the probe skips the
  notice wait the full test does, which is what makes
  the hang deterministic in the probe and intermittent
  in the test. It smells like a race between the
  immediate re-login and the logout navigation
  (doLogout's 3 s fallback redirect), but that is a
  guess, not a finding — it deserves its own look,
  not a fix in this round.
- Playwright: **59 passed, 23 failed, 5 did not run** —
  the same 59/23/5 as the v0.0.59, v0.0.60 and v0.0.61
  runs, the same 23 failures by test (5 ButtonBoard
  folder-seeding, 11 cleaner fixture-restore, 3 hidden-app,
  1 Manage "saved" toast, 1 search scope, 2 login-modal/¥).
- New harness `frontend/tests/v062-items.test.mjs`:
  **12 checks, all pass** — collapsed flyout rows match
  the expanded flyout row-for-row (icon 13.2, label
  34.1, all seven rows), click pins and stays pinned,
  Esc closes the pinned flyout, 360px flyout opens on
  hover, expanded navbar unchanged. Real Chromium
  (puppeteer), not curl. Run from the working tree and
  again from the extracted zip. The baseline repro
  (before the fix) was 7 passed / 4 failed on the same
  script.
- Items 1+2 (shell): `readelf -d` on the musl binary
  prints no NEEDED entries; `ldd` says "statically
  linked"; `file` says "static-pie linked". The glibc
  binary has no libssl/libcrypto NEEDED entries either.
  `bash -n` clean on dev.sh, both build scripts. The
  dev.sh musl/openssl/target block, run on its own in
  the sandbox, installed musl-tools + musl-dev (apt),
  skipped the OpenSSL set and the musl target as
  already present, exit 0. The Dockerfile COPY and
  .dockerignore now name the musl path; a grep for the
  old `backend/target/release/admindash4` path in
  docs/scripts finds nothing left. `scripts/
  openssl-static-env.sh` and `scripts/
  check-binary-libs.sh` are still deleted — nothing
  reintroduced them.
- Item 4 (shell): the load-notes generator was executed
  with a fake version and the produced notes file read
  end to end — 4 steps, one pasteable block in step 2,
  tar line `-C ~`, no `$HOME` in the tar line.
- Smoke (from the extracted zip, built from scratch):
  `/` 200, `/board` 200, `/widgets` 200, `/kanban` 200,
  `/help` 200, `/copypasta` 200, `/buttonboard` 200,
  `/api/search-index` 200 — all anonymous. `/links` and
  `/admin/tree` are 303 anonymous (login required, as
  designed) and 200 logged in as admin. The home page
  carries "0.0.62". Logged-in sizes: `/` 817,641,
  `/board` 222,271, `/widgets` 232,249, `/links` 224,547,
  `/kanban` 228,596, `/help` 221,445, `/copypasta` 235,895,
  `/buttonboard` 801,710, `/admin/tree` 312,398,
  `/api/search-index` 6,188.
- Home size (fresh seed, from the extracted zip):
  **817,641 bytes logged in / 639,586 anonymous**
  (v0.0.61: 817,579 / 639,524 — the +62 / +62 is exactly
  the rail fix's minified CSS: dist/app.css grew 62
  bytes (64,823 -> 64,885) and the CSS is inlined in the
  home page in both states. Every logged-in page is +62
  except /api/search-index (+0 — a JSON endpoint, no
  CSS inlined), which is the same +62 showing up
  everywhere it should and nowhere it should not. The
  minified JS also grew 43 bytes (the railFlyoutFor
  fallback) but app.js is a separate file, not inlined,
  so it does not move the home size. The anon home was
  diffed against a v0.0.61 server run here and the CSS
  is the only difference besides the version string and
  the cache-buster). No regression.
- The v0.0.61 changelog's "one smoke-script flake,
  still unexplained" (first-boot `POST /login`
  returning 401, then 200 on retry) is **resolved, and
  it was never a server bug**: the saved smoke script
  `~/workspace/work/smoke-061.sh` sent a literal
  10-character placeholder as the password instead of
  the seed password, so the server correctly returned
  401 — reproduced 6/6 with the script as saved, while
  the same binary with the correct seed password logs
  in 22/22 fresh boots. Boot also migrates
  synchronously before the server listens
  (`AppState::open` before `TcpListener::bind` in
  `main.rs` `serve()`), so no request can arrive before
  users are loaded — there is no users-load race to
  chase. The v0.0.62 smoke script sends admin/admin.

Not run in this sandbox — still only you can check:

- `docker compose up` on the Rocky box (no Docker
  here): the image build itself was not run, so the
  Dockerfile COPY path and the .dockerignore change
  are verified by inspection only — build the image
  there and watch that it packages the musl binary
  (the build script prints the readelf check) and that
  the container starts with no libssl error. If the
  app crash-loops, the binary was built without the
  musl target: rebuild with the build script, do not
  copy a glibc binary over.
- The dnf and pacman install paths (`dnf install -y
  musl-gcc openssl-devel pkgconf-pkg-config`,
  `pacman -S musl openssl pkgconf`) — no Rocky or Arch
  box here. Watch the first dnf run for the musl-gcc
  COPR fallback on Rocky 9, and tell us if any package
  name is wrong on your boxes.
- `./dev.sh` on CachyOS as the verdict on the musl
  switch (the sandbox is Debian — the apt path ran, the
  pacman path did not).
- The collapsed rail flyout by eye in your Brave at
  your sidebar width and zoom, both themes — the
  harness measured the row geometry in Chromium, but
  the photo was your browser, so confirm it looks like
  the left photo at a narrow width too, and that the
  click-pin feels right with a real mouse.
- The two-computer SSE live-update test (still the top
  unverified item from earlier rounds).

## Baseline problems found

- **The runtime restart wiped /tmp mid-round.** The
  musl build log, the harness re-run log and the cargo
  baseline log were lost; the musl build itself was
  interrupted at the main crate and had to be resumed
  (it did resume cleanly from the cached musl deps in
  4m 20s). All three were re-run or recovered from the
  workspace copies — nothing in this round relies on a
  lost log.
- **The same restart rolled back the sandbox's apt
  install of musl-tools** (/usr/bin/musl-gcc was gone
  afterwards, while the rustup musl target and the musl
  binary under ~/workspace survived). The dev.sh block
  test re-installed it (see §3) — and that accident is
  what proved the install path works.
- **No favicon in the delivered tree, as before** (paste
  artifact — `concatenate-code.sh` skips binary files;
  `dev.sh`'s asset check + `download-assets.sh` is the
  repair path). The harness failures that follow from
  it are pre-existing; see "Verification".
- **The stray duplicate `gitignore` (no dot)** is still
  in the repo root, undecided — left alone, as before.
