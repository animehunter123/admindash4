# admindash4 — Notes

Documentation for **admindash4 v0.0.36**. (`VERSION`,
`Cargo.toml` and `package.json` all read `0.0.36`; the release
coordinator bumped them at the end of the round. The docs
describe the v0.0.36 tree.)

> **How these notes were checked.** Every count, route, setting
> name and default in this set was re-read from the shipped code
> for v0.0.27 (`backend/src/model.rs`, `backend/src/schema.rs`,
> `backend/src/main.rs`, `backend/seed/admindash4.json`,
> `backend/src/layout.rs`, `backend/src/admin.rs`). The previous
> set was written for v0.0.9 and was wrong in places that matter:
> it said schema v7 (true is **v22** in v0.0.36), called the trees "System"
> / "Admin" (true names since v0.0.14 are **Bookmarks** /
> **Administrative**), described a ButtonBoard home section that
> was removed in v0.0.14, and said logged-in search defaults to
> Administrative (both defaults are **Bookmarks** since v0.0.20).
> Anything in `notes/CHANGELOG.md` older than v0.0.10 is history,
> not current behaviour — read it for *why* things changed, not
> for *what the code does now*.

## What this project is

admindash4 is a homelab dashboard written in **Rust (Axum + Maud)
+ htmx + TypeScript**. It was copied from **eudashboard2 v3.17**
and rebranded, then extended with three things from the old
admindash3 (Dioxus) project:

- a **CopyPasta** app for notes and file sharing (`/copypasta`),
- a **RemoteShell** app for running commands on other machines
  (`/remoteshell`),
- the admindash3 button groups, imported as the
  **Administrative** tree (their old ButtonBoard home section is
  gone; the data lives on as a tree, and `/buttonboard` is now a
  page that visualises the two trees).

The old admindash3 data was imported once, by
`scripts/import_admindash3.py`, into a single new data file. See
[CHANGELOG.md](CHANGELOG.md) for the import history and
[importing/IMPORTING.md](importing/IMPORTING.md) for how to
re-run an import.

## The three deliberate rules

These are decisions, not accidents. Do not change them without thinking
about why they exist.

1. **One data file.** Everything lives in `data/admindash4.json`
   (seed: `backend/seed/admindash4.json`). There is no per-section file
   any more. Backups and history are taken from that one file, so a
   restore is copying one file back. (Uploads — CopyPasta files under
   `data/copypasta/files/`, favicons under `data/uploads/favicons/` —
   live beside it, not in it; back those directories up too.)
2. **Search history keys are never renamed.** The browser localStorage
   keys `eu_freq` and `eu_recent` stay exactly as they are, so existing
   search history survives upgrades from eudashboard2. Renaming them
   would silently wipe every user's history. The last query is
   `eu_last_query`.
3. **No live credentials — placeholders only.** The seed data contains
   only placeholder hosts (`localhost`, `linux-svr01`,
   `server.example.lan`) and no real passwords — except the three
   **test login accounts** (`admin`/`admin`, `editor`/`editor`,
   `sas`/`operator`), which are demo credentials, not production
   ones: change them before exposing the dashboard to anyone you do
   not trust. The `secrets` values imported from admindash3 are
   **test data** (things like `admin password123`) and must be
   replaced before they are used for anything real. Never commit a
   real password, key, or hostname into the seed or the docs.

## Files in this directory

| File | What it is for |
| --- | --- |
| [README.md](README.md) | This index, the three rules, and the reading order. |
| [OPERATOR-GUIDE.md](OPERATOR-GUIDE.md) | How to *use* the dashboard in the browser. |
| [DEVELOPER-ONBOARDING-RUST-NEWBIE.md](DEVELOPER-ONBOARDING-RUST-NEWBIE.md) | Where the Rust code lives and how a request flows. |
| [DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md](DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md) | Where the TypeScript code lives and how search and the app pages work. |
| [RUNBOOK.md](RUNBOOK.md) | Install, dev server, Docker, nginx, upgrades, backups, troubleshooting. |
| [CHANGELOG.md](CHANGELOG.md) | Version history (assembled per release by the coordinator). |
| [ADMIN-BOOKMARKS.md](ADMIN-BOOKMARKS.md) | The trees model: Bookmarks vs Administrative vs My Bookmarks vs Admin Bookmarks, seed counts, migration history. |
| [REMOTESHELL-MODEL.md](REMOTESHELL-MODEL.md) | The RemoteShell model: hosts vs host groups vs saved commands vs jobs, the password rule, Lock's test steps. |
| [WINDOWS-ACTIVE-DIRECTORY.md](WINDOWS-ACTIVE-DIRECTORY.md) | Windows domain auto-login (SSO) via a trusted reverse proxy. |
| [DNS-DHCP-CLEANER.md](DNS-DHCP-CLEANER.md) | The DNS/DHCP Cleaner page: the 11 steps, the safety model (step 3 dry-run + confirm), gates, config, and Lock's live-AD test steps. |
| [WEBAPP-AS-A-PAGE.md](WEBAPP-AS-A-PAGE.md) | Template for adding a new "webapp as a page" without breaking the working site. |
| [FUTURE-IDEAS.md](FUTURE-IDEAS.md) | Ideas for where the project goes next (not promises). |
| [exercises/README.md](exercises/README.md) | 150 hands-on exercises: Rust → Axum → Maud/htmx, and TypeScript from zero, organised by level in six subfolders. |
| [importing/IMPORTING.md](importing/IMPORTING.md) | How to import admindash3 / eudashboard2 data, with real example files in `importing/examples/`. |
| [MEMORY.md](MEMORY.md) | Agent memory: the facts a future session needs, without re-reading the code. |
| [TODO.md](TODO.md) | Concrete follow-ups, in priority order. |

## Reading order (for a beginner)

Start here if you are learning the project. Each step builds on the last.

1. **[OPERATOR-GUIDE.md](OPERATOR-GUIDE.md)** — use the dashboard first.
   You cannot understand the code until you know what the buttons do.
2. **[DEVELOPER-ONBOARDING-RUST-NEWBIE.md](DEVELOPER-ONBOARDING-RUST-NEWBIE.md)**
   — the backend: one JSON file, one store, how a request becomes a page.
3. **[DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md](DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md)**
   — the frontend: search, CopyPasta, RemoteShell, and how the JS gets
   into the first page load.
4. **[RUNBOOK.md](RUNBOOK.md)** — run it yourself, break it, restore it
   from a backup. That is where the design decisions stop being theory.
5. **[exercises/README.md](exercises/README.md)** — do the exercises
   in order; they rebuild the same ideas in miniature, ending with a
   small dashboard-like page of your own.

After that, [CHANGELOG.md](CHANGELOG.md) tells you what is new in this
version, and [TODO.md](TODO.md) tells you what is still unfinished.

## What was verified — and what was not

Verified for v0.0.35 in the VM: `cargo test`
in `backend/` — **263 passed, 0 failed, 0 warnings** (48 lib +
201 bin + 7 migrator bin + 7 migrator-compat integration); the
frontend build (`npm run build` + `npm run typecheck` in
`frontend/`) clean; the node harnesses
(`frontend/tests/*.test.mjs`) — **98 files, all pass**; the Playwright suite (`frontend/tests-playwright/`,
`npm run test:playwright`) — **87 passed, 0 skipped, 0 failed**
(35 admin + 5 editor + 47 public); the dev server smoke-tested
(PORT=9999, temp `DATA_DIR`, `RUST_LOG=debug`) with the cleaner
200 logged in / 303 + toast redirect when anon or master off,
`/admin/ad` 303 master off / 200 master on, test-connection
with draft creds → 200 with the `[cleaner] … creds=draft form
values (override)` log line, step-3 dry-run without fetch →
400, backup download sha256 byte-identical to the live file,
step-1 ping on the 400-record fixture → 200 (16 batches of 25,
findings exactly `[10.0.1.12]`), step-1 ping on the slow-dead
fixture (100 A, 50 dead) → 200 done findings=50, backup Excel
→ 200 (5 sheets), suggestions Excel → 200 (11 sheets, styled,
13-column Summary), `/static/favicon.png` → 200 `image/png`
678 B, `/favicon.ico` → 200 `image/x-icon` 32,038 B (BMP ICO);
the migrator binary run directly (seed v11 → v22, v21 → v22,
current → no-op + backup, malformed → error + untouched,
newer → refusal, unknown fields preserved); the offline
toolchain export simulated end to end (stage → tar → extract
into a fresh home → fresh shell gives `cargo`, `rustc`,
`node`, `npm` — see [RUNBOOK.md](RUNBOOK.md)); the exercises
sampled per the exercises README (first, middle and
last of each track, actually run). Seed counts in the top-level
README were counted from `backend/seed/admindash4.json` by
script, not by hand.

**Not verified in a real browser in this round.** The
cleaner against real AD (test-connection per server, step 1
read-only, step-3 dry-run — Lock's test list in
[DNS-DHCP-CLEANER.md](DNS-DHCP-CLEANER.md) and
[TODO.md](TODO.md), snapshot first) was not run here — there is
no Windows box in the VM; only the fake-WinRM harness ran. The
long-standing carried-over list still stands: the two-computer
SSE live-update test, upload progress and Ctrl+Enter by hand,
the favourited star gold by eye in both themes, flyout pinning
with a real mouse, RemoteShell wizard/dialogs by hand, Manage
search + floating bar by hand, the flyout delay felt by hand,
modal drag with a real pointer, physical CopyPasta keys +
real-clipboard paste, WinRM on a real Windows box, the Docker
build, nginx CNAMEs, and AD login against a real domain
controller.
