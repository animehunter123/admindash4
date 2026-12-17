# admindash4 v0.0.61 — the libssl static build reverted to the v0.0.59 way, dev.sh installs Playwright, Playwright outputs gitignored, and the collapsed navbar keeps the same icons at every width

Schema **v32 stays v32** — no migration, no new stored field.
Nothing in this round needed to persist anything new: the
libssl revert is a build change (no stored state), the
Playwright check is a script, the gitignore change is a
file list, and the navbar fix is one CSS block (no stored
state — the tree open/closed state still lives in
`eu_sidebar_open`, untouched).
Cargo: **325 passed, zero warnings** (62 lib + 249 bin + 7
migrator bin + 7 migrator-compat — the same 325 as the
v0.0.60 baseline run of this tree, before any change).
Frontend: build + `tsc --noEmit` clean; node harnesses
**201 files, 175 passed, 26 failed in the parallel suite**
— after sequential re-runs from `frontend/`, **188 pass
and 12 fail standalone** (see "Verification"). The 13th
standalone failure, `v052-visibility-banner`, is the known
50/50 flake: it failed once alone, then passed 50/50 on
two more runs.
Playwright: **59 passed, 23 failed, 5 did not run** —
the same 59/23/5 as v0.0.59 and v0.0.60, the same 23
failures by test (see "Verification").
New harness `frontend/tests/v061-items.test.mjs`: **32
checks, all pass** — in the working tree and again from
the extracted zip (see "Verification").

## Reading order — smallest change first

1. **§3, Playwright outputs gitignored** (`.gitignore`,
   two lines + a comment) — the smallest change, and the
   one whose verification is a single `git check-ignore`.
2. **§4, the collapsed navbar** (`frontend/src/styles/
   app.css`, one block in the `max-width: 860px` media
   query) — the smallest code change with the clearest
   mechanism (a missing hide rule, not a JS bug).
3. **§2, dev.sh installs Playwright** (`dev.sh`, one
   block) — it copies the node/npm/Docker install pattern
   that was already there.
4. **§1, the libssl revert** (two scripts deleted;
   `dev.sh`, both build scripts, `Dockerfile`,
   `docker-compose.yml`, `README.md`,
   `notes/RUNBOOK.md`, `TODO.md`) — the big item: read
   the revert list first, then the reminder, then the
   Dockerfile header. Lock's own words are quoted at the
   top of §1 — this is a revert, not a refinement.

## 1. REVERTED: the v0.0.60 static-OpenSSL build — back to the v0.0.59 way

Lock, in his own words:

> "Oh noooooooo it no longer compiles on cachyos. Lets fix
> the bash scripts to do it the way it was before... omg.
> ⚡ Done in 5ms — openssl-static-env: WARNING — no OpenSSL
> static archive (libssl.a) found; building with a DYNAMIC
> libssl link instead. openssl-static-env: install libssl-dev
> (Debian/Ubuntu) or openssl-devel (Fedora/Rocky) and rebuild
> for a binary that runs on any host. openssl-static-env:
> scripts/check-binary-libs.sh will still fail the build if
> the link is libssl.so.4 or newer. To recap, dev.sh showed a
> warning and still recompiled i guess. But Dockerfile_Build
> sh just refused the above error (i dont wanna have to mess
> any more with openssl static libraries for the .a file and
> stuf). Im scared of what you did as it really overcomplicated
> the install process can you go back to the way it was
> before and then when i run it on rocky, i can just RECOMPILE
> IT ON ROCKY, make a compile message or startup message or
> docker-compose notes or whatever so i can make sure i
> remember this in the future?"

So this is a revert, not a refinement. The v0.0.60
static-OpenSSL path is gone, exactly:

- **Deleted:** `scripts/openssl-static-env.sh` and
  `scripts/check-binary-libs.sh`. Nothing in the tree
  sources, calls, or documents them any more, except
  the history in `CHANGELOG-v0.0.60.md` itself and one
  annotated line in `TODO.md` (the v0.0.60 done-record,
  now marked "REVERTED in v0.0.61" — history, not a
  claim about the current build).
- **dev.sh:** the static block (source the env script,
  build, gate `--warn-only`) is replaced by a plain
  `cargo build --bin admindash4` — the v0.0.59 build
  behaviour — plus the reminder below.
- **`Dockerfile_BuildContainer_from_cwd.sh` and
  `build-container.sh`:** the source-the-env-script line
  and the hard-fail gate call are removed; the plain
  `cargo build --locked --offline --release` is back,
  plus the reminder below. The v0.0.60 load-notes fixes
  (step order, `./` tar line, `enable-fish.sh` actually
  generated) are **kept** — they were a different item
  and Lock did not ask for them to go.
- **`Dockerfile`:** the v0.0.60 static header block is
  gone and the v0.0.59 header and v0.0.2 comment are
  back verbatim (libssl3 stays in the image — a
  dynamically linked `.so.3` binary needs it at runtime,
  as before). The new reminder comment is added (below).
- **`docker-compose.yml`:** the v0.0.60 "SELF-CONTAINED"
  comment block is gone, replaced by the reminder. The
  v0.0.60 `depends_on: service_healthy` (nginx starts
  only after the app is healthy) is **kept**.
- **`README.md` and `notes/RUNBOOK.md`:** the paragraphs
  claiming the binary links OpenSSL statically and that
  a gate proves it are replaced by the reminder.
- **`nginx/nginx.conf`, the CopyPasta warning, the
  Docker/bzip2 dev.sh block:** untouched — different
  v0.0.60 items, still wanted.

The build behaviour is the v0.0.59 one: the binary links
the **build host's** system OpenSSL dynamically. Verified
in this sandbox: `cargo build` is clean (no
openssl-static-env warning, no gate failure — there is no
gate any more), and `ldd backend/target/debug/admindash4`
shows `libssl.so.3` and `libcrypto.so.3`, with `NEEDED
libssl.so.3` — a dynamic link, exactly as in v0.0.59.

**Instead of the static fix: the Rocky reminder, in four
places Lock will actually see it.**

1. **A compile-time message, printed by every build.**
   After the build, `dev.sh`, `build-container.sh` and
   `Dockerfile_BuildContainer_from_cwd.sh` all print the
   libssl version the binary just linked, read from
   `ldd` — e.g. `BUILD: REMEMBER — this binary links
   libssl.so.3 (this host's OpenSSL).` — followed by the
   plain sentence: a host with a different libssl will
   NOT run it (Rocky 9 only has libssl.so.3, CachyOS/Arch
   only libssl.so.4), so before deploying elsewhere,
   RECOMPILE ON THE TARGET (run the build script on Rocky
   9 itself, or in the container image). It is a warning
   only: nothing refuses the build on libssl.so.4 any
   more — a refusal is exactly what Lock asked to remove.
   (If `ldd` finds no libssl at all, the scripts print a
   WARNING with the manual `ldd` command instead of
   failing.)
2. **`docker-compose.yml`**, above the `app:` service:
   the same reminder in a comment.
3. **The `Dockerfile` header**, next to the build
   instructions.
4. **The load notes** the build script writes
   (`/tmp/admindash4_loadnotes_<version>.txt`): a
   "REMEMBER — RECOMPILE ON THE TARGET" block at the end
   of the steps, plus one line in the summary the script
   prints when it finishes.

What Lock must do on Rocky 9 is now the workflow he
asked for: copy the source over, run the build script
**on Rocky**, read the printed libssl line (it will say
libssl.so.3 there), and deploy the image that script
builds. No `.a` file, no static archive to install, no
gate to satisfy.

## 2. dev.sh ensures Playwright is installed and in a good state

`dev.sh` now has a Playwright block, right after the
bzip2 block, in the same pattern as the node/npm and
Docker blocks: check first, install only when missing,
print what it is doing, fail clearly when an install step
fails.

- **The version is pinned by the app, not hardcoded.**
  It is read from `frontend/package.json`
  (`devDependencies["@playwright/test"]`, currently
  `^1.55.1` → `1.55.1`), so the global install can never
  be a mismatched major. The global package installed is
  `playwright@<that version>` — the CLI package matching
  the `@playwright/test` the harnesses use.
- **Healthy means two halves.** A Playwright CLI is
  present (a global `playwright`, or the local one in
  `frontend/node_modules/.bin/playwright`) with the
  pinned major version, AND a Chromium binary exists in
  one of the caches the app itself uses
  (`~/.cache/ms-playwright/chromium-*/…`,
  `chromium_headless_shell-*/…`, or the puppeteer Chrome
  cache — the same candidates
  `frontend/playwright.config.ts` picks from). Both
  halves must be there; one half missing triggers the
  install path.
- **Idempotent skip.** When both halves are already
  there, dev.sh prints one line and does nothing, e.g.
  `dev.sh: Playwright 1.55.1 + Chromium already installed
  (…/chromium_headless_shell-1255/…/chrome-headless-shell)
  — skipping.` Verified in this sandbox by running the
  block on its own: it skipped, exit 0, installed
  nothing. (The sandbox has no global `playwright` at
  all — the local 1.55.1 plus the cached headless shell
  is what the check found.)
- **Install path, only when needed:** `npm install -g
  "playwright@<pinned>"`, then `playwright install
  chromium` (the browser download needs the network
  once). Each step re-verifies afterwards, and a failure
  stops dev.sh with the exact manual command to run
  instead (`npm install -g playwright@1.55.1`, with a
  sudo hint if the global npm dir needs root, then
  `npx playwright install chromium`).

What was **not** verified here: a real global install.
The sandbox cannot download a browser from the
Playwright CDN (the config file says so, and nothing in
this round changed that), and the task forbade doing a
real global install in the sandbox when one was not
already there. Lock must run `./dev.sh` once on his own
box: if Playwright/Chromium are missing there, he will
see the install lines; if they are already there, he
will see the one skip line. Either way the dashboard
itself does not need Playwright to run — this block only
gates the test suites.

## 3. .gitignore the Playwright output folders

The audit: a Playwright run creates exactly three
things under `frontend/` —

- `frontend/test-results/` (the default `outputDir`:
  per-test dirs with failure screenshots and traces;
  present in the v0.0.60 tree from its own runs),
- `frontend/playwright-report/` (the HTML report,
  written only with the CI reporter — `reporter` is
  `"list"` locally and `[["list"], ["html", …]]` under
  `CI`, so this folder appears on CI runs),
- `frontend/tests-playwright/.auth/` (the admin/editor
  storage states `global.setup.ts` writes per run —
  already ignored).

Both new folders are now in **`.gitignore`** (the file
git actually reads). The repo also has a second file
called **`gitignore`** (no dot) with the same content —
a stray duplicate from before this round, named in the
task's warning. It was left alone, not updated and not
deleted: git never reads it, and deleting Lock's file
unasked would be a surprise. If he wants one file, the
fix is `rm gitignore` — the `.gitignore` already has
everything.

Verified with a scratch git repo (the work tree itself
is not a git repo, so `git status` cannot run in it):
`git check-ignore -v` matches
`frontend/test-results/…` and
`frontend/playwright-report/…` (and the existing
`.auth/` rule), and does **not** match the things the
project needs — `frontend/tests-playwright/specs/…`
(the tests) and `global.setup.ts` stay tracked. The
`.auth/*.json` files are also **not shipped in the zip**
any more (see "Verification"): they hold a real
`eu_session` cookie value from the build machine's
scratch server, and `global.setup.ts` regenerates them
on every run — the v0.0.60 zip happened to include them.

## 4. Collapsed left navbar: the same small icon set at every width

Lock's photo: Message Board page, left navbar collapsed,
dark theme. The left (wider) screenshot is GOOD — a
small set of icons in the rail. The right (narrower)
screenshot is BAD — many more icons (bookmark, storage,
docs, wiki, server time, JS demo, admin shield, my
bookmarks, button board, copypasta, remoteshell, message
board, widgets, kanban, links, manage…).

**Mechanism, in plain language.** The rail is governed
by a viewport breakpoint, 860/861px, in
`frontend/src/styles/app.css`. At **≥ 861px** the
collapsed-rail rules hide every tree's contents —
`body.nav-left.sidebar-collapsed .sidebar
.side-bookmarks-list { display: none; }` — so the rail
shows one icon per tree (the header). At **≤ 860px**
the mobile-rail block takes over, and that block never
had the hide rule: every **open** tree spilled all of
its nodes down the rail as icons. That is the right
photo — the extra icons are the contents of the open
trees, rendered one icon per node. The breakpoint is the
whole story: nothing un-collapses, no JS re-shows
anything, the sidebar just switches rule sets at 860px
and the narrow set was missing one rule.

Why the narrow set was missing it: a v0.0.28 comment in
that block said the lists were *deliberately* kept
visible on the mobile rail, because a tree header had no
flyout there — hiding the list would have removed tree
access entirely on a rail that can never expand. That
was true in v0.0.28. It stopped being true in v0.0.58,
which gave the rail header its own flyout **at every
width** (`frontend/src/app.ts`: `railActive()` is true
for a collapsed desktop sidebar *or* any viewport
≤ 860px; clicking or hovering a tree header opens the
tree's OWN list as a panel beside the rail —
`railFlyoutFor` / `openFlyout` — with its rows, child
flyouts, clusters and edit flows working unchanged).
The CSS comment was stale; the JS had already done the
work. The app.ts click handler even says "its list is
display:none in the rail" — which was only true above
861px.

**Fix — CSS only, one block** (`frontend/src/styles/
app.css`, the `@media (max-width: 860px)` block):

- `.sidebar .side-bookmarks-list, .sidebar
  .my-bookmarks-add, .sidebar .side-bookmarks >
  .user-bookmarks { display: none; }` — the same hide
  rule the desktop collapsed rail has. The `<details>`
  itself stays open, so widening the window or
  un-collapsing restores the exact tree state for free,
  and the flyout moves the list out of the sidebar (to
  `document.body`) when it opens, so the hide rule —
  which needs a `.sidebar` ancestor — stops matching
  exactly when the list should be visible.
- `.sidebar .side-head .side-bb-toggle { display: none;
  }` — the desktop collapsed rail hides the Button
  Board toggle too; the mobile rail did not, which was
  one more icon of difference between the two widths.
- The stale v0.0.28 comment is replaced by a comment
  that says why the lists are hidden now and what
  provides tree access instead (the v0.0.58 flyout).

No JS changed: `railActive()`, the header click
(preventDefault + toggle flyout + persist the
`eu_sidebar_open` toggle), the hover unit, Esc and
click-elsewhere already treated the ≤ 860px rail as a
rail. The expanded navbar is untouched — the rules
added are inside the `max-width: 860px` block, which
only styles the rail.

**Verified in a real Chromium** (puppeteer, new harness
`frontend/tests/v061-items.test.mjs`, **32 checks, all
pass** — run from the working tree; the same harness is
in the zip and re-run from it in "Verification"):

- On `/board`, logged in as admin, dark theme,
  collapsed, at **1440 / 1100 / 1000 / 861 / 860 / 700 /
  500 / 360px**: the visible rail-icon SET is identical
  at every width (26 icons, same labels, same order) —
  the two widths in Lock's photo and smaller, down to
  360px. Zero in-flow tree rows visible in the rail at
  any width, zero tree chevrons.
- At 700px: clicking the Bookmarks header opens the
  tree submenu as a flyout (panel to the right of the
  rail, containing the tree's rows); Esc closes it;
  hovering the Administrative header opens its flyout;
  clicking elsewhere closes the open flyout.
- Expanded navbar unchanged at 1440px: un-collapsing
  restores the in-flow list under its header, and a
  header click toggles the `<details>` natively with no
  flyout.

One harness bug found while writing it, not an app bug:
the first run failed one check ("click elsewhere closes
the submenu") because the harness clicked `h1` — and
`/board` has no `<h1>` (v0.0.58 clicked one on
`/buttonboard`). A selector that matches nothing clicks
nowhere, so the flyout stayed open. The harness now
clicks the top-right corner of `<main>` instead, and
the check passes. A diagnostic run confirmed the
header click opens the flyout (panel at x=75, 234px
wide) and that `document.querySelector("h1")` is null
on `/board`.

## Verification

- Cargo: **325 passed, zero warnings** (62 lib + 249 bin
  + 7 migrator bin + 7 migrator-compat), 0 failed — run
  on the v0.0.60 baseline tree before any change, and
  again after (same counts). `cargo build` from the
  extracted zip is clean too, zero warnings.
- Frontend: `npm run build` clean, `tsc --noEmit` clean
  (exit 0), before and after the change. The from-scratch
  build from the extracted zip was `npm ci --offline` +
  `npm run build`, clean.
- Node harnesses: 201 files, **175 passed, 26 failed**
  in the parallel suite (`xargs -P 4`, 180 s timeout each,
  run from the extracted zip). Every one of the 26 was
  re-run alone, sequentially, from `frontend/`:
  **13 pass alone** (browser-v008 — the fixed-port-9997
  collision v0.0.60 named; navbar-actions-matrix-browser;
  responsive-viewports — 271 checks pass alone, the suite
  run hit the 180 s timeout under load; v015-editor and
  v015-search — they only pass from `frontend/`, as
  v0.0.60 noted; v044-fixes-browser; v046-top-mode;
  v047-nav-folder-link-click; v053-menu-ergonomics;
  v056-new-badge-manage; v056-trees-manage; v057-items;
  v058-items — its suite failure was a puppeteer session
  closing mid-run under load, before the rail checks).
  The **12 that fail alone are the same 12 pre-existing
  failures v0.0.60 listed** (favicon 404 — the tree still
  ships no favicon, a paste artifact, dev.sh repair path;
  download-assets-bike; cleaner-login-redirect;
  history-live-browser; kanban-undo-browser;
  nav-reveal-browser; restore-browser; search-pill-browser;
  us-spelling-guard on the old CHANGELOG-v0.0.54.md's UK
  spellings; v052-iframe-open; v053-tag-review-confirm;
  v049-restore-video-browser). One more, `v052-visibility-
  banner`, failed once alone and then passed 50/50 on two
  further runs — the same navigation-abort flake v0.0.59
  and v0.0.60 named. Effective, after re-runs: **188 pass,
  12 fail standalone** (v0.0.60 effective: 188 pass, 12
  fail). No failure is in any item this round touched —
  the rail change is covered by v058-items (passes alone)
  and the new v061-items harness (32/32).
- Playwright: **59 passed, 23 failed, 5 did not run** —
  the same 59/23/5 as the v0.0.59 and v0.0.60 baseline
  runs, the same 23 failures by test (5 ButtonBoard
  folder-seeding, 11 cleaner fixture-restore, 3 hidden-app,
  1 Manage "saved" toast, 1 search scope, 2 login-modal/¥).
- New harness `frontend/tests/v061-items.test.mjs`:
  **32 checks, all pass** — the rail-icon set identical
  at 1440/1100/1000/861/860/700/500/360, no in-flow tree
  rows, no chevrons, click/hover flyouts at 700px, Esc
  and click-elsewhere close, expanded navbar unchanged.
  Real Chromium (puppeteer), not curl. Run from the
  working tree and again from the extracted zip.
- Item 1 (shell): the two static scripts are deleted;
  `grep` finds no `openssl-static-env` / `check-binary-libs`
  call or env var anywhere except the history in
  `CHANGELOG-v0.0.60.md`, the annotated `TODO.md` line,
  and comments that say the scripts are deleted.
  `cargo build` prints no static-archive warning;
  `ldd` shows a dynamic `libssl.so.3` (+ `libcrypto.so.3`,
  `NEEDED libssl.so.3`); the reminder block, run on its
  own, prints `dev.sh: REMEMBER — this binary links
  libssl.so.3 (this host's OpenSSL).` and the two
  RECOMPILE lines, exit 0. `bash -n` clean on all three
  scripts. The Dockerfile_Build script no longer refuses:
  there is no gate call left in it to refuse with.
- Item 2 (shell): the dev.sh Playwright block, run on
  its own in the sandbox, prints `dev.sh: Playwright
  1.55.1 + Chromium already installed
  (…/chromium_headless_shell-1255/…/chrome-headless-shell)
  — skipping.`, exit 0, installs nothing. The pinned
  version resolves to 1.55.1 from `frontend/package.json`.
  A real global install was **not** done here (forbidden
  by the task when one is not already present, and the
  Playwright CDN is unreachable from this sandbox) —
  Lock must run `./dev.sh` once on his own box; see §2.
- Item 3 (shell): `git check-ignore -v` in a scratch
  repo matches `frontend/test-results/`,
  `frontend/playwright-report/` and the existing
  `.auth/` rule, and does not match the specs or
  `global.setup.ts`.
- Smoke (from the extracted zip, built from scratch):
  `/` 200, `/board` 200, `/widgets` 200, `/kanban` 200,
  `/help` 200, `/copypasta` 200, `/buttonboard` 200,
  `/api/search-index` 200 — all anonymous. `/links` and
  `/admin/tree` are 303 anonymous (login required, as
  designed) and 200 logged in as admin. The home page
  carries "0.0.61". Logged-in sizes: `/` 817,579 bytes,
  `/board` 222,209, `/widgets` 232,187, `/links` 224,485,
  `/kanban` 228,534, `/help` 221,383, `/copypasta` 235,833,
  `/buttonboard` 801,648, `/admin/tree` 312,336,
  `/api/search-index` 6,188.
- Home size (fresh seed, from the extracted zip):
  **817,579 bytes logged in / 639,524 anonymous**
  (v0.0.60: 817,419 / 639,364 — the +160 / +160 is
  exactly the fix's two new minified CSS rules, 111 + 49
  bytes, inlined in the home page in both states; the
  anon home was diffed against a v0.0.60 server run here
  and the CSS is the only difference besides the version
  string and the cache-buster). No regression.
- One smoke-script flake, still unexplained: the curl
  `POST /login` (admin/admin, fresh seed) returned 401
  on the first attempt in 7 of 9 smoke-script runs, then
  200 on retry / on every direct attempt (30+ direct
  curl logins, all 200; every browser login in the
  harnesses and in Playwright worked). The server, the
  binary, the data file (admin/admin present) and the
  exact curl command were all verified correct in the
  failing runs, and a second attempt 1 s later in the
  same run succeeded. Auth, the store and the seed path
  are untouched by this round, so it is not a v0.0.61
  regression — but it is real, it is in the sandbox, and
  it deserves its own look, because a first-boot login
  failing and then working smells like a users-load race
  in the seed-migration path.

Not run in this sandbox — still only you can check:

- `docker compose up` on the Rocky box (no Docker
  here): the reminder is the thing to watch for — the
  build script must print the libssl line naming
  libssl.so.3 on Rocky, and the image built there is the
  one to deploy. If the app crash-loops with a libssl
  error, the binary was built on the wrong host: rebuild
  it on Rocky, do not copy the image over.
- `./dev.sh` on the real box for the actual Docker,
  bzip2 and Playwright installs (the sandbox already had
  Docker absent / Playwright present, so the Docker path
  and the Playwright install path were not exercised
  end to end here).
- The collapsed rail by eye in your Brave at your
  sidebar width and zoom, both themes — the harness
  measured the icon sets in Chromium at 1440 down to
  360px, but the photo was your browser, so confirm it
  looks like the left photo at a narrow width too.
- The two-computer SSE live-update test (still the top
  unverified item from earlier rounds).

## Baseline problems found

- **The repo has two ignore files.** `.gitignore` (the
  one git reads) and `gitignore` (no dot, same content,
  read by nothing). Pre-existing in the v0.0.59 and
  v0.0.60 trees, not introduced here. Left alone — see §3.
- **The v0.0.60 zip shipped live test session tokens.**
  `frontend/tests-playwright/.auth/admin.json` and
  `editor.json` contain a real `eu_session` cookie value
  from the build machine's scratch server, and the
  v0.0.60 zip included them. The v0.0.61 zip excludes
  them; `global.setup.ts` regenerates them per run.
  (Localhost-only, against a scratch server that no
  longer exists — not a live credential — but it should
  never have been shipped.)
- **The v0.0.60 tree's `frontend/test-results/`** held
  stale per-test dirs from its own Playwright runs —
  the folders §3 now ignores. Not shipped in the zip.
- **No favicon in the delivered tree, as before** (paste
  artifact — `concatenate-code.sh` skips binary files;
  `dev.sh`'s asset check + `download-assets.sh` is the
  repair path). The harness failures that follow from
  it are pre-existing; see "Verification".
