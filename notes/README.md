
# notes/ — the admindash4 training & reference folder (v0.0.38)

Everything in this folder teaches or documents the app in the repo
root. Start with the reading order; the index after it is the full
map.

## Reading order for a new learner

1. **OPERATOR-GUIDE.md** — use the app first: pages, board, kanban,
   Manage, resets, backups. You cannot learn a dashboard you have
   not driven.
2. **ADMIN-BOOKMARKS.md** — the bookmark trees, the node model,
   tags and search scopes: the data you were just clicking.
3. **MEMORY.md** — how the app stores everything: the single JSON
   file, schema migrations, sessions, undo, backups. (A project
   doc about the *app's* memory.)
4. **DEVELOPER-ONBOARDING-RUST-NEWBIE.md** — then the backend:
   toolchain, layout, handlers, Maud, running and testing.
5. **DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md** — then the
   frontend: bundles, htmx, the shell globals.
6. **WEBAPP-AS-A-PAGE.md** + **templates/webapp-as-a-page/** — how
   an app page is wired end to end; build one.
7. **exercises/** — work the course alongside the guides (below).
8. The deep dives, as needed: **DNS-DHCP-CLEANER.md**,
   **REMOTESHELL-MODEL.md**, **WINDOWS-ACTIVE-DIRECTORY.md**,
   **RUNBOOK.md**, **SYSTEM-ADMINISTRATOR.md**.

## Guides (this folder)

| File | What it covers |
|---|---|
| OPERATOR-GUIDE.md | Day-to-day use: shell, search, board, kanban, widgets, CopyPasta, Links, ButtonBoard, RemoteShell, cleaner, Manage, the three resets |
| ADMIN-BOOKMARKS.md | Bookmarks / Administrative / My Bookmarks, the `Node` model, tags, search scopes, ButtonBoard & Manage relationship |
| MEMORY.md | The single JSON store, section views, schema migrations, in-memory sessions, trash/undo vs history, backups |
| SCHEMA-UPGRADES.md | Copying ./data to a new version: the upgrade contract, downgrade refusal, sync/storage rules (v0.0.74) |
| ROLE-ACCESS.md | Groups (admin/power/none) + per-webapp read-only/read-write matrix, defaults, enforcement |
| SYNC.md | Multi-instance sync: setup, conflicts + minidiff + export zip, what syncs |
| STORAGE.md | JSON vs SQLite storage modes, switching, the sections table |
| DEVELOPER-ONBOARDING-RUST-NEWBIE.md | Zero-to-contributing for the Rust backend (Axum, Maud, store, schema) |
| DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md | Zero-to-contributing for the frontend (esbuild bundles, htmx, EUConfirm/Ad4Toast/Ad4Undo, tests) |
| WEBAPP-AS-A-PAGE.md | The end-to-end pattern for adding an app page (route, module, subnav, bundle, tests) |
| DNS-DHCP-CLEANER.md | The DNS/DHCP Cleaner: safety model, four gates, the 11 steps, fail-closed fetch, pure comparison logic |
| REMOTESHELL-MODEL.md | RemoteShell's hosts / host groups / saved commands / jobs, transports, timeouts, the no-stored-passwords rule |
| WINDOWS-ACTIVE-DIRECTORY.md | Trusted-header SSO via a SPNEGO proxy, `domain_users`, why no browser API yields the Windows username, bearer-via-validating-proxy |
| RUNBOOK.md | Deploy/run/troubleshoot: dev.sh, Docker, ports, `DATA_DIR`, backups/restore, the 415 class of bug, zombie servers, log reading |
| SYSTEM-ADMINISTRATOR.md | The system-administrator reference (kept separately; do not confuse with OPERATOR-GUIDE) |
| FUTURE-IDEAS.md | Plausible next steps grounded in codebase seams (SQLite seam, LDAP, API tokens, sessions, search) |
| TODO-FUTURE-IDEAS-FOR-NEXT-VERSION.md | The structured backlog: open eye-checks first, then candidates by value ÷ risk |

## Course material

| Folder | What it is |
|---|---|
| exercises/ | The hint-only course (no answers), one tree organized by language → level: JavaScript, Python, Rust, Axum and Maud (beginner + advanced), TypeScript (beginner + intermediate + advanced), htmx (beginner), plus `exercises/future/` for tech the app does not use yet (sqlx, sqlite, postgres, mongodb, react — read alongside FUTURE-IDEAS.md). 19 tracks × 100 exercises; every exercise is its own folder with a README. Start at `exercises/README.md`. |
| exercises/generator/ | The generator behind `exercises/`: `exercises-generator.py` + `defs/` (one JSON per track, mirroring the course layout) — edit defs, not generated output. |

## Templates

| Folder | What it is |
|---|---|
| templates/webapp-as-a-page/ | A copyable skeleton for a new app page: README + `module.rs.txt`, `page.ts.txt`, `page.css.txt`, `test.mjs.txt` with TODO placeholders. The companion guide is WEBAPP-AS-A-PAGE.md. |

## Importing

| Folder | What it is |
|---|---|
| importing/IMPORTING.md | How the two import scripts work, which direction each goes, safety rules, and the known drift to expect. |
| importing/examples/admindash3/ | Small realistic inputs for `scripts/import_admindash3.py` (`data_buttons.v3.json`, `data_tags.json`, `system_preferences.json`, and a `data_navbar.v2.json` that is intentionally skipped). |
| importing/examples/eudashboard2/ | Small realistic inputs for `scripts/import_eudashboard.py` (the per-file eudashboard2 seeds: required + optional). |

## Conventions for editing these docs

- Accuracy beats volume: every claim should be checkable against
  the code paths each guide names in its "Where to look in the
  code" section.
- Name the version a behavior landed in when it matters
  ("since v0.0.37…"); the current release is **v0.0.38**.
- Placeholder infrastructure names only (`example.local`,
  `dc01.example.local`, `10.0.0.0/16`) — never real site names,
  in prose or examples.


