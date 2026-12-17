
# admindash4 v0.0.50 — History & backups unified, RemoteShell saved-list library, URL-required editor, warning-free install

Schema **v29 (unchanged)** — no migration step this release (see
§2 for why the saved-list order needs none). Cargo: 305 passed,
**zero warnings** from `cargo build` and `cargo test`. Frontend:
build + `tsc --noEmit` clean; check-icons OK; all frontend suites
green (see "Verification").

## 1. History and Backups are one page now: "History & backups"

You asked whether the Backups zip page and the History page were
the same thing. **They were — two windows onto the same
snapshots.** Every change you make writes a snapshot of the
state from *before* the change (with a plain-language
description and a minidiff of what changed). History was the
change-centric window: read the description, see the changed
lines, press Restore to undo the change — the quick undo you
love. Backups was the file-centric window over the very same
snapshot folders: their sizes and types, Download, Restore,
Delete, plus Backup now and the whole-data ZIP. Nothing was
duplicated in the data — only the two listings duplicated each
other on screen.

So there is now **one page, `/admin/history`, titled "History &
backups", History first**:

- **History (the primary section)** works exactly as before —
  descriptions, highlighted minidiffs, Restore per row, live
  refresh when something changes while you sit on the page.
  Each row is also its snapshot file, so the row now carries
  **Download** (a zip of that one snapshot) and **Delete**
  (shared confirm, trash + Undo) beside Restore folder/zip,
  and shows the app version the snapshot was taken under.
- **Backups (the section below, admins only)** carries the
  file operations: the store's stats (count, total size,
  oldest/newest), **Backup now**, **Download backup (.zip)**
  for the whole data set, and **Restore from backup (.zip)**
  upload. A note points back up: each snapshot file is one
  row in the History list above.
- **"Backup now" snapshots describe themselves.** They used to
  land in History with no description, indistinguishable from
  a pre-description legacy backup. They are now stamped
  "Manual backup created." (exact-state semantics, empty
  minidiff — the snapshot *is* the state it holds), so the
  History list reads as a complete timeline.
- **Old links keep working.** `/admin/backups` redirects
  (303) to `/admin/history#backups`, carrying its
  `?backed_up=` / `?restored=` / `?restore_error=` banners
  along; Backup now lands on the unified page with the new
  snapshot's row highlighted. Manage's Backup section gained
  the **"View all history (minidiffs)"** button you asked for,
  beside Download backup (.zip), View all backups (now the
  unified page's Backups section) and Backup now.
- **Gates unchanged.** Editors see History with Restore
  admin-only per row, exactly as before; the Backups section
  and the per-row Download/Delete render for admins only —
  the old Backups page's gate.
- **Restore semantics did not change at all** — this release
  only merged the presentation and deleted the duplicated
  code (one page renderer, one snapshot listing, one shared
  restore-by-name path behind both restore routes). The full
  restore matrix was re-run to prove it (see Verification):
  History restore per app area byte-identical, Backups-section
  restore, ZIP download → upload, restore-of-restore, legacy
  ≤v0.0.40 backups, and the `usage-video.mp4` exemption.

## 2. RemoteShell: "Previously saved commands and scripts" is a real library

The saved list (renamed to exactly **"Previously saved commands
and scripts"** — the summary now reads "… — click to open, or
just start typing below") gained the full library treatment:

- **Drag-reorder.** Grab a card's grip and drag: a drop line
  shows where it will land, the shared confirm modal names the
  move ("Move 'X' above 'Y'?"), and the Undo toast + History
  description ("Moved the RemoteShell command 'X' above 'Y'.")
  follow the app's standing rules. Dragging pauses while any
  filter narrows the list (a drop position against hidden
  cards would be a lie).
- **Order model, no schema change.** The stored array order in
  `admindash4.json` *is* the display order — a newly saved
  command inserts at the top (preserving v0.0.49's
  newest-first feel), a drag writes the new array order, and
  `saved_at` stays as the save timestamp shown on the card.
  Because order is just array order, there is no sort field to
  add and nothing to migrate; a one-time normalization (a
  serde-defaulted `commands_ordered` flag) puts pre-v0.0.50
  lists into their v0.0.49 newest-first order on first view.
  Edits never move a record or restamp its `saved_at`.
- **Full-record edit.** Edit opens the whole record — label,
  method, script mode, text, fixed host/group, tags, and now
  the captured connection (typed target, username, password),
  which v0.0.49 carried invisibly so Load could restore it but
  no edit could see. The dialog's connection fields are real
  inputs now; every opener (Add, save-after-run, Edit, Clone)
  fills them.
- **Clone.** Each card can be cloned: the same dialog opens
  prefilled as "<label> (copy)" with the label selected whole
  (type to rename), any field adjustable; the copy gets a
  fresh id and `saved_at` and lands directly below the
  original, with Undo.
- **Delete** asks the shared confirm modal naming the item
  (it used a native `confirm()` before — the odd one out),
  with Undo + History as everywhere else.
- **Live filter.** A filter input at the top of the section
  narrows the cards as you type — label, method, typed target,
  host/group names, the full script text, and tags
  (case-insensitive, every word must match) — composing with
  the #tag chips and the subnavbar #tag box instead of
  fighting them. No matches shows a friendly line; clearing
  restores everything. Client-side only, no reload.
- **Slim cards + clean sweep.** Cards are two lines now (grip
  + label/method + actions; then saved stamp, preview, host,
  tags), consistent in both themes and at phone widths. The
  command dialog's code editor is a touch shorter so the new
  connection row doesn't push the Tags field under the sticky
  dialog footer (a real click-eating bug the tag-toggle suite
  caught: the footer's solid bar covered the input's center).

## 3. Node editor: Type = URL requires a URL

Your repro — folder01 → + → url01, Type: URL, forgot the URL,
OK → "URL01 was added as a folder" — is fixed at both layers
of the one shared node editor:

- **Root cause:** the save path stored a link-kind node with
  `url: None` for an empty URL, and in this data model a node
  with no URL *is* a folder. The kind was effectively derived
  from URL presence.
- **Client:** with Type = URL the URL field is required —
  submitting empty shows "Enter a URL for a URL item." inline
  by the field, focuses it, and keeps the modal open with
  everything else intact. With Type = Folder the URL row is
  hidden and the input disabled (folders never carry URLs —
  the form no longer invites the mistake). The Type picker
  flips the row live.
- **Server:** kind comes from the submitted Type, full stop.
  A URL-type save with an empty/whitespace URL is rejected
  with a 400 validation error (surfaced in the modal's error
  banner, never a silent folder, never a bare error page),
  validated *before* the undo stash so a rejected save leaves
  no orphan trash entry. Title is required the same way.
- The suite encodes your exact repro (folder01 → + → Type URL
  + empty → blocked; type the URL → saves as a URL node with
  no icon; direct API POST → 400, data unchanged; Folder
  shows no enabled URL field; edit-clearing a URL is blocked;
  My Bookmarks behaves identically).

## 4. No hardcoded hosts — triple-checked

The whole shipped tree was grepped for your machine's name,
hardcoded hostnames, and absolute `http://…:9999`-style URLs
in app code. Results:

- **Your machine's name: zero hits** after genericizing the
  last few prose examples (a RemoteShell doc comment, the
  "e.g. …" host-name placeholder, one test's sample hostname,
  a notes file, and a test comment — all now say `myserver` /
  "my-server"). None of them ever influenced a route; they
  were examples in text.
- **App code generates only route-relative URLs.** Every
  absolute URL left in `backend/src` + `frontend/src` is one
  of: test fixtures (`example.com`, `*.lan` in `#[test]`
  data), the SVG XML namespace, the reverse-proxy *sample
  config* in the AD help text (`proxy_pass
  http://127.0.0.1:8080;` — documentation you copy and edit),
  localhost detection for RemoteShell's local-target guard
  and the `/healthz` self-probe, and test bind configs.
  `dev.sh`'s `PORT="${PORT:-9999}"` is the dev server's own
  listen port (overridable), not a baked-in link. The test
  harnesses under `frontend/tests/` use localhost ports, as
  test code may.

## 5. `dev.sh` installs are warning-free (npm install-scripts)

Your `./dev.sh` run printed npm 12's new warning: two packages'
install scripts were blocked because they weren't covered by
`allowScripts`. **Were they safe to ignore?** The app ran, but
the two scripts do real work: **esbuild's** postinstall links
its platform binary (it happened to work via the optional
dependency), and **puppeteer's** postinstall downloads the
Chromium the test suites drive. Ignoring the warning left
both to luck.

- `frontend/package.json` now carries
  `"allowScripts": { "esbuild": true, "puppeteer": true }` —
  npm's supported approval mechanism, name-only so it survives
  version bumps. Both scripts are the packages' own documented
  installers (binary link + browser download); approving them
  is what every pre-npm-12 install did implicitly.
- `dev.sh` additionally heals an install that was made
  *before* the approval existed: if the npm install-scripts
  regime is present, it runs `npm rebuild esbuild puppeteer`
  so blocked scripts actually execute. On older npm (no
  regime) the step is skipped.
- Verified with a real npm 12 in a temp directory: a fresh
  install prints **no** install-scripts warnings, esbuild
  builds, and puppeteer's Chromium downloads (the suites
  launch it).

## Verification

- `cargo build` + `cargo test`: **zero warnings**, 305 tests
  passed (new: saved-command reorder descriptions).
- Frontend build + `tsc --noEmit` clean; check-icons OK;
  i18n catalog 2,339 keys, en/ja parity.
- New suites: `v050-node-url-required` (23 checks, your exact
  repro), `v050-remoteshell-saved-list` (41 checks: real-mouse
  drag + undo, edit/clone/delete/filter, backup→restore
  round-trip, History description), `v050-history-backups`
  (31 checks: redirect, unified layout, Manage buttons,
  manual-backup row, delete+undo, History restore, ZIP
  round-trip, old bookmarks, editor gate).
- **Full restore matrix re-run** (your "100%" instruction):
  `restore-matrix`, `restore-browser`,
  `v049-restore-video-browser`, `backup-now` (updated for the
  unified landing), `history-descriptions`,
  `history-diff-highlight`, `history-live-browser` — all
  green.
- All 165 frontend suites green (see the delivery report for
  the run details). Visual siting is headless-Chromium
  verified through the real UI; your eye-check list is in
  TODO.md.


