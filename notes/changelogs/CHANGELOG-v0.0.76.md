# admindash4 v0.0.76 — expanded posts, login restores the pinned folder, sync-not-green banner

Schema **v37 → v38** (board posts gain `expanded`; the step
writes `false` onto existing posts, keeps a stored boolean,
turns non-boolean garbage into `false` — see `notes/SCHEMA-UPGRADES.md`).
JSON is still the default storage; SQLite mode holds the same
schema and runs the same step. **Upgrade every syncing copy
before turning sync back on between them** (an older copy
refuses v38 data untouched, by design).

CopyPasta protect/remove-all and Widgets owner-only
restrictions are deliberately **untouched** — Lock: "Let me
think about the copy and widgets, for now leave em alone…"
The two older open decisions (My Bookmarks per-user vs
admin-only, migration A vs B) are also still open and still
not implemented either way.

Verified: cargo test 386 passed (baseline 383; +2 new tests
counted in both lib and bin targets), frontend build +
typecheck clean, node harnesses 197/216 effective after
rerun (baseline 199/215; the 16 known persistent failures
are unchanged, plus v044-fixes-browser and v074-items,
which pass standalone, and v072-items, which now fails at
the same spot on the untouched v0.0.75 tree too — a
pre-existing timing flake, not this round), Playwright
58 passed / 24 failed / 5 did not run (same names as
baseline), new v076-items harness 39/39 in real Chromium.
Fresh-seed home: 778,468 B anonymous / 845,341 B logged in
(v0.0.75: 777,334 / 844,207 — the login-pin restore code).
Extracted-zip battery (built from scratch): cargo 386,
harnesses 198/216 effective (same failure names, minus
v044), Playwright 58/24/5, smoke identical home sizes.

## Reading order — smallest change first

1. **The expanded flag** (`backend/src/model.rs`
   `Post::expanded`, `backend/src/schema.rs`
   `ad4_v37_to_v38`) — one field, one tiny migration step.
2. **Board rendering + checkbox**
   (`backend/src/apps/board/mod.rs` `post_markup`,
   `composer_form`, `create`, `update_post`) — `<details
   open>` when the flag is set; the checkbox gets its own
   checks row above Mark-as-new.
3. **History wording** (`backend/src/describe.rs`
   `describe_posts` + i18n `desc.post_expanded` /
   `desc.post_unexpanded`) — one toggle entry.
4. **Sync banner decision** (`backend/src/sync.rs`
   `home_banner`) — which states banner, and why.
5. **Sync banner rendering** (`backend/src/pages.rs` home)
   — under the data-file banner, admin-only.
6. **Login pin restore** (`frontend/src/app.ts`
   `snapshotLoginPinnedFlyout` / `restorePinnedFlyoutChain`
   / `consumeLoginPinnedFlyout`, init) — the biggest piece;
   its comment block explains the capture-phase snapshot.

## The requests

Lock: "Can we make each message in the messageboard have
checkbox inside it to say non-expanded (default, current 1
line view as it is now), and fully expanded (to basically
be teh same as your <detaiils post single-line with open>
in it i guess) … its a schema change maybe, and should be
done nice and professional."

"So if i am logged out, then i click the leftnav to pin a
folder open, AND THEN i decide to login, I want it NOT TO
AUTOFOCUS on search (ONLY IN THAT CASE), and instead
restore the openned folder that was pinned … does this
make sense?"

"You know how when the admin logs in, and if there was a
problem with the admindash4.json/admindash4.sqlite, and it
didnt load and the system loaded a prev version or
whatever, i want the same thing if the system is not in a
GREEN sync state (so the /sync page if it is not syncing
and there is a respective error messge, then that should
be shown on the admindash after logging in as admin in
kinda the same location as if there was a admindash4.json
conflict."

Yes to all three — each makes sense as stated. Details and
the judgement calls are below.

## 1. Per-post "Show fully expanded" checkbox

- The checkbox sits in the composer / edit form on its own
  checks row directly above "Mark as new!" (same
  `label.inline` style), labelled **Show fully expanded**
  with the hint beside it: off = one line, click to expand
  (the default); on = the full post shows in the list
  without clicking. (Sharing the Mark-as-new row wrapped
  that row to two lines at 360px — measured by the v0.0.56
  harness — so it gets its own row.)
- Stored as `expanded: true` on the post (absent = false,
  like `is_new`, so the JSON stays tidy). Schema v38's step
  writes `expanded: false` onto existing posts once, so
  the file says what it does; after that, absent reads as
  false again.
- Rendering is exactly what Lock guessed: in the
  single-line list (home panel and `/board`) an expanded
  post's `<details>` renders with `open`, so the full body
  shows under the unchanged summary row. Clicking the row
  still collapses it for that page view only — the stored
  flag is the default, not a lock. In full view the post
  already shows everything; it just carries the
  `data-expanded="1"` stamp. Search, sort, pagination and
  the single-line toggle are untouched.
- Who may set it: board read/write (the v0.0.75 two modes)
  — the checkbox only exists in the composer, which
  read-only and anonymous viewers cannot open, and the
  handlers refuse their writes as before. sas/editor can
  set it; none cannot. Everyone can *read* an expanded
  post expanded.
- Clone copies the flag (true-clone, like pin/protect).
  Undo covers create/edit/clone as before (the whole post
  is stashed). History and the sync conflict minidiff name
  the change ("Set the post … to show fully expanded" /
  "… back to one line") instead of a bare "Edited".
- Pinning still never expands a post by itself (v3.5 §4);
  the flag is the one exception, and it belongs to the
  post, not the pin.

## 2. Login restores the pinned folder (no search autofocus, only then)

- Logged out → click a nav folder to pin it open → Log in
  (button, `\` shortcut, or the `/login` page) → after
  login the same folder chain is open again, pinned, and
  search is **not** autofocused. Every other login is
  unchanged: no pin, search autofocuses as always.
- Mechanism, in plain words: when login *starts*, the
  pinned chain (outermost first, as node/tree ids) is
  snapshotted into `sessionStorage`. The login POST reloads
  the page; on that first logged-in load the snapshot is
  consumed once, the chain re-opens pinned in the active
  nav, and the autofocus step is skipped (the hero input's
  native `autofocus` is blurred — it fires before the
  bundle runs). `sessionStorage` survives the reload in
  this tab and dies with the tab; a 15-minute expiry covers
  an abandoned modal. A later F5 is a normal load.
- The subtle part: clicking Log in is a click *outside*
  the flyout, so the click-elsewhere closer shuts the
  pinned folder before the modal opens. The snapshot
  therefore runs in the capture phase of that click, before
  any closer. Cancel/Esc in the modal puts the pin back in
  place and forgets the snapshot — cancelling a login does
  not cost you the folder. A failed login keeps the
  snapshot, so the retry still restores.
- Edge cases: nested pinned chains restore outermost
  first (homes are resolved before opening anything,
  because opening moves panels to `<body>`); top-navbar
  dropdowns and collapsed-rail tree flyouts restore the
  same way; if the folder was deleted or is not visible to
  the logged-in user, nothing restores and search
  autofocuses as usual (a partial chain does not count).
  Autologout re-login is the same flow (logged out is
  logged out).

## 3. Sync-not-green banner for admin

- Same place, same style as the data-file error: a red
  `div.banner.error` at the top of home, directly under
  the admindash4.json banner when both stand. It names the
  state (the Sync page badge's own words), shows the
  respective error message, and links to `/sync`.
- Which states banner (the judgement call): **Conflict**
  (a human must pick a version), **Peer problem** (with
  the peer's own last error, e.g. which address failed and
  why), and **Needs setup** (enabled but no token/peers —
  switched on yet syncing nothing is not green).
  **Syncing…** does not banner: a check running right now
  is transient and usually ends green seconds later; if it
  ends in conflict/error, that state banners on the next
  home load. **Off** does not banner (a choice; sync hides
  itself entirely) and **In sync** is green.
- Admin-only: power/none/anonymous see nothing, ever —
  the Sync page is admin-only and peer addresses/errors
  are admin data.
- Not dismissible, exactly like the data-file banner it
  mirrors: it stands while the state stands and is gone by
  itself once sync is green again. No dismissal state to
  go stale, no spam beyond the one banner.

## Try first

1. Board: New post → tick **Show fully expanded** → save.
   The full body shows in the list without clicking, on
   home and `/board`. Edit it, untick, save: back to one
   line. Clone an expanded post: the copy is expanded.
   Login sas/operator: same checkbox. none/none: no edit
   icons, expanded posts still read expanded.
2. Logged out: click a left-nav folder to pin it open,
   click Log in, log in — the folder is open again and
   search is not focused. Log out and log in normally —
   search is focused. Pin a folder, open login, press
   Esc — the folder is still pinned.
3. Sync: stop a peer (or leave a conflict waiting), log in
   as admin — banner at the top of home naming the state,
   with a link to `/sync`. Bring the peer back / resolve,
   reload home — banner gone. Login sas — no banner.

## Not verified here

- Real Docker / nginx / LAN sync peers and short hostnames;
  sync copies here were two local processes.
- Firefox by eye; all browser checks were Chromium.
- Your exact width/zoom, and the expanded post / banner in
  your themes by eye (geometry measured: expanded summary
  row is the same 36px as a plain row; banner sits in the
  data-error banner's slot).
- More than two syncing copies; a sync copy still on
  v0.0.75 receiving v38 data (it will refuse it — upgrade
  every copy).
- musl / Rocky / CachyOS builds.
- SQLite mode with the new schema step was covered by the
  existing storage harnesses, not by a separate manual
  scratch-copy switch this round.
