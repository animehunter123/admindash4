# admindash4 v0.0.64 — one-line navbar header, no password field until you log in, a centered one-scrollbar folder modal, and a full backend audit

Schema **stays v33 — no migration**. Nothing in this round
needed a new stored field, so `admindash4.json` files from
v0.0.63 load unchanged, and the migrator, backup/restore and
history all keep working exactly as they did.
Cargo: **337 passed, zero warnings** (63 lib + 260 bin + 7
migrator bin + 7 migrator-compat; baseline v0.0.63 tree:
327 passed — the +10 are this round's audit tests, §6).
Frontend: build + `tsc --noEmit` clean.
New harness `frontend/tests/v064-items.test.mjs`: **60
checks, all pass** in a real Chromium.

## Reading order — smallest change first

1. **§5, the CopyPasta sentence** (`i18n/frag-apps.json`,
   one string per language) — the whole change is the
   wording below.
2. **§4, stop-dev.sh tears down Docker** (one block in
   `stop-dev.sh`) — read the `|| echo WARNING` pattern: a
   teardown step must never fail the script.
3. **§1, the navbar header row** (`frontend/src/styles/
   app.css`, one container-query block) — flex line-breaking
   uses hypothetical sizes, so the fix is about flex-basis,
   not flex-shrink.
4. **§3, the folder modal** (`frontend/src/styles/
   panels.css` one block + a class-flip cleanup in
   `buttonboard/mod.rs`) — one scroll container, auto-margin
   centering in the free rectangle.
5. **§2, the lazy login form** (`layout.rs` ships an empty
   dialog, `auth.rs` serves the fragment, `app.ts` fetches
   and removes it) — the password field exists only while
   the modal is open.
6. **§6, the backend audit** — start with `write_atomic`
   and the restore pre-validation in `store.rs`, then the
   table of everything else that was checked.

## 1. Left-navbar header: "Close all / Button Board / Toggle navbar" never wraps

Reproduced in Chromium by sweeping the sidebar width (the
drag resizer's range is 180–440px). The labels of Close all
and Button Board reappear when the header is wider than
250px; at a 280px sidebar their max-content widths (~100px
+ ~137px) plus Toggle navbar's padding and the gaps exceed
the ~254px content box, so flexbox wrapped Toggle navbar
onto a second line — exactly the photo. At 300px it stayed
on one line but Toggle navbar was squeezed to 18px wide.

Mechanism worth studying: flex **line-breaking** is decided
from each item's hypothetical main size (flex-basis, or
max-content when basis is `auto`) *before* flex-shrink gets
a say. That is why shrinking could never fix the wrap: the
line had already broken. The fix, inside the existing
`@media (min-width: 861px)` expanded-left block, applies
only while the labels show (container wider than 250px):
all three controls get `flex: 1 1 0` (Toggle navbar
`1.35 1 0`, it has the longest label) with `min-width: 0`
labels, so they share the row proportionally from a zero
basis and the labels ellipsize instead of wrapping. The
icon-only design at 250px and below, the default 220px
sidebar, the collapsed rail and top-navbar mode are
untouched. Measured one line at sidebar widths 180, 220,
251, 260, 280, 300, 320, 360 and 440px (v064-items).

## 2. Firefox "Password fields present on an insecure page" — gone from ordinary page loads

The mechanism was the shell itself: every page rendered
the hidden login-modal dialog complete with its password
field, so Firefox warned on every load even when nobody
was logging in. The shell now ships an **empty**
`#login-modal-body`. Opening the modal (Login link, `\`,
or `¥`) fetches the form from the new `GET /login/fragment`
endpoint, injects it, and focuses the username field; the
HTML string is cached in JS memory (a string is not a DOM
field), so reopening is instant. Closing the modal —
Cancel, Esc, the red ✕, backdrop — removes the form from
the DOM again. If the fetch ever fails, the modal closes
and the browser goes to `/login`, the old full-page form,
which is unchanged.

Verified in Chromium: zero `input[type="password"]` in
the DOM on `/`, `/board`, `/widgets`, `/kanban`, `/help`,
`/copypasta`, `/buttonboard` and `/admin/tree` before
login is opened; backslash opens the modal and the field
arrives with the username focused; Esc removes it; the
Login link reopens from cache; logging in through the
modal works; logged-in `\` still opens the account menu;
autologout is untouched (it keys off the `.who` chip and
the shared `eu_session_started_at` timestamp, never the
form — v058-items covers it). Two stub harnesses
(v015-backslash, yen-key) now serve the fragment from
their fetch stub.

**The honest limit:** while the login modal is actually
open on an `http://` page, Firefox will still show that
warning — the field really is on an insecure page then,
and no markup trick can change that. Only HTTPS removes
it, and Lock does not want HTTPS in this studying phase.
The same applies to pages that legitimately contain
password fields (the `/login` page itself, Manage user
edit, AD settings, RemoteShell): those still warn, as
they should. Nothing about the plaintext JSON, the login
POST, or any functionality changed.

## 3. ButtonBoard folder modal: one scrollbar, centered, readable rows

Reproduced with a 35-URL folder. Three separate bugs:

- **Double scrollbar.** The shared `dialog` rule has
  `overflow: auto`, and the list body had its own
  max-height; header + body exceeded the dialog's
  max-height by 10px, so the dialog scrolled *and* the
  list scrolled. Now `#bb-modal[open]` is a flex column
  with `overflow: hidden`: the header is `flex: none`,
  the body is `flex: 1; min-height: 0` and is the **only**
  scroll container. (CSS resize still works — it needs
  overflow other than `visible`, and `hidden` qualifies.)
  Short folders keep the centered 28rem dialog and its
  60vh/24rem body cap.
- **Off-center.** The v0.0.63 long-modal geometry pinned
  the dialog with a left margin, so a 30+ URL folder sat
  against the sidebar (measured x=234 at 2048px wide,
  where the free-area center is x≈727). The long modal
  now uses `left`/`right` bounds plus `margin: 9rem auto
  1rem`, so auto margins center it in the rectangle clear
  of the left navbar (expanded width, 64px collapsed or
  narrow rail), below the top navbar/search reserve.
  Measured centered within a pixel of the free-area center
  at 2048/1440/1024px, inside the viewport at 700/360px,
  both themes.
- **Truncated rows.** `.bb-row-title` measured 821px wide
  inside a 778px row: a column-flex item's automatic
  min-width is its max-content, so the title box overflowed
  and its ellipsis never engaged; the row clipped it
  mid-word (the "LM / ht" in the photo). `overflow: hidden`
  on `.bb-row-text` plus `max-width: 100%` on the title
  makes the ellipsis engage inside the row.

One more piece: dragging/resizing/maximizing writes
inline geometry on the dialog, and stale inline values
beat the class geometry. When the long/short class
**flips** (and the modal is not maximized), `renderLevel`
now clears the inline width/height/position first;
reopening the same kind of folder keeps your dragged
position. Drag, resize and double-click maximize are
unchanged.

## 4. `bash stop-dev.sh` also tears down Docker

After stopping the dev watcher and before the final
port-free proof, the script now prints that it is also
tearing down Docker and runs, in order:

```bash
docker compose down
docker rm -f admindash4
docker rm -f admindash4-nginx
```

`docker compose down` runs in the script's own directory
(where `docker-compose.yml` lives). Every step is echoed,
and every step is `|| echo WARNING … continuing`: no
Docker installed, a container that does not exist, or a
compose error warns and the script carries on with
everything it did before. Verified with `bash -n` and a
dry run in the sandbox, which has no Docker — that is the
warn-and-continue path. On Lock's Docker host he will see
the compose teardown output and the two `docker rm -f`
results (container IDs, or "No such container" warnings
if they were already gone); that path cannot be exercised
in the sandbox.

## 5. CopyPasta warning: the Message Board sentence

New wording, verbatim, for approval (232 characters —
shorter than the old 244, even with the new sentence):

> WARNING — CopyPasta cards AUTOMATICALLY EXPIRE and are PERMANENTLY DELETED (default 14 days; choose Never, 1, 7, 14 or 30 days when creating one) unless favorited, attachments included. For anything permanent, use the Message Board.

Japanese last sentence: 「ずっと残したいものはメッセージボードへ。」
(replacing 「失って困るものはここに置かないでください。」;
the rest is unchanged). Edited in `i18n/frag-apps.json`
and regenerated into `i18n/catalog.json` with
`scripts/merge-i18n.py`. Banner verified visible in both
themes (v064-items).

## 6. Full backend audit: CRUD everywhere, the JSON can never be corrupted

Scope: every write path that touches `admindash4.json`
(~218 `update()`/`update_cheap()` call sites across 15
files, all funneling through one write lock and one
clone-mutate-write in `store.rs`), plus CopyPasta files,
history/trash, backup/restore, the migrator, uploads and
the Excel export. Plaintext JSON stays, exactly as
designed — this was a correctness audit, not hardening.

### Found and fixed

| # | Bug | Fix |
|---|-----|-----|
| 1 | Writes were atomic (temp + rename) but not **durable**: no fsync, so a power loss could leave the renamed file empty or the rename lost. | `store::write_atomic`: temp file + fsync + rename + parent-directory fsync (Unix), with the old in-place fallback for a bind-mounted single file. Used for the data file, seed, history snapshots, descriptions sidecar, backup payloads/manifests, restore writes, and the migrator. |
| 2 | History snapshot was a plain `fs::copy` to its final name — a crash mid-copy left a truncated snapshot listed in History. | Snapshots go through `write_atomic` too. |
| 3 | Backup snapshot folders were written manifest-**first** into the final folder — a crash left a listed backup with missing/truncated payload. | Built in a sibling `.tmp-<pid>-<n>` directory, payload first, manifest last, then one atomic directory rename; `scan_backups` skips `.tmp-` leftovers. Manifest re-stamps are atomic too. |
| 4 | **Restore never checked the candidate dataset loads.** A manifest-consistent but corrupt backup (snapshot of a bad hand edit, crafted zip) overwrote the good live file; only then did reload fail — updates blocked, next boot fatal, manual recovery from the safety snapshot. | Folder and zip restores now prove the candidate `admindash4.json` parses, migrates and fits the model (`load_text`) **before** anything is replaced, and refuse with the live file untouched. A backup with no `admindash4.json` is refused too. History-snapshot restore already loaded first; now both paths agree. |
| 5 | Duplicate/empty node ids were repaired at load only in the Bookmarks tree — Administrative, cloned trees and My Bookmarks lists kept them, so edit/delete/drag could hit the first match instead of the clicked node. Flat lists (posts, widgets, kanban boards/columns/cards, CopyPasta items) had no repair at all. | `model::normalize_nodes` + `store::dedupe_ids` repair every tree and list at load; the first occurrence keeps its id (links and undo payloads keep working), later duplicates get a fresh one, and the repair is snapshotted before it is written back, like a migration. Usernames are identity and are not touched. |
| 6 | A NUL character typed/posted into any field was stored as `\u0000` (valid JSON) and then broke rendering and Excel cells downstream. | The single `update()` choke point refuses a mutation that **introduces** a NUL into any stored string — all ~218 call sites covered at once, nothing written or snapshotted. A file that already contains one (hand-edited) does not block unrelated updates. Tabs/newlines/CR stay allowed: they are legitimate content. |
| 7 | CopyPasta `expires_hours` was unchecked: a huge posted value overflowed `chrono::Duration::hours` and panicked the handler. | Whitelist of the UI's choices (Never/1/7/14/30 days); anything else reads as the 14-day default. |
| 8 | CopyPasta `safe_filename` kept 300-char names (write failed ENAMETOOLONG) and dot-only names. | Capped at 120 chars; dot-only names become `file`; paths were already stripped. |
| 9 | Board Excel export failed **entirely** when one post exceeded Excel's 32,767-char cell limit. | Cells truncate on a char boundary (kanji/emoji safe) with a `…` marker. |
| 10 | Excel image embed read `uploads/<rel>` with no `..` guard (the delete path had one) — hand-edited post HTML could make the export read an image file outside `uploads/`. | Only a bare top-level upload name is read; `/`, `\` and `..` are refused. |
| 11 | `Post`/`Widget` id and text fields and `Node.title` had no serde default — one missing field in a hand edit failed the whole boot. | Defaulted like every sibling field; a missing id is then repaired by #5, a missing text field loads blank for the editor to fix. |

### Checked and already sound

- **Concurrency**: one write lock, clone-under-lock,
  no-op guard; `concurrent_updates_lose_nothing` already
  proved it and still passes. History snapshot (newest
  50) + system backup (newest 100) are taken **before**
  each non-cheap write and described by the change that
  follows them, so restoring either undoes exactly that
  change. The cheap path (widget history) is the one
  deliberate exception: a crash loses at most the
  unsnapshotted tail.
- **Corrupt file handling**: at boot it is fatal and the
  file's bytes are left untouched (never overwritten by
  the seed — now also a unit test). A bad hand edit while
  running keeps the last good data in memory, surfaces
  the parse error, and blocks updates until fixed.
- **Unknown fields** survive writes via
  `merge_preserving_unknowns` over the post-migration raw
  value; unknown fields inside array elements are dropped
  by the struct round-trip except `Node.extra` — a known,
  documented limit, unchanged.
- **Unicode**: kanji, hanzi, emoji incl. ZWJ family and
  skin-tone modifiers, RTL text, combining marks, quotes,
  backslashes, tabs/newlines and an HTML payload all
  round-trip create → save → reload byte-for-byte, and
  the file stays valid JSON (new unit test + harness).
  Rust `String` is always valid UTF-8; a JSON lone
  surrogate (`\ud800`) is refused by the extractor (400,
  harness-verified). Invalid UTF-8 bytes in a form body
  are lossy-decoded to U+FFFD by `serde_urlencoded` — the
  stored string is valid and the JSON stays valid; that
  is accepted behavior, not corruption.
- **Injection into render**: Maud escapes text and
  attributes everywhere; board/kanban HTML is ammonia-
  sanitized on save and render; the 15 `PreEscaped` sites
  are sanitized HTML, scripts, or JSON with `</` escaped
  to `<\/`; ButtonBoard's inline `esc()` covers `&<>"` for
  its double-quoted attribute contexts; Excel cells are
  written as strings (no formula injection). A
  `<script>` node title renders as text (harness).
- **Validation**: node title required, URL-kind must have
  a URL, custom icons only `/uploads/` images,
  trim + case-insensitive duplicate checks everywhere,
  length caps where the UI has them, and the 2MB request
  body limit as the outer bound on any single field (a
  large CopyPasta paste is a legitimate use, so no
  sweeping per-field caps were added — they would risk
  rejecting existing long data on edit).
- **Uploads**: uuid filenames, extension/content-type
  allowlist, SVG refused, size caps, login gates.
  CopyPasta attachments: 50MB cap, sanitized names,
  expiry sweep unlinks bytes. A crash between writing
  attachment bytes and the metadata update can leave
  orphan bytes with no metadata — harmless, noted.
- **Trash/undo**: 128-bit token is the authorization,
  one-shot, 5-minute TTL, max 50, whole-item payload +
  position, files stashed under `data/trash/<token>/`.
- **Migrator**: malformed input is left untouched
  (existing tests), writes are now fsync-durable (#1),
  and it re-parses what landed on disk.

### Acceptable by design (not changed, on purpose)

Plaintext JSON and plaintext passwords (Lock's studying
phase, his explicit call); navitemjs in an unsandboxed
iframe modal (explicitly requested, warnings kept);
widget JavaScript; admin-set `javascript:` URLs
(admin-only / own bookmarks); domain/SSO autologout
having no server session to expire; the cheap-path
unsnapshotted tail; unknown fields inside array elements
(except `Node.extra`); lossy U+FFFD for invalid form
bytes. None of these can corrupt `admindash4.json`.

### New tests

Cargo +10: unicode/hostile round-trip, NUL refusal (and
pre-existing NUL not blocking), corrupt-at-boot fatal +
untouched, duplicate-id repair everywhere, corrupt
backup folder restore refused with live file untouched,
corrupt/missing backup zip refused likewise, no `.tmp`
leftovers after writes, expiry whitelist, safe_filename
caps, Excel cell cap. Harness v064-items adds the
browser/API side: hostile title renders as text, NUL
refused, lone surrogate 400, huge expiry defaults.

## Verification

- Baseline (v0.0.63 tree copy, before changes): cargo 327
  passed, 0 warnings; frontend build + typecheck clean;
  node harnesses 203 files, 190 pass / 13 fail (12
  long-standing pre-existing + navbar-actions-matrix-
  browser, the open My Bookmarks decision — untouched
  this round, assertions not weakened); Playwright 58
  passed / 24 failed / 5 did not run. Exactly the known
  v0.0.63 delivery counts; no baseline breakage.
- This tree: cargo **337 passed, 0 warnings**; frontend
  build + typecheck clean; v064-items **60/60**.
- Node harnesses: 204 files, **173 pass / 31 fail** in the
  parallel suite (`xargs -P 4`, 180 s timeout each, run from
  `frontend/`). Standalone re-runs: 17 of the 18 failures
  beyond the known 13 pass (parallel flakes / fixed-port
  collisions), after three harness pins moved with this
  round — cleaner-recursive-fetch's version pin (0.0.64 /
  schema v33), v018-features' atomic-write source check
  (now `write_atomic` + fsync), and v055-expand-default's
  "fresh browser" page, which now uses a fresh browser
  context (a second page in the same context is already
  logged in, so `/login` redirects home and — since §2 —
  there is no username field waiting in the DOM). The one
  remaining extra, v052-visibility-banner, fails
  identically standalone on the untouched v0.0.63 tree
  (`net::ERR_ABORTED` in its logout navigation; it was
  already the known flake in v0.0.63). Effective:
  **190 pass / 14 fail** (baseline 190/13 of 203 files; the
  extra file is v064-items, the extra failure is
  v052-visibility-banner). The 13 known failures are the
  12 long-standing pre-existing ones plus
  navbar-actions-matrix-browser (open My Bookmarks
  decision, untouched).
- Playwright: **57 passed / 25 failed / 5 did not run**
  in the full suite; copypasta-public passes standalone
  (a reload abort), so effective **58 / 24 / 5** — exactly
  the baseline. The two login-modal/yen "after other text"
  failures reproduce identically standalone on the
  untouched v0.0.63 tree; the rest is the known drift
  (Administrative hidden by default since v0.0.63, cleaner
  gates, search scope). The login-modal specs that cover
  §2 — backslash opens + focuses username, front/close,
  Esc, sidebar Login button, login through the modal,
  wrong password, ¥ variants, logged-in account menu —
  all pass.
- Smoke (scratch data, debug build): `/` 200,
  `/board /widgets /kanban /help /copypasta /buttonboard
  /api/search-index` 200; `/links` and `/admin/tree` 200
  logged in (303 to login anonymous, as designed). Home
  page 674,914 bytes anonymous / 739,970 logged in
  (v0.0.63: 674,320 / 739,376 — the inline CSS/JS bundle
  grew slightly more than the removed login form shrank
  it), and zero `type="password"` in either.
- Extracted-zip rebuild: the shipped zip was extracted to a
  clean tree and rebuilt from scratch (`npm ci`, frontend
  build + typecheck clean, cargo **337 passed, 0
  warnings**). Node harnesses there: 204 files, 179 pass /
  25 fail parallel, all 11 failures beyond the known 14
  pass standalone — effective **190 pass / 14 fail**, same
  as the working tree. Playwright there: **58 passed / 24
  failed / 5 did not run**, exactly the baseline. Smoke
  there: same routes 200, same home sizes (674,914 /
  739,970), zero password fields.

## Not verified / only Lock can check

- Firefox itself: the sandbox browser is Chromium. What
  is measured is the mechanism — no password field in the
  DOM on ordinary pages — which is exactly what Firefox
  warns about. The console on Lock's Firefox is the
  verdict, including that the warning still appears while
  the login modal is open on http (expected, §2).
- `bash stop-dev.sh` on the Docker host (no Docker in the
  sandbox; the no-Docker warn-and-continue path is what
  was exercised).
- The 35-URL modal and the navbar header by eye in both
  themes at Lock's width/zoom, and the CopyPasta wording
  approval (§5, verbatim above).
- The My Bookmarks per-user vs admin-only decision is
  still open and was not implemented either way;
  navbar-actions-matrix-browser still fails for that
  reason alone.
- Still pending from v0.0.63: real Docker `cp/` and
  `remoteshell/` hostnames after restarting nginx,
  backup → restore and the v32 → v33 migrator on the live
  data file. (The long-modal eye-check from that list is
  superseded by §3 here.)
