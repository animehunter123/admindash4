# Runbook — admindash4 v0.0.30

Install, run, upgrade, back up, and fix admindash4.

## Install

Prerequisites: Rust toolchain (cargo), Node.js 20+ + npm, and
Docker if you want the container route. There is no installer
script; the two supported ways to run it are below.

```sh
scripts/download-assets.sh   # fetch frontend assets first
```

## Local development — `./dev.sh`

```sh
./dev.sh
```

This starts the dev server on **http://localhost:9999** with:

- `DEV=1`
- `DATA_DIR=$ROOT/data`
- `STATIC_DIR=$ROOT/frontend/dist`
- `PORT` (default 9999 in dev; the app itself defaults to 8080)
- `RUST_LOG=debug` (v0.0.30 — backend logging is on by default;
  since v0.0.31 a plain `debug` means "admindash4 at debug,
  noisy third-party crates at WARN" — see "Logging" below — so
  set `RUST_LOG=info` to quieten it further, or
  `RUST_LOG=admindash4=debug,winrm_rs=debug` for SOAP-level
  detail)

It runs the server explicitly as `cargo run --bin admindash4`
and does **not** wipe the build cache on every start any more
(the old unconditional `cargo clean` made every start slow).
Use `./dev.sh --clean` (or `AD4_CLEAN=1 ./dev.sh`) when you
really want a clean build — toolchain upgrade, corrupt
`target/`.

**Assets are verified on every start — and downloaded only when
the check fails (v0.0.36).** Before the server starts, `dev.sh`
runs `scripts/check-icons.sh`, which verifies every manifest
icon has a valid `frontend/static/icons/<name>.svg` file and
that `favicon.ico` / `favicon.png` are valid files. If (and only
if) that check fails — e.g. after a git checkout removed the
untracked downloaded icons — it runs
`scripts/download-assets.sh` once, re-checks, and stops if the
check still fails. When everything is present the check is
local and fast: no network, no re-download. The Docker builds
(`Dockerfile_BuildContainer_from_cwd.sh`,
`build-container.sh`) do the same check-then-repair. Note the
scripts are **not +x** in the tree, so the call sites invoke
them via `bash`. If you see `FAILED <icon>` from
`download-assets.sh`: a 4xx means Lucide renamed/removed the
icon upstream (v0.0.36: `bike` → `person-cycling`, PR #5340 —
the mapping lives in `upstream_name()`); the script retries
transient failures (429/5xx, 3 attempts) and keeps the old
sprite when a rebuild would lose symbols. See
[CHANGELOG.md](CHANGELOG.md) §3 for the full "is it OK to
ignore?" answer.

It does **not** use nginx — local dev talks directly to the app.
Stop it with `./stop-dev.sh` (or Ctrl+C in the terminal, depending on
how it was started — check what `dev.sh` printed).

> Design decision: dev skips nginx on purpose, so a broken nginx
> config can never block local development. nginx is a deployment
> concern only — see below.

## Docker

### Build

The `Dockerfile` is **packaging-only**: it copies the host-built binary
and `frontend/dist/` into a `debian:bookworm-slim` image, plus one
documented minimal exception: `apt-get install libssl3
zlib1g` — runtime libraries only (the vendored libssh2 in the `ssh2`
crate links `libssl.so.3` / `libcrypto.so.3` / `libz.so.1`
dynamically). No compilers, no `-dev` packages, no network beyond that
one apt line. That means you build first, then package:

```sh
Dockerfile_BuildContainer_from_cwd.sh   # builds + packages (also exports to /tmp)
```

There is also a shorter wrapper, `build-container.sh`. The build
script asks yes/no questions (Docker install, host Rust/Node install,
offline verify, optional container stop, optional `./data` backup to
`/tmp`, optional Rust+Node environment export, Docker + source export to `/tmp` as
an image `tar.bz2` + source `tar.gz` + load notes) — answer them
carefully, and say yes to the `./data` backup before any rebuild that
touches the container.

### Offline toolchain export (`rustnpmenviron`)

The build script can export
`admindash4_rustnpmenviron_<version>.tar` (renamed from
`rustenviron` in v0.0.27). It contains `~/.cargo`, `~/.rustup`,
`~/.npm`, and `~/.local/admindash4-toolchain` (the Node binary,
the npm CLI package and the npm dependencies it needs, the
`bin/npm` / `bin/npx` wrappers, `env.sh`, `env.fish`,
`enable-bash.sh`), plus the Fish conf.d startup file.

Restore on the destination VM, from your home directory:

```sh
tar xf /path/to/admindash4_rustnpmenviron_<version>.tar -C $HOME
$HOME/.local/admindash4-toolchain/enable-bash.sh   # once, for future Bash shells
cargo --version && rustc --version && node --version && npm --version
```

For Fish the archive installs `~/.config/fish/conf.d/admindash4-toolchain.fish`,
which loads automatically in a new shell; for a one-off Fish
session, source
`$HOME/.local/admindash4-toolchain/env.fish`. The archive
includes the npm runtime and your `.npm` cache, **not** the
project's `frontend/node_modules` — run `npm ci` (or
`npm ci --offline` when the cache is complete) to restore
project dependencies. The destination must use a compatible
Linux CPU architecture and glibc baseline.

What was verified (v0.0.27, VM simulation — the full script
needs Docker, so it was not run end to end here):

- The export logic was simulated: stage → tar → extract into a
  fresh home → fresh shell. Result: `cargo 1.100.0`,
  `rustc 1.100.0`, `node v24.22.1`, `npm 10.9.4` — all four
  ready after `enable-bash.sh` + a new shell. The staged copies
  are now smoke-tested before tarring, so a broken staging fails
  on the build machine instead of shipping a dead archive.
- Two real bugs were fixed in v0.0.27: the old script copied the
  npm binary's whole parent directory, which breaks when npm is
  not under a literal `node_modules/npm` layout (wrong wrapper
  path, and it drags in unrelated tools), and `cp -a` aborted
  the script under `set -e` when it could not preserve
  ownership. The script now copies the npm package directory
  itself, copies only Debian-style sibling packages named in
  npm's own `package.json` dependencies, and uses
  `--no-preserve=ownership`. It also refuses to export when
  `cargo`/`rustc` are missing, and warns when cargo is not under
  `~/.cargo/bin` (an apt-installed cargo would not be in the
  archive).

Not tested: the full script (Docker build + image save), the
Fish auto-load (no fish in the VM), the Debian
`/usr/share/nodejs` sibling path (no Debian host here), and
`npm ci --offline` from the exported cache.

### Run — `docker-compose.yml`

The compose file runs two services:

- **app** — the dashboard, with `./data:/data` mounted in. **No data
  lives in the image**: the image contains the binary and the frontend
  only, and `./data` is created automatically on first run if missing.
  `RUST_LOG=debug` is set in the app environment (v0.0.30 — backend
  logging on by default; override with `RUST_LOG=info`).
- **nginx** — `nginx:alpine` with `nginx/nginx.conf` (see below).

Restart containers with `./restart-docker-containers.sh`.

### nginx and the CNAMEs

`nginx/nginx.conf` routes by hostname (`server_name`):

| Hostname | Behaviour |
| --- | --- |
| `cp` | `302 /` → `/copypasta/` |
| `remoteshell` | `302 /` → `/remoteshell/` |
| default host | proxies `/` as-is to `app:8080` |

So `http://cp/` lands on CopyPasta and `http://remoteshell/` lands on
RemoteShell, while the plain host shows the home page. This needs DNS
(or `/etc/hosts` entries) pointing `cp` and `remoteshell` at the
server, and it was **not** tested here — there is no Docker/nginx in
the VM. Test it on the lab; see [TODO.md](TODO.md).

## Upgrades

The data file migrates in place on first start. Current schema is
**v22** (21 steps, `AD4_STEPS` in `backend/src/schema.rs`); the
seed ships at v11. The steps, in order:

| Step | Version | What it does |
| --- | --- | --- |
| v1→v2 | v0.0.3 | Rename `user_bookmarks` → `admin_bookmarks` |
| v2→v3 | v0.0.3 | Move Admindash3 / cp/ nodes out of the tree into Admin Bookmarks |
| v3→v4 | v0.0.3 | Replace seed user `alice` with `bob` (domain users) |
| v4→v5 | v0.0.4 | Rewrite the alert-only `alert001` widget |
| v5→v6 | v0.0.5 | Replace per-app `enabled` + `*_hidden` flags with `apps[].visibility` |
| v6→v7 | v0.0.6 | Rewrite the old search-placeholder default to "Search…" |
| v7→v8 | v0.0.13 | Refresh widget examples; nav default → left; ButtonBoard home default off |
| v8→v9 | v0.0.14 | Convert ButtonBoard into the Administrative tree; Links home default off |
| v9→v10 | v0.0.16 | Rename seed operator `bob` → `sas`, password `operator` |
| v10→v11 | v0.0.20 | Re-add the ButtonBoard app row as a tree visualiser |
| v11→v12 | v0.0.23 | Normalise the apps registry (one row per id); ButtonBoard `navbar_anon` off once |
| v12→v13 | v0.0.27 | Create the trees registry (`tree.trees`); "New!" flag fields are serde defaults |
| v13→v14 | v0.0.27 | Append the dns-dhcp-cleaner apps row for existing installs (since v0.0.30 the row is all-off — hidden until an admin checks a box) |
| v14→v15 | v0.0.28 | Add the empty `widget_history` section |
| v15→v16 | v0.0.28 | Add the default `backup_meta` section |
| v16→v17 | v0.0.28 | Add the `dns_dhcp` section (DNS/DHCP Cleaner config + run history, placeholders only) and turn the AD page's `cleaner_enabled` switch on (since v0.0.30 the default scan range is `192.168.0.0/24`) |
| v17→v18 | v0.0.29 | Set the AD/DNS master flag (`ad.ad_tools_enabled`) from the cleaner's enabled state for existing installs; a file that already carries the flag is never rewritten |
| v18→v19 | v0.0.30 | Kanban cards rename `desc` → `contents` and gain `color: ""`; columns gain `color: ""` |
| v19→v20 | v0.0.32 | Store the fetched cleaner records in `dns_dhcp.baseline` (A / PTR / reservation / lease vecs + found zones + missing zones); counts are preserved, never rewritten |
| v20→v21 | v0.0.33 | Rewrite a stored `site.favicon_url` of exactly `/static/icons/home.svg` (the old default) to `/static/favicon.ico`; any other value (custom upload, deliberately picked icon) is never touched |
| v21→v22 | v0.0.34 | Rewrite a stored `site.favicon_url` of exactly `/static/favicon.ico` (the v0.0.33 default) or empty to `/static/favicon.png`; any other value (custom upload, deliberately picked icon) is never touched |

A file newer than the program understands is refused, not
migrated ("schema_version … is newer than this program
understands"). Every migration writes a history snapshot first,
so a backup from before the upgrade can still be restored
(restoring an old file re-runs the migration on next load).

Upgrade path:

1. Back up your `./data` directory first.
2. Unzip the new version over the old one (keep your `./data`).
   The seed is only used when `data/admindash4.json` does not exist
   yet, so your live file is untouched; new settings load via
   serde defaults.
3. If you are coming from eudashboard2 v3.17 instead, run
   `scripts/import_admindash3.py` to produce the new single file
   `data/admindash4.json` from the admindash3 sources (see
   [CHANGELOG.md](CHANGELOG.md) for the import history), or
   `scripts/import_eudashboard.py` to re-import the eudashboard2
   side only. Both scripts are documented with real example files
   in [importing/](importing/).
4. Start admindash4 and check `/`, `/copypasta`, `/remoteshell`, and
   `/admin/tree` (anonymous should redirect to `/login`). Check the
   data file's `schema_version` is 19 after the first start.
5. Search history (`eu_freq` / `eu_recent`) carries over automatically
   because the keys were not renamed — confirm a previous search is
   still in the history list.

### Migrating a data file by hand (`admindash4-migrate`)

The server migrates on boot, so you normally never need this. Run
it when you want to migrate a file WITHOUT starting the server —
checking a backup from an older version before restoring it, or
migrating a copy on another machine:

```bash
cargo run --bin admindash4-migrate -- data/admindash4.json
# or the built binary: backend/target/debug/admindash4-migrate <path>
```

Interface: `admindash4-migrate <path-to-json> [--dry-run]
[--in-place | --output <path>]`. Default is `--in-place`
(rewrite the input file); `--output <path>` writes the migrated
file there and leaves the input untouched. `--dry-run` prints what
would change and writes nothing at all.

- It reuses the server's own steps (`AD4_STEPS` in
  `backend/src/schema.rs`) — it never re-implements one — and
  prints each step it applies (`v11 -> v12`, … `v18 -> v19`).
- **Backwards-compatibility guarantee (v0.0.30 on).** The
  migrator understands every schema from v11 (the shipped seed)
  to current, and it **never silently drops unknown fields**:
  unknown top-level keys and unknown fields inside a section
  survive a migration intact (the server's write path merges
  the migrated struct over the original file for the same
  reason — see `store.rs` `merge_preserving_unknowns`). This is
  pinned by tests: `backend/tests/migrator_compat.rs` runs the
  built binary against a v11 seed, a previous-version file, a
  current file, a malformed file, and a newer-than-known file,
  plus a round-trip file carrying unknown fields. The rule for
  every future schema change: add the step to `schema.rs`
  (`AD4_STEPS`) and the migrator picks it up with no code
  change — and add a test.
- A backup of the input file is ALWAYS left next to it (except on
  `--dry-run` and on refusal), named
  `admindash4.json.bak-YYYYmmdd-HHMMSS` (local time, the same
  convention as `scripts/import_admindash3.py`; a `_01`, `_02`, …
  suffix is added if that name is taken). The backup is taken
  BEFORE anything is written. A file already at the current
  version is a no-op — it is not rewritten — but its backup is
  still taken.
- A file NEWER than the binary understands is refused with a clear
  message and exit code 2, before any write (no backup, input
  untouched). A malformed file exits 1 with the parse error
  (line/column included) and the input untouched. The migrated
  content is built fully in memory and written via temp file +
  rename, so a half-migrated file can never land on disk.
- Adding a future step is one function in `schema.rs` appended to
  `AD4_STEPS` — the binary picks it up with no code change (see
  `schema::migration_plan`).

For future versions: keep the single-file format, bump `VERSION`,
add a schema step only when the data shape changes, and add a
changelog entry before shipping.

## Backup and restore

There are three layers. All of them come from the one data file.

| Layer | Location | When it is written | Kept |
| --- | --- | --- | --- |
| Live data | `data/admindash4.json` | every mutation (atomic temp + rename) | — |
| System backups | `data/backups/<yyyymmdd-hhmmss-millisecond>/` | on every mutation | newest 100 |
| History snapshots | `data/history/admindash4/` | on every mutation | newest 50 |

Each system backup folder contains `admindash4.json` + a
`manifest.json` (app version, timestamp, file sizes, minidiff).
"Backup now" (Manage → Backups, `POST /admin/backups/now`) writes
one on demand; a download gives a zip of the same contents.
Backup/restore was re-checked in v0.0.27 (ZIP + backend path;
see TODO.md for the test list).

CopyPasta uploaded files live outside the JSON, under
`data/copypasta/files/` — back that directory up too, or a restore
will have notes pointing at missing files. The same goes for
`data/uploads/` (favicons). Attachment **bytes** are not in backups (only
their metadata is in the JSON), so a restore can reference an
attachment whose bytes were deleted after the backup was taken — a
known design gap, not a bug in the restore.

### Restore (the Manage path — use this)

1. Manage → Backups (or History) → **Restore** on a folder/zip row
   (or upload a zip at `POST /admin/backup/restore`). A failure
   shows "Restore failed: … — nothing was changed." and the page
   stays put — it never lands on a bare error page.
2. The current state is snapshotted first, so a restore can itself
   be undone from History.
3. Check the home page loads. If the restored file is an old schema
   version, the migration re-runs on next load (with a history
   snapshot first).

Restores go through the same store write lock as every other write
(see "Concurrency" below), so a restore cannot race a concurrent
edit.

### Restore (the manual path — fallback only)

1. Stop the app (or the container).
2. Copy the backup file over `data/admindash4.json`.
3. If CopyPasta files matter, restore `data/copypasta/files/` as well.
4. Start the app and check the home page.

### Reset to defaults (Manage → Reset)

Two admin-only resets, in their own section right after Backup
(`#manage-reset`). Each asks a confirm modal first stating exactly
what it will destroy, takes a full system backup of the current
state BEFORE changing anything (if the backup fails, nothing is
reset), and then reloads the Manage page from the new data — what
you see afterwards is the reset state, never a stale copy. Both
are undoable from History (the pre-reset backup is there).

- **Reset to #example seeded defaults** (`POST /admin/reset/seed`):
  restores the Bookmarks tree, the Administrative tree, My
  Bookmarks, the message-board posts, the widgets and the tags from
  the shipped seed — the same content a fresh install has
  (`model::seeded_value`: the seed file run through the boot
  migration, never a hand copy). User-made clone trees go with the
  Bookmarks tree registry. Users, site settings, apps, the AD/DNS
  settings and cleaner config, widget history and everything else
  stay as they are.
- **Empty trees** (`POST /admin/reset/empty-trees`): empties the
  Bookmarks tree, the Administrative tree and My Bookmarks (every
  user's bookmarks) and nothing else — users, settings, apps,
  cleaner config, widget history and all other data are untouched.

### Concurrency (30+ admins)

All writes serialise on one `write_lock: Mutex<()>` in
`backend/src/store.rs`, held for the whole clone-mutate-write-
snapshot sequence; each write uses its own unique temp file
(`admindash4.json.<pid>-<n>.tmp`) before the atomic rename. Two
concurrent writes cannot lose one or corrupt the file — verified by
the test `store::tests::concurrent_updates_lose_nothing` (24 threads
× 10 updates, all 240 present, file still parses). A read-only
"Backup now" needs no lock: the atomic rename means it always reads
a complete old-or-new file.

## Monitoring

- **Health endpoint:** `/healthz` — poll it to check the app is up.
  It returns the plain text `ok`.
- **Logs (v0.0.30):** the backend logs to stdout/stderr via
  `tracing` (`backend/src/main.rs` `init_logging`). The level
  comes from `RUST_LOG` (alias `LOG_LEVEL`), default **`debug`**
  in `./dev.sh`, `docker-compose.yml`, and the `Dockerfile`
  (`ENV RUST_LOG=debug`) — override with
  `RUST_LOG=info ./dev.sh` or `docker run -e RUST_LOG=info …`.
  One line per event, human-readable, with a component tag:
  `[boot]` (bind, port, data dir, schema version, log level),
  `[http]` (every request: method, path, status, duration —
  path only, never the query string), `[migrate]` (every schema
  step applied), `[store]` (opens, writes, history snapshots,
  restores), `[backup]` (snapshots, deletes, restores),
  `[auth]` (login success/failure, logout — never passwords,
  hashes, or tokens), `[cleaner]` (every cleaner step
  start/finish + counts, every WinRM call, which source the
  credentials came from), `[remoteshell]` (every WinRM/SSH call
  — target, user, command summary, never the password). Passwords
  never appear in any log line (verified by grep in the v0.0.30
  round). Since v0.0.31 a plain level means "admindash4 at that
  level, noisy third-party crates at WARN"
  (`backend/src/main.rs` `build_log_filter`): `RUST_LOG=debug`
  keeps the app's own DEBUG lines and quiets `winrm_rs`
  (whose DEBUG lines — every SOAP request, every
  connection-pool event, full base64 commands — used to drown
  the `[cleaner]` lines), `reqwest`, `hyper`, `hyper_util` and
  `html5ever` (one page render used to emit 26 of its DEBUG
  lines). The escape hatch for SOAP-level detail is
  `RUST_LOG=admindash4=debug,winrm_rs=debug` (any value with
  `=` in it is used exactly as given). A failed RemoteShell run
  is not an app error — it is reported in the API response
  (`error_msg`) and in job history, and (since v0.0.30) in the
  server log at DEBUG as well. A RemoteShell run that returns
  the *container's* hostname for a remote target is a bug —
  report it with the exact request; that path is refused by the
  bash guard instead.
- **Disk:** the Manage page shows disk usage; CopyPasta disk usage is
  also available at `GET /api/copypasta/disk`.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| App returns **404** for `/copypasta`, `/remoteshell`, or another app | The app is disabled in Manage | Admin: Manage → Pages & sections → tick the checkbox. |
| `/manage` redirects | That is correct | `/manage` is a redirect to `/admin/tree`. |
| `/admin/tree` redirects to `/login` when logged out | That is correct | Manage is admin-only; log in first. |
| Board "New post" sends you to login | That is correct since v0.0.16 | Board mutations need a login; reading does not. |
| RemoteShell refuses with **"bash runs on THIS container"** | You asked `bash` to run on a remote host | That is the guard working, not a bug: pick `ssh-key`, `ssh-password`, or `powershell-winrm` for a remote host. |
| RemoteShell says **"no SSH key found"** | No key configured | Set `remoteshell.ssh_key_path` in the JSON, or place a key at `data/ssh_keys/id_rsa`. |
| RemoteShell `powershell-winrm` fails | WinRM not reachable / not enabled on the target | On the Windows host run `winrm quickconfig` and allow HTTP 5985 (or `Set-Item WSMan:\localhost\Service\AllowUnencrypted -Value $true` for HTTP/NTLM, as pypsrp did). If the host has OpenSSH enabled, use `ssh-key` / `ssh-password` instead. |
| RemoteShell command times out | 15-second limit | The timeout is `TIMEOUT_SEC = 15`, server-side. Split long commands or run them by hand. |
| Search history is empty after upgrade | Keys were renamed, or a different browser/profile | History lives in the browser under `eu_freq` / `eu_recent`. Check you are in the same browser and profile; the keys are deliberately unchanged. |
| Cleaner Test connection says "credentials are not configured" | You typed the username/password but never saved them — or the AD service account is empty | Since v0.0.30 the Test button sends the credentials **on the page** (draft values), so this should not happen for a filled form; if it does, read the error — it names the exact empty field ("Username is empty — enter it in Step 0 · Connect"). If the AD box is checked, the AD service account on `/admin/ad` needs a username + password. Check the backend log for `[cleaner] test-connection … creds=…` — it says which source was used. |
| Cleaner page's nav link is missing after checking the box | The AD/DNS master flag is off, or no box is actually checked | The cleaner ships all-off: check at least one of the three boxes in Manage → Pages & sections. While the master flag (Site settings, "Active Directory / DNS tools") is off, the row's boxes are disabled with a note — turn the master on first. See [CHANGELOG.md](CHANGELOG.md) §2 for the full root cause. |
| Undo toast does not appear after a delete | The delete went through a path that does not return a token, or the toast expired | Undo lives 20 s; the server entry lives 5 min but the toast is the only way to use it. Closing the tab drops pending undos. Manage reset has no toast — its undo is the backup it takes first. See [CHANGELOG.md](CHANGELOG.md) §14. |
| `cargo test` fails on the store tests | A bad write path | Do not start the app — the store tests guard the only data file. Fix the code first. |
| `npm run build` fails | Missing `node_modules` | Run `npm install` first in `frontend/`. |
| `cargo test` fails after adding a crate | Lockfile out of sync | Run `cargo build` once (it updates `Cargo.lock`); the release build is `cargo build --locked --offline` from cache. |
| nginx CNAME (`cp`, `remoteshell`) does not route | DNS/hosts or nginx not running | Point the names at the server, check the nginx service is up, and remember this path was never tested in the VM — test it on the lab. |
| AD login fails | Untested against a real domain controller | See [WINDOWS-ACTIVE-DIRECTORY.md](WINDOWS-ACTIVE-DIRECTORY.md). Report exactly what `/auth/whoami` returns. |
| Restored toolchain `npm` fails / wrong `npm` | Old `rustenviron` archive, or an npm layout the old copy could not handle | Re-export with the v0.0.27 script (`rustnpmenviron`); the export now smoke-tests the staged copies. If it fails on the build machine, read the EXPORT FAILED line — it names the cause. |
| Favicon 404 | The generated default was never built | Run `python3 scripts/make-favicon.py`, then `npm run build` in `frontend/` (build.mjs copies `static/` into `dist/`). If an upload is set in Manage, the upload wins — check `site.favicon_url`. |

If a symptom is not in this table, check the
[CHANGELOG.md](CHANGELOG.md) "known gaps" section first — it may be a
known untested area rather than a bug you introduced.
