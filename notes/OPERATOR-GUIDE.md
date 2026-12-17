
# Operator Guide — day-to-day use of admindash4 (v0.0.38)

For the person *using* the dashboard, not developing it. For
installing, deploying and fixing it, see RUNBOOK.md. For the
security/AD setup, see SYSTEM-ADMINISTRATOR.md and
WINDOWS-ACTIVE-DIRECTORY.md.

## 1. Getting in

- Open the dashboard URL (dev: `http://localhost:9999`; Docker:
  port 8080 by default). Much of it — home, board reading, the
  Bookmarks tree — is visible without logging in.
- Click the user icon (or press `\` — on a Japanese keyboard the
  `¥` key counts) to open the login modal. Roles: **user** (own
  bookmarks, prefs, posting where allowed), **editor** (plus tree /
  content editing), **admin** (plus Manage, users, backups, resets).
- If your site runs the SSO proxy, a listed Windows user is logged
  in automatically as a plain user — no password, and no editor
  powers. `GET /auth/whoami` (or the account panel) tells you which
  one you are.
- The account panel ("Logged in as …") closes itself on page load
  and on logout — if it looks stale, reload.

## 2. The shell

- **Nav position** is a site setting (left sidebar or top bar), and
  can differ for logged-in users. Your **theme** pick is remembered
  per user (cookie + server prefs) unless the site disables saved
  themes, in which case the OS setting wins.
- **Search** is the big box on home / in the nav. It searches
  exactly what the navbar shows for your login state (see
  ADMIN-BOOKMARKS.md §5). Since v0.0.40 the optional "Searching:
  …" scope label sits UNDER the box and is hidden unless an
  admin enables it in Manage → Site settings ("Show the
  'Searching:' scope label…"); it never covers the results.
  Multi-word searches must match all words; `#tag` searches tags.
  Hovering a result (logged in, with edit rights) shows a **pencil**
  that opens that item's editor; saving refreshes the open results.
- **Hover icons in the navbar:** only **✎ pencil** (edit — delete
  lives inside that modal) and **+ plus** (add: inside a folder,
  after a link, or at the tree root, as the modal states).
- **Drag in the navbar:** drag a Bookmarks/Administrative row by
  its padding — a blue line shows before/after, the middle of a
  folder highlights for drop-into, Alt-drag clones, and a confirm
  modal names the move before it happens. My Bookmarks rows drag
  within their own list only. After any navbar change the nav
  keeps your scroll position and open folders, scrolls the
  changed item to the center, and flashes it briefly (v0.0.40).
- **Undo:** EVERY edit shows an **Undo** toast for ~20 seconds —
  adds, edits, clones, drags, deletes, and (since v0.0.40) Manage
  saves too (site settings, Pages & sections, shortcuts, users).
  Clicking Undo always asks "are you sure?" first, naming the
  change. The deliberate exceptions are the Manage resets (they
  take a full backup first — restore that instead), the shortcut
  reset, and tag renames; Manage → History (whole-file snapshots
  with plain-language descriptions) is the backstop for those.
  The History page refreshes itself in place when you change
  something from the navbar while sitting on it.

## 3. The pages

### Home (`/`)
Search plus the panels an admin enabled in Manage → Page &
sections, in that section's order (your own dragged order, if you
set one, wins for you): Message Board, Widgets, Links, Button
Board, DNS/DHCP Cleaner status card.

### Message Board (`/board`, home panel `/panels/board`)
- Reading, filtering (`?q=` matches title/content) and the Excel
  export (`/panels/board/export.xlsx` — text + HTML columns, images
  embedded) are public. Writing has **two modes only**
  (v0.0.75): Message Board **read/write** in Manage → Role
  access = full board admin (post, edit/delete ANY post, pin,
  protect, clone, drag — sas/editor by default); **read-only**
  (and logged out) = view only, writes refused.
- Posts can be pinned (sort first), protected (deleting a
  protected post asks twice), cloned (asks first), and dragged
  to reorder (asks "Put 'X' above 'Y'?" first).
- Page size defaults to 20 (5/10/20/50/100/200/300/All).
- Attachments: images inline; files up to the server limit — the
  editor refuses files over 50 MB *before* uploading. Max **5 file
  attachments per post**. Deleting a post deletes its orphaned
  upload files; clones share files safely.

### Kanban (`/kanban`)
- **Multiple boards** since v0.0.37: tabs in the subnav switch
  boards; **New / Rename / Clone / Delete board** are in the subnav
  area. Each board has its own columns and cards — a card on board
  2 never appears on board 1. Board delete is undoable (toast).
  Since v0.0.41 the subnav floats (sticky) like the other apps',
  the rename dialogs pre-select the whole name (just type to
  replace it), and the LAST board can be deleted too — the page
  then shows a "No boards yet" empty state with the New board
  form as the way back.
- Columns and cards drag to reorder/move; cards have rich-text
  contents (the shared editor), a color, tags, due date, assignee
  and attachments. Column colors tint the header; card colors
  tint the left border.

### Widgets (`/widgets`, home panel `/panels/widgets`)
- A widget is a small HTML/CSS/JS snippet that runs in a sandboxed
  iframe; launching from the list, a nav item (`widget_id`), or the
  home panel all run the same code. Its console output is captured
  into the widget history (newest 500 kept).
- Widgets can be **login-only** (hidden from anonymous lists, nav
  and search; launching one logged-out 404s), **pinned**,
  **protected** (admin-only management), cloned (asks first) and
  drag-reordered — board parity.

### CopyPasta (`/copypasta`)
- Shared notes/snippets/files: create, favorite, protect,
  duplicate, delete (all undoable), remove-all, expiry cleanup.
- Open pages update **live** (SSE) when anyone changes something.
- File items download from `/copypasta/files/{id}`; the disk-usage
  readout comes from `/api/copypasta/disk`.

### Links (`/links`)
The card view of the bookmark trees (`in_cards` nodes), with a
hide/show toggle that also exists as the home Links panel.

### Button Board (`/buttonboard`)
The two trees as big tiles — same data as the navbar (see
ADMIN-BOOKMARKS.md §6). Extras: **Autosort** toggle (display sort;
drag disabled while on), tile drag (same `/admin/nodes/{id}/drag`
endpoint as the navbar), and the **Tag Editor**
(`/buttonboard/tags`) for renaming/deleting/adding tags across
both trees at once.

### RemoteShell (`/remoteshell`)
Run commands on saved hosts. Full model in REMOTESHELL-MODEL.md.
Operator essentials: passwords are typed per run and never saved;
`bash` means *this server*, not the host you named; every run lands
in the 50-entry job history.

### DNS/DHCP Cleaner (`/dns-dhcp-cleaner`)
Admin tool, off by default (Manage → Site settings → AD/DNS
tools). Work top-to-bottom: Step 0 Connect → Fetch DNS/DHCP →
steps. Only step 3 writes anything, and only after dry-run +
typed-scope confirm + backup checkbox. Full guide:
DNS-DHCP-CLEANER.md.

### Help (`/help`)
The in-app shortcut and feature help — the authoritative list of
keyboard shortcuts (they are also data: admins can edit the
shortcut table in Manage).

## 4. Manage (`/manage` → `/admin/tree`)

The Manage page's sections (its left subnav is "On this page"):

- **Tree editor** — edit Bookmarks / Administrative (tab per tree,
  `?tree=admin`), plus cloned trees: rename, clone, delete
  (built-ins rename only). Node editor: title, URL, icon picker,
  tags (autocomplete), keywords, comments, secret, new-window /
  in-navbar / in-cards, launch-widget, JS-item code fields, the
  manual "New!" flag (72 h / 1 week / 2 weeks).
- **Site settings** — title, favicon, search placeholder + history
  limit, search match toggles (label/URL/tags — at least one must
  stay on), search scopes, navbar position (visitors / logged-in),
  AD/DNS master switch, autosort.
- **Page & sections** (apps) — per app: ONE visibility grid
  (since v0.0.45): rows are the place (Homepage / Navbar),
  columns the audience (Logged out / Logged in) — tick exactly
  where each app appears and for whom. All four boxes off means
  the app appears nowhere: its URL stops working for everyone,
  it drops out of search, and admins see its navbar row grayed
  out (any box on = normal color) so it can be found and
  switched back on. The same grid lives in the navbar's eye
  button on each app row — one control, two places, same
  settings. **Drag rows by the row body** (not just the grip) to
  reorder; the order is written on Save and drives the homepage
  and navbar. Hiding ButtonBoard here is how you hide it
  everywhere (each visitor also has a per-browser "Button
  Board" toggle in the navbar that shows/hides its homepage
  section for their browser only — it never changes these
  settings).
- **Users** — create/edit/delete local users and roles; renaming a
  user keeps their live sessions working under the new name.
- **Shortcuts** — the keyboard-shortcut table (`/admin/shortcuts`),
  with a reset-to-defaults (no undo toast — history is the way
  back).
- **Active Directory** (`/admin/ad`) — domain + service account,
  cleaner switch, connection test (DNS + TCP 389/636 only — this
  app does not speak LDAP; see WINDOWS-ACTIVE-DIRECTORY.md).
- **Backups** (`/admin/backups`) — Backup now (the button lives
  here AND in Manage → Backup; both land back on this page with
  the new backup highlighted), download, restore, delete
  (deleting a backup is itself undoable). A restore snapshots
  the current state first. Since v0.0.42 the backup is complete
  by construction: every page's data — including the trash/undo
  entries — lives in the one `admindash4.json` the backup
  copies (only uploaded file *bytes* live outside it).
- **History** (`/admin/history`) — whole-file snapshots taken
  before every mutation (50 kept). Restoring one reverts
  *everything* since that moment. The system-backup rows work
  the same way since v0.0.41: each backup holds the state
  from BEFORE the change its description names, so
  **Restore folder undoes that change**. (Before v0.0.41 the
  backup was taken after the change, and restoring it put
  the change back — the bug behind the "restore does
  nothing" report.) A restore also leaves its own described
  entry ("Restored the state saved in …"), whose backup
  holds the pre-restore state — restoring THAT undoes the
  restore. Changed lines in each row's diff are highlighted
  light yellow.
- **Disk** — the data-directory usage fragment (`/admin/disk`).

### The three resets (Manage → Reset, the LAST section)

Each asks **twice**, takes a **full system backup first** (if the
backup fails, nothing is reset), and reloads the page:

1. **Reset to seed** — trees (and seeded content) back to the
   shipped seed.
2. **Erase seeded examples** — removes seed content marked with the
   `#example` tag; keeps everything you created.
3. **Reset to empty trees** — both trees emptied.

The backup each one takes is its undo path: Manage → Backups →
Restore.

## 5. Housekeeping habits

- Take a **Backup now** before big tree edits, imports, or a
  cleaner step-3 session. Backups are cheap (the dataset is one
  small JSON file) and keep 100 deep automatically.
- After an import (see `notes/importing/IMPORTING.md`), check the
  counts the script printed against Manage.
- Watch the server log's `[backup]` / `[store]` lines after a
  restore; the Manage history page shows what changed (minidiff).

## Where to look in the code

| Surface | File |
|---|---|
| Home + panels | `backend/src/pages.rs`, `backend/src/panels/mod.rs` |
| Board / Kanban / Widgets / CopyPasta | `backend/src/apps/{board,kanban,widgets,copypasta}/mod.rs` |
| Manage | `backend/src/admin.rs`, `frontend/src/pages/manage.ts` |
| Shell, nav, account panel | `backend/src/layout.rs`, `frontend/src/app.ts` |


