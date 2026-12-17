
# Runbook — deploy, run, troubleshoot admindash4 (v0.0.38)

The operator's manual for keeping the app running. Day-to-day
*use* is OPERATOR-GUIDE.md; development is the two
DEVELOPER-ONBOARDING guides.

## 1. The three ways to run it

### A. dev.sh (development, no Docker)

```bash
./dev.sh              # http://localhost:9999
./dev.sh --clean      # wipe the Rust build cache first (slow, rarely needed)
PORT=8080 ./dev.sh    # different port
./stop-dev.sh         # stop it
```

What it does, in order: installs Node/npm (dnf/apt/pacman) and
Cargo (rustup) **if missing** → verifies vendored icons/favicons
(`scripts/check-icons.sh`) and repairs them via
`scripts/download-assets.sh` **only if the check fails** (needs the
network once on a fresh checkout) → `npm install` (if needed) +
frontend build → starts the frontend watcher in the background →
runs the backend with:

```bash
DEV=1 DATA_DIR="$ROOT/data" STATIC_DIR="$ROOT/frontend/dist" \
PORT="${PORT:-9999}" RUST_LOG=debug cargo run --bin admindash4
```

### B. Docker (production shape)

The image is **packaging-only**: it compiles nothing. Build the
artifacts on the host first, then the image:

```bash
./Dockerfile_BuildContainer_from_cwd.sh   # supported path (offline-capable)
# — or by hand:
(cd frontend && npm run build)
(cd backend && cargo build --locked --offline --release --target x86_64-unknown-linux-musl)
docker compose build && docker compose up -d   # http://localhost:8080
```

- Runtime image: `debian:bookworm-slim` + the static binary
  only — no libssl3/zlib1g any more (v0.0.62: musl + vendored
  OpenSSL, so the binary links nothing at all; the v0.0.61
  REMEMBER — recompile on the target, because the binary linked
  the build host's libssl.so.3 or .so.4 — is superseded). The
  image is x86_64 only (see `docker-compose.yml`).
- Compose: app on `8080:8080`, volume `./data:/data`, optional
  nginx sidecar on port 80 for the short hostnames (`cp/`,
  `remoteshell/` — see `nginx/nginx.conf`). `./dev.sh` does not use
  nginx.
- Health: the image's HEALTHCHECK runs the binary's own
  `admindash4 healthcheck` (a raw TCP `GET /healthz`, no curl in
  the image).
- Helpers (v0.0.77, top level): `./docker-restart-containers.sh`
  (compose down + up -d + ps; recreates, so compose env changes
  apply), `./docker-stop-containers.sh` (compose down + `docker
  rm -f` both containers; `./data` untouched), and
  `./docker-upgrade-inplace.sh` — the upgrade path. Load-notes
  step 1 tags the current image `admindash4:prev-YYYYMMDD-HHMM`
  and copies the whole install to
  `/opt/admindash4.bak.YYYYMMDD-HHMM` BEFORE `docker load`/tar
  overwrite `latest` and `docker-compose.yml` (marker file
  `.ad4-upgrade-backup`); the script reuses that backup (fresh
  marker), diffs compose against it and warns if your
  AD4_MAIN_HOST/DEFAULT_SITE_BOARD/port edits were overwritten,
  echoes the upgrade-all-sync-servers-simultaneously reminder,
  compose down + up -d, sleeps 5s, greps the startup logs for
  WARN/ERROR/panic/refusals and shouts if found (clean = says
  so), prints rollback steps incl. retagging prev as latest.
  Standalone it tags/copies itself (refuses an existing .bak,
  never deletes backups). It does not roll back by itself.
  Since v0.0.78 every run also logs to
  `./logs/upgradeslogs/YYYYMMDD-HHMM-upgraderesults.log`
  inside the install dir (`logs/` is gitignored and excluded
  from the source tarball / docker context). Exit status:
  0 = ran to the end (a startup-log WARNING still exits 0);
  non-zero = stopped before touching anything (exit 1) or a
  failing docker compose command (its own code) — safe to
  gate a GitLab CI/CD deploy on.

### C. The binary directly

```bash
admindash4            # = serve (default)
admindash4 check      # validate the data file, print section counts
admindash4 healthcheck
```

## 2. Configuration (environment)

All read once at startup in `backend/src/config.rs`:

| Variable | Default | Meaning |
|---|---|---|
| `BIND` | `0.0.0.0` | Listen address |
| `PORT` | `8080` (dev.sh: `9999`) | Listen port |
| `DATA_DIR` | `./data` (Docker: `/data`) | The dataset directory — **back this up** |
| `STATIC_DIR` | `./static` (Docker: `/app/static`) | Built frontend (`frontend/dist`) |
| `DEV` | unset | `1` = re-read inlined CSS/JS per request, no asset caching |
| `RUST_LOG` / `LOG_LEVEL` | `debug` | Log filter — see §5 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | unset | Adds/overrides an admin login |
| `TRUST_REMOTE_USER_HEADER` | unset | SSO header name — only behind a trusted proxy, see WINDOWS-ACTIVE-DIRECTORY.md |
| `REMOTE_ADMINS`, `REMOTE_DEFAULT_ROLE` | — | SSO fallback when `domain_users` is empty |
| `AD4_CLEANER_FAKE_WINRM` | unset | **Test only.** `1` = fake cleaner data. Never in production |
| `AD4_MAIN_HOST` | unset | Main hostname for the home link from short hostnames (cp/remoteshell). SUPERFICIAL per-copy override (v0.0.77, title v0.0.78): wins for this copy's navbar site title + home link only, shown read-only on Manage, never written into the dataset or synced — the Manage → Site settings → Main hostname field keeps the synced value. Boot log prints it. Changing it in Docker needs `docker compose up -d app` (recreate — plain restart reuses the old environment) |
| `DEFAULT_SITE_BOARD` | unset | This deployment's default tree NAME (v0.0.69, exclusive v0.0.70): only that tree starts open in the left navbar + only its board on the home page; unset = Manage navbar + only Bookmarks board at home. Per-copy, **not synced** — see notes/SYNC.md. Changing it in Docker needs `docker compose up -d app` (recreate — plain restart reuses the old environment) |

## 3. Data, backups, restore

Everything that matters is under `DATA_DIR`:

```
data/
  admindash4.json     THE dataset (one file — every page's data,
                      per-user prefs, and since v0.0.42 the
                      trash/undo entries too: schema v26)
  history/admindash4/ whole-file snapshots before each mutation (50 kept)
                      + descriptions.json (the History page's
                      plain-language descriptions sidecar)
  backups/<stamp>/    system backups: admindash4.json + manifest.json (100 kept)
  uploads/            post/card images & files, icons, favicons (NOT in backups)
  copypasta/          CopyPasta file payloads (NOT in backups)
  trash/              stashed file BYTES for pending undos (the
                      entries themselves live in admindash4.json)
  ssh_keys/           RemoteShell keys
```

Legacy, migrated away: `trash.json` / `trashcan.json` (the old
standalone trash store — v0.0.42 imports their entries into
admindash4.json at startup and renames the files to
`*.migrated`; a pre-v0.0.42 BACKUP folder that still contains
one is imported the same way on restore) and `widget-history.json`
(imported at startup since v0.0.28, left in place). Login
sessions are in-memory only — a restart logs everyone out.

- **Automatic backups:** every store mutation snapshots the dataset
  to `backups/` (never on a GET). Manage → Backups also offers
  *Backup now*, download (zip), restore, delete.
- **Restore:** Manage → Backups → Restore (validates the manifest,
  snapshots the current state first, then replaces the files — the
  running server picks them up via mtime, no restart needed).
  Manage → History restores a whole-file history snapshot the same
  way. Command line alternative: stop the app, copy the backup's
  `admindash4.json` over `data/admindash4.json`, start it.
  v0.0.41 semantics: automatic (mutation) backups are taken BEFORE
  the write and their manifests carry `semantics: "before"` plus
  the change's description — a History row's Restore folder
  therefore UNDOES the described change. A restore's safety
  snapshot is stamped with a description of the restore itself,
  so the newest History entry after a restore describes the
  restore (and restoring it undoes the restore). Backups from
  before v0.0.41 have no `semantics` field and still restore —
  they hold exactly the state they were taken with (i.e. the
  state AFTER the change their row describes, for automatic
  backups from those versions).
- **Disaster recovery from scratch:** fresh checkout → start once
  (seeds `data/admindash4.json`) → stop → drop in your backed-up
  `admindash4.json` (+ `uploads/` and `copypasta/` if you kept
  them) → start. Old-schema files migrate automatically on boot;
  `cargo run --bin admindash4-migrate` does the same offline.
- **Remember the gap:** backups cover the *dataset*, not `uploads/`
  or `copypasta/` payloads. Back those directories up separately if
  the files matter.

## 4. Upgrading

1. Back up `data/` (or use Manage → Backup now and download it).
2. Replace the code/binary/frontend `dist` with the new version.
3. Start. The boot log shows `[migrate] schema vOLD -> vNEW (N
   step(s) applied)` when the data file is upgraded in place.
4. Run `admindash4 check` and click through the eye-check list in
   `TODO.md` for that version.

## 5. Logging — reading the server log

One `tracing` line per event, no module-path target; every line
carries a component tag instead: `[boot]`, `[http]`, `[migrate]`,
`[store]`, `[backup]`, `[auth]`, `[cleaner]`, `[remoteshell]`.

- **Boot line** (INFO) prints the effective config: version, bind,
  data dir, static dir, dev flag, **schema version**, log level,
  SSO header. Wrong data dir / old binary / unexpected schema —
  this line tells you before anything else does.
- **`[http]`** (DEBUG): one line per request, method + path +
  status + duration. Path only, never the query string. Streaming
  (SSE) requests are timed to the response head.
- **Filter semantics:** a plain level (`RUST_LOG=debug`) means
  *admindash4 at that level, noisy third-party crates at WARN*
  (winrm-rs, reqwest, hyper, hyper_util, html5ever are capped —
  their DEBUG output is SOAP bodies and connection-pool noise).
  A value containing `=` is used verbatim as the escape hatch:
  `RUST_LOG=admindash4=debug,winrm_rs=debug` brings back WinRM SOAP
  detail when you actually need it. An invalid filter falls back to
  debug with a warning on stderr.

## 6. Common failures

### Port already in use / "my change didn't take" — zombie servers
Several older browser test suites spawn servers on **fixed ports
9995–9999**. A crashed run leaves its server alive, and the next
run cheerfully tests the *old binary*. Same trap by hand: a
forgotten `./dev.sh` on 9999 while you start another. Fix: find and
kill the listener before re-testing.

```bash
ss -ltnp | grep -E ':(999[5-9]|8080)\b'
pkill -f admindash4   # between test runs, as the suites' notes advise
```

Newer suites pick a random port — prefer that pattern.

### 415 Unsupported Media Type on a form post
The **form content-type class of bug**: a handler declared
`Form<T>` expects `application/x-www-form-urlencoded` (or
multipart). Callers that post JSON — or pass a raw `FormData` where
the code path expects URL-encoded — get **415** and the save
silently "does nothing" in the UI. This bit Manage saves in
v0.0.11 (fixed by converting `FormData` to `URLSearchParams` before
posting). If a save fails with 415 in the `[http]` log: check the
request's `Content-Type` first, then that the frontend caller
matches the handler's extractor (`Form` vs `Json` vs `Multipart`).

### Icons missing / broken sprite on a fresh checkout
Icons and favicons are **fetched, not committed**. dev.sh runs
`scripts/check-icons.sh` and repairs via
`scripts/download-assets.sh` when the check fails. If you start the
backend by hand on a fresh tree, run the download script once.
(Scripts are invoked via `bash …` in dev.sh — they are not `+x` in
the tree.)

### Login works locally, SSO doesn't (or vice versa)
SSO needs all three: the proxy actually setting the header,
`TRUST_REMOTE_USER_HEADER` naming that exact header, and the user
listed in `domain_users`. Debug with
`curl -H "X-Remote-User: CORP\alice" http://<host>/auth/whoami`
(adjust header/domain to your config). **Never** leave the trust
header enabled on an app reachable directly — the header is
trusted blindly. Full story: WINDOWS-ACTIVE-DIRECTORY.md.

### Cleaner steps all disabled / cleaner page 404s or redirects
Four gates (master AD/DNS flag → apps row → AD-page switch → the
cleaner's own switch) plus login. The redirect/`why` and the API
body name the blocking gate. Also: steps stay disabled until their
Fetch has run for the *active* site, and saving connection settings
clears the baseline on purpose. See DNS-DHCP-CLEANER.md §2–3.

### Data file edited by hand and now "nothing changed"
A JSON syntax error keeps the **old in-memory data** and surfaces
the parse error — the app does not crash and does not load half a
file. Fix the JSON (the error gives line/column), and the mtime
check picks the corrected file up. `admindash4 check` validates
without serving.

### Sessions lost on restart
By design: sessions are in-memory with a 12 h TTL. A restart logs
everyone out. See MEMORY.md §4.

### Docker build fails at COPY
The Dockerfile compiles nothing — `backend/target/release/
admindash4` and `frontend/dist` must exist first. Run
`./Dockerfile_BuildContainer_from_cwd.sh` (it verifies the offline
build before building the image).

## 7. Quick health checklist

```bash
curl -s http://localhost:9999/healthz          # → ok
./backend/target/x86_64-unknown-linux-musl/debug/admindash4 check        # counts + "OK: …" (with DATA_DIR set as in dev)
grep '\[boot\]' server.log | tail -1            # right version, data dir, schema?
ls data/backups | tail -3                      # recent backup stamps present?
```

## Where to look in the code

| Topic | File |
|---|---|
| Env vars | `backend/src/config.rs` |
| Boot / logging setup | `backend/src/main.rs` (`serve`, `init_logging`, `build_log_filter`) |
| Backups & restore rules | `backend/src/backup.rs`, `notes/MEMORY.md` §6 |
| Icon/asset repair | `scripts/check-icons.sh`, `scripts/download-assets.sh` |
| Compose / image | `docker-compose.yml`, `Dockerfile` |


