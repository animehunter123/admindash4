# TODO — admindash4 (v0.0.36)

Concrete follow-ups. Check items off only when the work is done
and verified as described — not when it merely looks done.

## 0j. v0.0.36 — Lock's test list for this round

- [ ] Greyed cleaner checkbox toast: on Manage, tick "Enable
  Active Directory / DNS tools" but do NOT save — scroll down
  to the cleaner row and click a greyed checkbox: the toast
  says `Save “Enable Active Directory / DNS tools” first, then
  you can turn the cleaner on.` Untick the master and click
  again: the toast says `Turn on “Enable Active Directory /
  DNS tools” in Site settings first, then you can turn the
  cleaner on.` Save the master, reload — the boxes work and
  clicking one shows no toast.
- [ ] Assets repair: delete `frontend/static/icons/*.svg`, run
  `./dev.sh` — it prints the "asset check failed — running
  scripts/download-assets.sh to repair" line, downloads 186/186
  with 0 failed, and the server boots with the icons back on
  the Manage page. Run `./dev.sh` again with everything present
  — no download, straight to the server. (The `bike` icon is
  back: Lucide renamed it to `person-cycling` upstream — same
  bicycle, redrawn. The old warning was safe to ignore because
  the kept 186-symbol sprite still had it.)
- [ ] CopyPasta subnav, one row: open /copypasta — the subnav
  has no size/disk/live text; the instructions paragraph below
  it shows "Total Size: …", "Disk: … available on …" and "Live
  updates on", all live (add a note — Total Size grows). The
  subnav is one row at desktop width.
- [ ] Bookmarks pencil, left navbar: log in as admin, drag the
  left sidebar wider, hover the top-level "Bookmarks" row — its
  pencil sits at the same right spot as the "Administrative"
  pencil and the child-item pencils. (At the default narrow
  width they already coincided, so widen it to see the fix.)
- [ ] Pages and sections order: on a FRESH install, Manage >
  Pages and sections lists ButtonBoard first. On your own
  install your saved order is untouched — drag it around and
  save, and the new order sticks after reload.
- [ ] ButtonBoard secrets red: open /buttonboard logged in —
  every shown secret is red, in both light and dark themes.
  Logged out you still see only the 🔑 key icon, never the
  secret.
- [ ] Home ButtonBoard full board: with "Open full board by
  default" on (Manage → Site settings, on by default), the home
  page shows the whole board at once — no click, no "Show all"
  — and the buttons are in the same order as the navbar shows
  them. Uncheck the setting — home goes back to the 12/6 subset
  with the closed "Show all (N more)".
- [ ] Toggles stick: logged OUT, on home turn single-line off,
  set 50 per page, sort oldest, refresh — all three still
  applied. Logged IN, set single-line off + 10 per page,
  refresh — still applied (server prefs). Same set → refresh
  check for the Widgets search, the Kanban search, the
  RemoteShell #tag filter, and the CopyPasta Files filter.
- [ ] Cleaner login redirect: logged OUT, open
  `/dns-dhcp-cleaner` — home with the "requires a login" toast
  and the login modal. Logged out, open
  `/somepagatdoesntexist` — home, no toast, no modal. (Even
  with the cleaner ticked for the homepage in Manage, an
  anonymous visitor must never see the page.) `curl
  /api/nonexistent` → 404; `curl /static/nonexistent.svg` →
  404.

## 0i. v0.0.35 — Lock's test list for this round

NOTE: Lock's message asked for "v0.0.34-full" again, but
v0.0.34 was already delivered — this round is v0.0.35.

- [ ] CopyPasta subnav, one row: open /copypasta at a normal
  desktop width — the subnav is a single row (title + filter
  on the left; help, trash, magnifier, view, Copy Recent,
  New Item on the right). Click the magnifier (right after
  the trash icon) — a search panel drops down over the list
  below (the list does not move) and the input is focused;
  type a word from a note title — the list filters, the
  count shows "N of M items". Press Enter — it jumps to the
  first match. Press Esc — the panel closes, the list is
  whole again. Click outside the panel — it closes too.
- [ ] RemoteShell tag filter, toggle + Enter: open
  /remoteshell, type "win" in "Filter by #tag…" — the
  suggestion `#Windows` appears; click it once — the filter
  shows `#Windows` and only windows-tagged items remain;
  click `#Windows` in the suggestions again — the filter
  clears and the full list returns. Type "win" again and
  press Enter — the dropdown closes and the page scrolls to
  the first matching result. Adding a tag to a saved command
  (the dialog's Tags field) still ADDS on click — picking
  the same tag twice there never removes it.
- [ ] Cleaner AD box unchecked by default: on a FRESH
  install (or a data file that never saved credentials),
  open /dns-dhcp-cleaner Step 0 · Connect — "Use the AD
  service account from /admin/ad" is UNCHECKED, and so is
  the same box on Settings. NOTE: if your own
  data/admindash4.json already saved the box checked, it
  STAYS checked — the change is the default for new
  installs only, never a rewrite of a saved choice. With
  the box unchecked and no username/password typed, Test
  DNS must say "Username is empty — enter it in
  Step 0 · Connect", not fail silently. Check the box and
  Test must use the AD service account from /admin/ad.

## 0h. v0.0.34 — Lock's test list for this round

- [ ] Favicon in Brave: open the dashboard in your everyday
  Brave — no cache clearing, no `/favicon.ico` visit. The tab
  should show the indigo dashboard icon (rounded square, two
  panels + amber dot), the same mark as the navbar brand. If
  it still does not, report the Brave version
  (`brave://version`) and whether a private window shows it.
  Check `data/admindash4.json`: `site.favicon_url` should read
  `"/static/favicon.png"` and `schema_version` should be `22`;
  the server log should show
  `[migrate] schema v21 -> v22 (1 step(s) applied)` on first
  boot.
- [ ] Ping with ~400 DNS records + dead hosts: run step 1 — it
  must complete (no 15-second kill), walking through batches
  of 25 with progress, and the only findings the genuinely
  dead hosts. If a batch ever fails, the error names the batch
  and tells you to re-run step 1 for the remainder only.
- [ ] Phase 1 / Phase 2 Excel: before any step, the Phase 1
  button pulses amber ("★ Save this first") in the page AND
  in the floating "On this page:" navbar — download it and
  the pulse stops. Phase 2 is disabled (greyed, not hidden)
  until a step has run. Run only steps 1, 2, 4 — Phase 2
  enables and says "Covers steps 1, 2, 4"; download it and
  open it in Excel/LibreOffice: Summary first, then only the
  Step 1 + Step 2 + Step 4 sheets, each row with hostname,
  IP, MAC, record type, zone/scope, current value, what is
  wrong, the exact value to create/fix, and Reviewed. Re-run
  step 1 — Phase 2 pulses again ("★ New results") and the
  re-download reflects the new run. Run-all — Phase 2 covers
  all 10 steps.
- [ ] Suggestions Excel colours: in the downloaded file the
  action cells are coloured — red = delete, green = create,
  blue = fix, amber = review manually — headers dark blue,
  rows banded, header frozen, filters on. Pick a row and
  Ctrl-F its hostname or IP in the Windows DNS/DHCP GUI —
  you should find the record straight away.
- [ ] Manage AD checkbox: on the cleaner Settings page, "Use
  the AD service account from /admin/ad" sits on
  ONE line with its checkbox, in both places (Step 0 Connect
  and Settings).
- [ ] Backup wording: step 3's banner says "TAKE A BACKUP OF
  ALL DOMAIN CONTROLLERS FIRST — a snapshot where your
  platform has one (a VMware snapshot, a Proxmox snapshot,
  or a full backup on a physical server)".
- [ ] CopyPasta new note: open New note — the cursor is in
  the Contents field (not Title); type a note, Ctrl+Enter
  saves it. New file rename still focuses Title.
- [ ] Widgets `n`: on `/widgets`, press `n` — the New Widget
  form opens with Title focused. On the board page `n` still
  opens a new post; on Kanban `n` still opens a new card.
- [ ] Searches: on `/kanban`, type in the search box — only
  matching cards show ("N of M cards"); Enter jumps to the
  first match and opens it. On `/widgets`, the search box
  filters the widget rows; Enter opens the first match's
  workbench. On `/copypasta`, click the magnifier icon — a
  search row appears; type, Enter jumps to the first match.
  Esc clears each one. `/` still opens the global search
  everywhere.
- [ ] Tag autocomplete: on `/remoteshell`, click "filter by
  tags" — the tag list appears; type and it narrows; pick one
  and the filter applies. Same on a Kanban card's Tags field,
  a Manage node form's Tags, a My Bookmarks Tags field, and
  the ButtonBoard Tag Editor. Free text still works when
  nothing matches.
- [ ] Links: logged in as admin, open `/links` — the sentence
  "Links are not shown in the navbar to visitors right now…"
  appears exactly ONCE, after the "Links" heading.
- [ ] My Bookmarks: fresh install, My Bookmarks is empty (no
  admindash3, no cp/). Add a bookmark — it still works.
- [ ] Admin tree: log in as admin, load home — the
  Administrative tree in the navbar is CLOSED; Bookmarks is
  still open. Click Administrative — it expands; reload — it
  stays open (your choice is remembered).

## 0g. v0.0.33 — Lock's test list for this round

- [ ] Favicon: restart normally (`./dev.sh` — no manual steps).
  Open the dashboard in a **fresh browser profile**: the tab
  shows the indigo dashboard icon (rounded square, two panels
  + amber dot), the same mark as the navbar brand. In your
  everyday browser, if the tab still shows nothing (or the old
  house outline), visit `http://<server>/favicon.ico` once,
  then hard-refresh (`Ctrl+F5` / `Cmd+Shift+R`) — browsers cache
  favicons, including a cached "no icon here". Check
  `data/admindash4.json`: `site.favicon_url` should read
  `"/static/favicon.ico"` and `schema_version` should be `21`;
  the server log should show
  `[migrate] schema v20 -> v21 (1 step(s) applied)` on first
  boot.
- [ ] Run-all spinners: run all — every running step shows a
  visibly **rotating ring** and the progress bar fills with
  "Batch step N of 9 running — … · N%", ending "Run-all done
  — 9 of 9 batch steps finished." Turn reduced motion on (OS
  setting): the rings **pulse** instead of rotating and the bar
  + text still show progress. Report whether your machine has
  reduced motion on.
- [ ] Ping with ~400 DNS records: run step 1 — it must complete
  (no "The command line is too long"), the status line walking
  through "ping batch N of 8 · …/400 records", and the only
  finding the genuinely dead host.
- [ ] Excel highlight + suggestions: Test DNS + Test DHCP (both
  pass), Save, Fetch DNS + Fetch DHCP — the "Download Excel
  backup (.xlsx)" button must pulse amber with the "★ Save this
  first" badge; download it and the pulse stops. Run all steps
  (or any single step with findings) — a "Download Suggestions
  (.xlsx)" button appears; download it and open it in
  Excel/LibreOffice: Summary first, then one sheet per step
  with findings, each row with a reason, a suggested action
  and Reviewed `no`. Mark a finding reviewed on the page and
  re-download: that row says `yes`.
- [ ] CopyPasta green glow is now 1 second: create a note, press
  `c` — the note glows GREEN for 1 second (was 5s), with the
  toast. Same with a card clicked first and with the copy
  button.
- [ ] RemoteShell spacing: open `/remoteshell`, expand
  "Commands & scripts" — every row reads e.g.
  `ls ssh-key · command`, `hostname powershell-winrm ·
  command`; Saved hosts rows read with spaces too.
- [ ] Autofocus: log in as admin, click "+ New post" — the
  cursor is in **Title** (Author already says `admin`), type
  straight away. Open each "New …" thing (New widget, New
  kanban card, New CopyPasta note, Add item, Add user…) — the
  cursor is in the first field (Title / Label / Name /
  Username) everywhere, with nothing to click first.
- [ ] Kanban `n`: on `/kanban`, press `n` — the New card modal
  opens for the first column. Delete all columns, press `n` —
  one "To do" column appears and the New card modal opens for
  it. Type `n` inside a card's Contents: it just types `n`.

## 0f. v0.0.32 — Lock's test list for this round

- [ ] CopyPasta green glow: create a note (New Item → type →
  Save), then press `c` with nothing selected — the note you
  just created must glow GREEN (ring + halo + green tint) for
  5 seconds, with the "Most recent text card copied to
  clipboard" toast alongside. Same with a card clicked first
  (the SELECTED card glows) and with a card's copy button.
  Favourite a card, then copy it: green glow on the gold card.
  If your OS has "reduce motion" on, the glow must still show
  (static green for 5 s) — that setting used to give
  toast-only. Report whether your machine has reduced motion
  on, and whether the glow reads clearly by eye.
- [ ] Fetch DNS against the real server: the status line must
  show per-zone counts for EVERY forward zone on the server
  (e.g. "13 A records (example.local: 8, other.local: 3,
  branch.local: 2)"), and no zone may be silently 0. If a
  configured zone1/zone2 name does not exist on the server,
  the fetch must say so in plain words. Check the counts
  against the DNS console.
- [ ] Step spinners: run one step at a time — only that step's
  row spins until it finishes. Run all — every runnable step
  spins. A failing step must clear its spinner and show the
  error (no stuck spinner).
- [ ] Excel backup: click "Download Excel backup (.xlsx)" next
  to the Fetch buttons — open it in Excel/LibreOffice and
  check the five sheets (DNS A, DNS PTR, DHCP reservations,
  DHCP leases, Summary) and that the row counts match the
  fetch. Then run a step-3 dry-run and confirm: the confirm
  must stay blocked until you have downloaded the Excel
  backup. (The harness only parsed the file as a zip — a real
  Excel open is still yours to confirm.)
- [ ] Exercises: pick one exercise from a new subfolder
  (e.g. `notes/exercises/rust-basic/exercise53/`) and do it
  end to end; check the README's old-path map resolves the
  exercise you remember by its old flat path.

## 0. v0.0.27 — Lock's test list for this round

These are the v0.0.27 features. Each one was documented from the
brief for this round; work through them in the browser, in order,
and tick them only when the check passes by hand.

### 0b. v0.0.28 — DNS/DHCP Cleaner test steps (Lock's — live AD)

These run against the real Windows box; the VM has no Windows
box, so only the fake-WinRM harness (`dnsdhcp-cleaner.test.mjs`
32/32) ran here. **Backup first: take a backup of every domain
controller — a snapshot where your platform has one (a VMware
snapshot, a Proxmox snapshot, or a full backup on a physical
server) — (and a DHCP export) before step 3 or step 11's
re-import.** Steps 1, 2 and 4–10 only read, so they are safe to
run any time.

- [ ] Settings: fill in the real domain, sites, DNS/DHCP
  servers, scopes and scan ranges (they ship as placeholders:
  example.local, dc01.example.local, dhcp01.example.local,
  10.0.0.0/16). Keep "Use the AD service account from
  /admin/ad" on, or set the override username/password.
- [ ] Test connection: click "Test connection" on each DNS and
  DHCP server — each must answer OK before you run a step.
- [ ] Step 1 (read-only): run it; the dead list should match
  what you expect — a known-dead host appears, a known-live
  host does not.
- [ ] Steps 4–10 (read-only): run each and eyeball the findings
  against the DNS/DHCP consoles (stale reservations, unreserved
  active leases, inactive reservations, duplicate A, duplicate
  PTR, A↔PTR mismatches incl. a single wrong PTR, orphan PTRs).
- [ ] Step-3 dry-run: run it and check EVERY planned row (IP,
  hostname, MAC, scope, failover target) before confirming.
  Confirm only with a snapshot in place: type the scope, check
  the backup box, and watch the per-item results + the single
  failover replication at the end.
- [ ] Run history: check the page's Run history (and the server
  log lines starting `[cleaner]`) after each run; mark findings
  reviewed as you work through a list.
- [ ] Gates: log out and check `/dns-dhcp-cleaner` 404s; turn
  off the AD switch on `/admin/ad` and check the 404 names the
  AD setting; turn off the cleaner's own switch and check the
  404 names its own settings; turn both back on.
- [ ] Report back: which step, what you expected, what you got,
  and the run-history entry.

### 0a. v0.0.28 — single-JSON merge test steps

- [ ] Upgrade with history: start from a v0.0.27 install that has
  a `data/widget-history.json` with entries. Boot the new build.
  Check `data/admindash4.json` has schema 16, a `widget_history`
  section holding those entries newest-first, and a `backup_meta`
  section — and `data/widget-history.json` is still there,
  byte-identical (compare it with a copy you made before the boot).
- [ ] Widget activity: launch a widget and run it so console lines
  appear. Check the entries land in `admindash4.json` (not in a
  new `widget-history.json` — no such file may be created) and
  that `data/backups/` gains NO new folder for those writes
  (count the folders before and after). Then make a normal edit
  (e.g. rename a bookmark) and check exactly one new backup
  folder appears.
- [ ] History panel: as admin, open `/widgets` and the home page.
  The "Recent widget activity" panel must show the last 100
  events, including the ones imported from the old file.
- [ ] Backup now: Manage → "Backup now". Check the new backup
  folder's `manifest.json` lists ONLY `admindash4.json`, and
  `admindash4.json`'s `backup_meta.last_snapshot_stamp` names
  that folder.
- [ ] Restore round-trip: note the backup's `admindash4.json`
  sha256, make a change, restore that backup from Manage →
  Backups, and check the live file's sha256 matches the backup's
  again and the history panel still shows the pre-restore entries.
- [ ] Old backup: restore a v0.0.27 backup ZIP/folder (its manifest
  lists `admindash4.json` + `widget-history.json`). Check the
  history entries come back in the panel, newest-first, and the
  NEXT backup's manifest lists only `admindash4.json` (the old
  file is not re-included).
- [ ] Schema: Manage → Backups, restore a ZIP backup via the
  backend path and check the data comes back; schema must be
  v16 after the round-trip.

### 0b. v0.0.28 — collapsed sidebar test steps

- [ ] Collapsed rail, desktop: log in, left mode, desktop width.
  Expand Bookmarks (it starts open). Click the collapse chevron
  in the sidebar head. The rail must show only icons — NO user
  box at the bottom, NO bookmark items, just one header icon per
  tree (Bookmarks, Administrative, My Bookmarks, any clones), all
  on one vertical line.
- [ ] Un-collapse: click the chevron again. Bookmarks must still
  be expanded with the same items, and the sidebar must be
  scrolled to where it was before you collapsed it.
- [ ] Reload while collapsed: collapse, press F5. The rail must
  still be collapsed (not silently expanded) and the user box
  still gone. Un-collapse: the scroll position must come back.
- [ ] Rename a tree (pencil), reload: its open/closed state must
  survive the rename (the state is now stored by tree id, not by
  its label).
- [ ] Mobile, logged out (390px wide): the Login button must be
  in the rail and open the login modal when tapped.
- [ ] Mobile, logged in (390px wide): the user chip must be gone
  from the rail, but the tree lists must still be there — tap a
  tree header and its list must open/close.

- [ ] Search return: type `a` in the home search, press ↓ to
  select a result, press Enter (opens a new tab), go back. The
  listbox must still be open with `a` in the box. Now press F5
  — no, first check WITHOUT F5: the typed text must already be
  fully re-highlighted (like Ctrl+A), so typing replaces it.
- [ ] MessageBoard drag: drag a post onto another post above and
  below it, several times in different places. Every drop must
  land where you dropped it. Repeat on the widget board and the
  ButtonBoard — the drag audit covered all three.
- [ ] Edit Items Move: open Edit Items on a bookmark, use the
  Move button to move it to another folder (Bookmarks, nav,
  ButtonBoard). Check it lands there and the tree editor agrees.
- [ ] ButtonBoard default: Manage has "Open full Board by default"
  — check it is enabled by default and `/buttonboard` shows all
  buttons without needing Expand.
- [ ] ButtonBoard metadata: open `/buttonboard`, click a button
  title. The modal must show Title, URL, Comments and secrets
  (secrets only when logged in), styled like the navbar entries,
  nested rows included. Drag the modal by its title and resize
  it vertically and horizontally.
- [ ] ButtonBoard search: log in, go to `/buttonboard`, check the
  search box is in the navbar there (not only on the home page).
- [ ] "New!" flag: flag a bookmark URL as New with each duration
  (72 hours, 1 week, 2 weeks) and check the tiny "new" icon shows
  in the navbar and on the ButtonBoard. Edit the same URL without
  touching the flag and check it does NOT become flagged. (Expiry
  itself needs a clock check — note the date you set it.)
- [ ] Tree rename/clone: rename "Bookmarks" with its pencil icon
  and in Manage; clone the whole tree and check a "Bookmarks2"
  tree appears in Manage → Trees. Rename "Administrative" too.
- [ ] My Bookmarks as a tree: check My Bookmarks appears in Manage
  as a tree like Bookmarks and Administrative, and in the nav in
  BOTH top mode and left mode with the same alignment/styling
  (no odd gaps between items as you add more).
- [ ] Tree drag: in Manage → Trees, drag an item to another
  section — check the landing indicator and the "are you sure
  you want to move this item?" modal.
- [ ] Sandbox modal: open a widget's "Render view in sandbox
  iframe..." (the renamed "Run in sandbox..."). Check Preview
  and Console are at the top. Logged OUT: only Preview and
  Console show. Logged IN: all tabs show.
- [ ] Cleanup filter: filter `#example` in a tree view — the seed
  rows must be selected. Delete them from the confirm modal and
  check they are gone (and that nothing else was deleted).
- [ ] Left nav memory: in left mode, collapse the sidebar with the
  chevron, collapse/expand Bookmarks and Administrative, reload.
  The collapsed state and the expanded states must be restored.
  Drag the left navbar wider from its right edge.
- [ ] Widget modal: check the "Only show when logged in" checkbox
  is aligned with its label; check a login-only widget is hidden
  from visitors and shows as Disabled to an admin.
- [ ] Top-nav pencil: in top mode, click the pencil on a subitem
  (e.g. "Dioxus Framework") in the BOOKMARKS and ADMIN dropdowns
  — the Edit item modal must open, not pin the item. Left mode
  must still work.
- [ ] Modals: press Escape with several modals open (including the
  logout modal and the widget modal, both nav modes) — every
  modal must close. Click outside a modal with unsaved changes —
  check the discard confirm appears and names what changed
  (including on Manage).
- [ ] "Searching: Administrative" overlap: log in as admin in top
  mode, set scope to Administrative, check the label never
  overlaps the search box.
- [ ] Backup restore: Manage → Backups, restore a ZIP backup via
  the backend path and check the data comes back; schema must be
  v19 after the round-trip.
- [ ] Widget launcher wording: the widget card button reads
  "▶ Open Widger Launcher" (Lock's spelling) and opens the
  JavaScript button modal directly, skipping the launch
  confirmation modal.
- [ ] (Carried over) Two-computer SSE test: paste a card on one
  computer and check it appears on the other without a reload,
  then press `c` there to copy it. Upload progress by hand,
  Ctrl+Enter Ready→Done by hand, star gold by eye in both
  themes, flyout pinning with a real mouse, card header at
  ~320px, widget alert popup on a real click, RemoteShell
  wizard/dialogs by hand, Manage search + floating bar by hand,
  flyout delay felt by hand, modal drag with a real pointer,
  physical CopyPasta keys + real-clipboard paste, WinRM on a real
  Windows box, Docker build, nginx CNAMEs, AD login.

### 0c. v0.0.29 — Lock's test list for this round

Work through these by hand, in order. Tick only when the check
passes. Report back per step (which step, what you expected,
what you got) so a failure can be reproduced from your report.

- [ ] AD/DNS hidden by default: on a fresh v0.0.29 install, log
  in as admin — `/admin/ad` and `/dns-dhcp-cleaner` must be
  hidden (no nav item, visiting the URL redirects home with a
  toast naming the blocker). Manage → Site settings → turn on
  "Active Directory / DNS tools" — both pages appear. Turn it
  off again — both hide again. (JSON-only: set
  `"ad_tools_enabled": true` under `"ad"` in
  `data/admindash4.json` and restart — same result.)
- [ ] Hidden-app redirect: log out, then visit `/remoteshell`
  directly — you must land on home with the toast "You tried to
  access RemoteShell, but it requires a login" AND the login
  modal open. Log in as admin, turn the AD master flag OFF, then
  visit `/dns-dhcp-cleaner` — the toast must say it is disabled
  and name the switch, and the login modal must NOT open (you
  are already logged in).
- [ ] ¥ key (Japanese Mac keyboard): logged out, press ¥ — the
  login modal opens; press ¥ again — it closes. Click the empty
  search box and type ¥ as the first character — the login modal
  opens and the box stays empty. Type a literal ¥ in the middle
  of a MessageBoard post body — the ¥ must appear as text.
  Press `\` — it must still work exactly as before.
- [ ] Collapsed-rail login icon: left mode, collapse the sidebar
  with the chevron — a login icon must sit in the rail on the
  same straight line as the other icons (no second icon, no
  empty box). Click it — the login modal opens. Log in — the
  rail shows your avatar, not a login icon.
- [ ] ButtonBoard stale state: open `/buttonboard`, edit
  Virtualization (or Proxmox inside it), change its comment and
  secret, save — the new comment and secret must show at once,
  with NO F5. (This was the v0.0.29 §8 bug: the save worked but
  the row kept the old values until reload.)
- [ ] Reset to defaults: Manage → Reset. "Reset to #example
  seeded defaults" — the confirm modal must say a backup is
  taken first; after it, the trees/posts/widgets/tags are the
  fresh-install ones and your users/settings are untouched.
  "Empty trees" — all three trees empty, everything else
  untouched. Undo either one from History if you need to.
- [ ] Cleaner Step 0 flow (beginner flow): open
  `/dns-dhcp-cleaner` with an empty config — every step's Run
  button must be disabled WITH a reason ("needs fetched DNS",
  etc.). Fill in domain, admin test account, DC/DNS/DHCP
  servers and a subnet to ping — the mini-navbar (Step 0 ·
  Connect / Fetch data / Steps / Run history / Settings) must
  follow you down the page. Click "Test connection" per server,
  then Fetch DNS and Fetch DHCP — counts appear, and the steps
  unlock. Then run step 1 (read-only) and check the findings.
  Step 3 still needs a dry-run + typed scope + backup checkbox,
  and only with a snapshot in place.
- [ ] Migrator (optional, from a terminal): copy an old
  `admindash4.json` aside and run
  `backend/target/debug/admindash4-migrate <copy> --dry-run` —
  it must print each step (v11→v12 … →v18) and change nothing;
  run it without `--dry-run` and check the copy is at schema
  v18 with a `.bak-<timestamp>` next to it.
- [ ] (Carried over) Two-computer SSE test, Docker build, nginx
  CNAMEs, AD login, WinRM on a real Windows box, physical
  keyboard/mouse drags — see the list at the end of §0 above.

### 0d. v0.0.30 — Lock's test list for this round

Work through these by hand, in order. Tick only when the check
passes. Report back per step (which step, what you expected,
what you got) so a failure can be reproduced from your report.

- [ ] Backend log: start with `./dev.sh` and watch the terminal
  — you must see `[boot]`, `[migrate]` and `[http]` lines (e.g.
  `[http] GET / -> 200 OK in …`). Open a page, log in, log out
  — `[auth]` lines appear. `RUST_LOG=info ./dev.sh` must go
  quiet (no DEBUG lines). No password may ever appear in the
  log — check with `grep -i password` on the output.
- [ ] Cleaner navbar: on a fresh v0.0.30 install, log in as
  admin — the cleaner row in Manage → Pages & sections must
  have all three boxes OFF, and while the master flag is off
  the boxes are disabled with a note pointing at the Site
  settings switch. Turn on "Active Directory / DNS tools" —
  the boxes enable. Check "Shown on Navbar (with Logon)" — the
  cleaner link must appear in the LEFT nav AND the TOP nav;
  uncheck — gone from both. Check "Shown on Homepage" — a
  cleaner card appears on home.
- [ ] Cleaner Test button (the flow that was broken): open
  `/dns-dhcp-cleaner`, fill in domain, DNS, DHCP, subnet,
  username + password in Step 0 — do NOT save — and click
  **Test connection**. It must use what you typed (check the
  backend log: `[cleaner] test-connection … creds=draft form
  values (override)`). Clear the password and click Test — the
  error must name the field ("Password is empty — enter it in
  Step 0 · Connect") and stay in a red banner until you dismiss
  it with ×. Then save and test again — the log must say
  `creds=saved override` (or `saved AD service account`).
- [ ] Cleaner snapshot + backups: run step 3 (dry-run → type
  the scope → backup checkbox → confirm, snapshot in place) —
  two zip files must land in Downloads (before + after), the
  results must show "Snapshot taken …", and Run history must
  show the snapshot + both backup stamps on the step-3 run.
- [ ] Undo: delete a board post, a widget, a CopyPasta card, a
  kanban card, a tree node — each time an **Undo** toast must
  appear top-right with a draining bar; click Undo and the item
  comes back whole (same place, same data). Wait 20 s after a
  delete — the toast is gone and the item stays deleted. Delete
  twice quickly — two toasts stack.
- [ ] Protected delete: lock a CopyPasta card, a board post and
  a widget, then delete each — each must ask TWICE (normal
  confirm, then "Are you really sure? It was marked as
  protected."). Cancel at the second — the item survives. An
  unlocked item must ask only once.
- [ ] True clone: pin + protect a board post, Clone it — the
  copy must be pinned AND protected and sit at the top. Star +
  lock a CopyPasta note, Duplicate it — the copy keeps the star
  and the lock.
- [ ] CopyPasta open-in-new-tab: make a note whose whole
  content is `google.com`, click its open-in-new icon — a new
  tab must open at `https://google.com/`. Make a note `hello
  world` — clicking its icon must show a toast ("not a URL")
  and open no tab. Press `c` on a card — that card gets a soft
  tint for ~2.5 s; a favourited card keeps its gold edge.
- [ ] RemoteShell Ctrl+Enter: type host `localhost`, method
  `bash`, command `echo hi`, press Ctrl+Enter — a modal must
  ask "Are you sure you want to run "echo hi" on localhost?";
  Cancel runs nothing, Run runs it. Clear the fields,
  Ctrl+Enter — the validation message appears, no modal, no
  run. Uncheck "Run as a script" — Tab from the host field must
  walk through to ▶ Run without entering a script box; check it
  — the Script box appears and Tab lands in it.
- [ ] Kanban: drag a card by its BODY (not the grip) up/down
  and into another column — it must move, with a little lift on
  hover. Open a card — the field is **Contents** (rich text:
  bold + a red word), with a colour palette + picker; pick Blue
  — the card's left border turns blue. Edit a column (pencil)
  — rename + recolour it; clone a column — the clone has the
  name + colour but NO cards. Ctrl+Enter in the card editor
  saves + closes. Delete a card, then Manage → History →
  restore the newest system backup — the card comes back with
  its contents, colour and column.
- [ ] Widgets from template: on `/widgets`, click "+New widget
  from template" — pick "Server time" — the New-widget form
  must open pre-filled (name, code); save it and Run it.
- [ ] ButtonBoard field order: open any item's pencil — the
  form must read Title, URL, Comments, Secret, Icon picker,
  Launch widget. Edit a comment/secret and Save — the row
  updates with no F5.
- [ ] Home live: on home as admin, launch a widget — "Recent
  widget activity" must show the LAUNCH row at once, no F5.
  Rename a link from its Links-panel pencil — the card, the
  home ButtonBoard tile, the sidebar and search must all show
  the new name at once.
- [ ] Migrator (optional, from a terminal): copy an old
  `admindash4.json` aside, add an unknown key to the copy
  (e.g. `"my_future_plugin": true` at the top level) and run
  `backend/target/debug/admindash4-migrate <copy>` — the copy
  must migrate to schema v19 WITH the unknown key still in it,
  and a `.bak-<timestamp>` next to it.
- [ ] (Carried over) Two-computer SSE test, Docker build, nginx
  CNAMEs, AD login, WinRM on a real Windows box, physical
  keyboard/mouse drags, live AD steps for the cleaner Step 0
  flow (test-connection, step 1 read-only, step-3 dry-run then
  execute only with a snapshot) — see the list at the end of §0
  above.

### 0e. v0.0.31 — Lock's test list for this round

Work through these by hand, in order. Tick only when the check
passes. Report back per step (which step, what you expected,
what you got) so a failure can be reproduced from your report.

- [ ] CopyPasta copy flash: dark theme, two notes — press `c`
  with nothing selected: the NEWEST note must light up clearly
  (a visible blue tint + a ring, not a whisper), still clearly
  lit after a second, gone after ~2.5 s, plus the toast. Click a
  different card, press `c`: THAT card lights up. Click a card's
  copy button: that card lights up. Light theme: the same,
  pale-blue. A favourited card keeps its gold edge through the
  flash.
- [ ] RemoteShell Run button: host `localhost`, method `bash`,
  command `echo hi` — click the big blue ▶ Run: the confirm
  modal must open ("Are you sure you want to run "echo hi" on
  localhost?"); Cancel runs nothing, Run runs it. Clear the
  fields, click ▶ Run: the validation message appears in the
  output panel, no modal, no run. Same two checks with the
  subnav ▶ Run and with plain Enter. Ctrl+Enter: unchanged.
  Host group: pick a group, leave the target empty, click ▶ Run
  — the modal must name the group and confirm runs it on every
  host.
- [ ] Kanban New-card modal: open "+ Add card" — under Contents
  there must be ONE toolbar and NO "Choose File" rows above it;
  the only file chooser in the modal is "Attachments" near the
  bottom. Click "Img" in the toolbar — a file picker opens
  (picking an image inserts it into Contents). Click "Attach" —
  a file picker opens (picking a document inserts a download
  link). Open an existing card — same check, no "Choose File"
  rows above the toolbar. Home → "New post" — the board
  composer toolbar also shows no "Choose File" rows.
- [ ] Cleaner Fetch DHCP (the bug that was fixed — needs your
  real server): on `/dns-dhcp-cleaner`, fetch DHCP against a
  server with a lease that has NO registered hostname — it must
  now succeed (200, counts shown), and the lease must appear in
  the baseline (step 5 shows it as `(no hostname)`). Fetch DNS
  still works. Then read the server log while a fetch runs: the
  `[cleaner]` / `[http]` lines are there, and the winrm-rs SOAP
  lines are NOT (no `winrm_rs`, `SOAP`, `hyper`, `reqwest`,
  `html5ever` lines, no base64 blobs). Restart with
  `RUST_LOG=admindash4=debug,winrm_rs=debug ./dev.sh` and run a
  fetch — the SOAP lines come back (that is the escape hatch
  working). Break a fetch on purpose (e.g. point the DHCP
  server at a host that answers garbage) — the message must
  name the fetch, the record and the field, with no
  "invalid type" text, and the status line next to the button
  must keep the error (not revert to "Not fetched yet").
- [ ] (Carried over) Two-computer SSE test, Docker build, nginx
  CNAMEs, AD login, WinRM on a real Windows box, physical
  keyboard/mouse drags, live AD steps for the cleaner Step 0
  flow (test-connection, step 1 read-only, step-3 dry-run then
  execute only with a snapshot) — see the list at the end of §0
  above.

## 1. History — what the old lists said (do not re-do)

The v0.0.9 and earlier test lists lived here and are now in
`notes/CHANGELOG.md` history. The standing lessons from them:

- A fix is not done until it is measured in the same conditions
  Lock hit it. Never reproduce a browser-form bug with `curl -d`.
- The `rm -rf ./data` incident: never suggest a destructive
  command without a warning and a backup step first.
- The shortcut set is a reconstruction from the project README,
  pending the exact Dioxus shortcut table.

## 2. Next up (not in v0.0.27)

- `cp/` hostname test via the nginx reverse proxy (Lock's
  homework item — see the top-level `TODO.md`).
- Integrate future webapps as pages (dns-dhcp-cleaner first) —
  see `notes/WEBAPP-AS-A-PAGE.md` and `notes/FUTURE-IDEAS.md`.
- Search-scope default for admins (default to everything
  instead of only Bookmarks) — needs Lock's explicit call.
