
# Future Ideas — plausible next steps, grounded in the codebase (v0.0.38)

Ideas here are **not promises**. Each one names the seam in the
current code that makes it plausible, what it would take, and what
it would cost. When an idea is picked up, it moves to
TODO-FUTURE-IDEAS-FOR-NEXT-VERSION.md as planned work.

## 1. SQLite via the store seam (sqlx or rusqlite)

**Seam:** `store.rs` defines the `Store` trait — `get()` the whole
dataset, `update(f)` mutate-under-lock-then-persist. A `SqliteStore`
stub with that shape already exists in the file (`todo!()` bodies,
deliberately no sqlx dependency yet). Handlers only ever see
`JsonStore<T>` section views, so **no handler changes**.

**Shape of the work:** one SQLite table per section (same field
names, same `#[serde(default)]` rules); `AppState` holds the new
store; a one-time dump of `admindash4.json` into the tables is the
migration path — the JSON file *is* the interchange format.
`backup.rs` already snapshots "every regular file directly under
`data/`" precisely so a `.db` file is included with no code change.

**Why / why not:** the JSON file wins today on inspectability
(`vi data/admindash4.json` is a feature) and the dataset is
kilobytes. SQLite earns its keep if the dataset grows by orders of
magnitude, if multi-process access is ever needed, or for indexed
queries the in-memory model makes awkward. The
`notes/exercises/future/sqlx/` and `notes/exercises/future/sqlite/`
exercise tracks exist so the skills are ready before the decision.

## 2. Postgres

**Seam:** the same `Store` trait — a network database is "just"
another implementation, plus connection/config plumbing in
`config.rs`. **Cost:** it breaks the one-file, zero-ops deployment
story (Docker compose gains a service; backups stop being a folder
copy). Only worth it for multi-instance serving, which the
in-memory session store (§4) also blocks. See
`notes/exercises/future/postgres/`.

## 3. Real LDAP bind / directory lookup

**Seam:** `ad.rs` stores domain + service account today and is
explicit that nothing binds. A future step could add an LDAP crate
to (a) validate the service account, (b) look up group membership
for richer SSO mapping (e.g. a domain group → editor role, instead
of today's hard cap at `user`).

**Constraints from the current design:** nothing AD-related may run
on the per-request path (the header check is a lookup; keep it
that way — cache any directory result); the trusted-header model
stays the authentication mechanism — LDAP would *enrich*, not
replace, it. See WINDOWS-ACTIVE-DIRECTORY.md.

## 4. API bearer tokens (in-app)

**Seam:** the `Viewer` extractor in `auth.rs` is the single place
identity is derived — a third source ("Authorization: Bearer …"
→ a token record) slots in beside cookie and trusted header
without touching handlers.

**What it takes:** a token section in the data file (hashed, not
plain — tokens are long-lived credentials, unlike the homelab
plain-text passwords the file already carries; that difference
should be a deliberate decision, not an accident), a Manage UI to
mint/revoke, per-token identity (a dedicated service username, per
the proxy pattern in WINDOWS-ACTIVE-DIRECTORY.md §6), and tests
pinning that a token never grants more than its role. Until then,
the validating-proxy pattern is the supported route.

## 5. Persistent / shared sessions

**Seam:** `Sessions` in `auth.rs` is a small struct behind
`Arc<Sessions>` in `AppState`. Persisting it (a section of the data
file, or the future SQLite store) removes "restart logs everyone
out". Low value for a single-operator homelab; it becomes a
prerequisite only if multi-instance serving (idea 2) ever happens.

## 6. The trees registry's canonical home

**Known follow-up, documented in `model.rs`:** the tree registry
lives on `tree.trees` as the minimal change that made
rename/clone real without touching `AdmindashData`. Moving it to a
top-level `trees` key is mechanical (add the field in `store.rs`,
repoint the readers; `TreeEntry` and its helpers move unchanged) —
worth doing the next time the registry itself grows a feature
(e.g. per-tree search-scope selection).

## 7. Search growth

- **Scope per tree** instead of per built-in pair, once cloned
  trees are common (depends on idea 6).
- **Index freshness:** the index is embedded per page and refreshed
  via `/api/search-index` after edits; a versioned index endpoint
  (ETag / `?v=`) would cut re-fetch cost on big trees.
- Any change to scoring must re-litigate the recorded trade-off:
  multi-word AND + relevance scoring is currently kept *by
  assistant decision, provisionally*, against admindash3's
  single-string match. Parity questions go to the user first
  (see TODO-FUTURE-IDEAS-FOR-NEXT-VERSION.md).

## 8. Frontend growth

- **React (or another framework) for one app** — the per-app bundle
  structure (`build.mjs` entry points) means one app could adopt a
  framework without touching the shell. The honest cost: bundle
  size, a second component model, and the loss of "server renders,
  TS enhances" uniformity. The `notes/exercises/future/react/` track is
  the on-ramp if a genuinely stateful app (a big cleaner-style
  wizard?) ever justifies it.
- **Playwright coverage growth:** several suites are still
  puppeteer-based harnesses; migrating the remaining fixed-port
  suites to random ports + Playwright removes the zombie-server
  failure class (RUNBOOK.md §6).

## 9. Smaller, nearer-term

- **Widget history pruning UI** — the 500-entry cap is automatic;
  a Manage view exists for history of the *file*, not of widget
  runs beyond the widgets page fragment.
- **Cleaner scheduling** — the cleaner's read-only steps are pure
  fetch+compare; a scheduled run (cron-style, results into run
  history) is mostly a trigger, not new logic. Step 3 must stay
  manual — its confirm flow is the safety model.
- **Backup to a second location** — `snapshot_system` writes one
  folder under `data/backups/`; mirroring the newest snapshot
  elsewhere (another disk / host) is a small addition with large
  disaster-recovery value, and the manifest already carries the
  fingerprints to verify the copy.
- **A11y / keyboard pass on the drag interactions** — drag-and-drop
  has mouse-first flows (navbar, ButtonBoard, Manage rows); the
  ↑/↓ and modal alternatives exist in places but are not uniform.

## Where to look in the code

| Idea | Seam |
|---|---|
| SQLite / Postgres | `backend/src/store.rs` (`Store` trait, `SqliteStore` stub, module header) |
| LDAP enrichment | `backend/src/ad.rs`, `backend/src/auth.rs` |
| Bearer tokens | `auth.rs` (`Viewer` FromRequestParts), WINDOWS-ACTIVE-DIRECTORY.md §6 |
| Sessions | `auth.rs` (`Sessions`) |
| Trees registry move | `backend/src/model.rs` (`TreeFile::trees` comment) |
| Backup mirroring | `backend/src/backup.rs` (`snapshot_system`) |


