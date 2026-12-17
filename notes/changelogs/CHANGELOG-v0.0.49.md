
# admindash4 v0.0.49 — visibility graying rule, RemoteShell saved-command library, folder/URL kind integrity, sticky footer

Schema **v28 → v29** (one coordinated bump: the node-kind
normalization in §7; the RemoteShell record fields in §2 ride
along as serde-defaulted additions). Cargo: 304 passed,
**zero warnings** from `cargo build` and `cargo test`. Frontend:
build + `tsc --noEmit` clean; check-icons OK; all frontend suites
green (see "Verification").

## 1. Visibility graying: grayed only when BOTH logged-out boxes are off

You reasoned it as an admin: graying is about **public**
visibility, so the logged-in checkboxes should not affect it.

- **New rule, one shared helper.** A webapp's nav item is grayed
  out **only if both logged-out checkboxes — Homepage (logged
  out) AND Navbar (logged out) — are unchecked**. The logged-in
  boxes no longer affect graying at all. The old v0.0.45 rule
  ("grayed only when all four slots are off") had been
  re-implemented in three separate places; they now all call one
  helper, `AppVisibility::grayed()` =
  `!homepage_anon && !navbar_anon`, used by the sidebar and
  topbar rendering, the visibility (eye) modal's displayed
  state, and the Manage grid's row styling. Whether an app
  *appears* in the navbar at all is unchanged.
- **Wording followed the rule.** The Manage note and the grayed
  item's tooltip no longer say "hidden everywhere" — a grayed
  app is now described as hidden from logged-out visitors
  (logged-in users may still see it, ungrayed rules aside).
- **Truth table, for studying:** gray ⟺ homepage-anon off AND
  navbar-anon off. Only logged-in boxes on → **gray**. One
  logged-out box on → not gray. Both logged-out boxes off with
  logged-in boxes on → **gray**, even though logged-in users
  can still open the app. The new suite checks these rows in
  both nav modes.
- One wording note: the request's example list and its formula
  disagreed for the "only logged-in slots on" case; the formula
  (and your stated principle) was implemented, so that case is
  GRAY. Flag it if you meant otherwise.

## 2. RemoteShell saved commands are a small library now

- **Section moved to the top, collapsed.** "Commands & scripts"
  now sits above step 1, closed by default, so your saved list
  is the first thing on the page — while autofocus stays on the
  one-off host field, as before.
- **Save modal label: pre-selected + auto-generated.** The Label
  field autofocuses with the whole text selected (type to
  replace). The generated label is
  `<hostname>` + the first 20 characters of the current
  command/script text, plain concatenation, no separator:
  hostname is what you typed in the target box, else the
  selected saved host's name, else the literal `host`. The
  stored label is exactly that string (HTML-escaped on render).
- **Save time.** Every saved command now stamps `saved_at` when
  saved, shown on its preview line. Records saved before this
  version show "—" and sink to the bottom of the list.
- **Newest first.** The list is sorted by save time, newest at
  the top (legacy unstamped records keep their relative order
  at the bottom).
- **Load restores EVERY field.** Load previously restored only
  the method, text, script toggle and a host/group id — it
  silently dropped your username, password, and the typed
  server. Records now also capture the typed target (host/IP —
  a port rides inside it as `host:port`, exactly as runs send
  it), username and password, and Load puts all of them back:
  in typed mode the picker is cleared and the record's values
  win; in saved-host mode the picker selection is restored and
  the record's username/password win over the host's current
  ones (an empty saved password clears a stale one).
- **`#example` tags + Manage resets.** Saved commands carry
  tags (same conventions as bookmark nodes); the seeded
  examples carry the `example` tag, shown on the row and
  editable in the existing Edit dialog. Manage → "Erase seeded
  examples" now deletes `#example` RemoteShell saved commands
  too, and "Reset to defaults" restores the seeded commands and
  groups (merging seed hosts back in) — previously the resets
  left this collection alone.
- **Scrolling.** Clicking Load scrolls the "2. What" script
  area into view and focuses the box the text landed in.
  Starting a run (Run button, Ctrl+Enter → confirm, or a saved
  command's Run) scrolls to the Output heading so you watch
  results arrive.
- All v0.0.48 guarantees stand: in-place timeout save, the
  history-state snapshot on the remaining reload flows,
  script mode on by default, password-Tab into the script box,
  Ctrl+Enter, the run spinner.

## 3. Kanban: column titles get their own line

The column header was `grip | H2 title | actions` on one row,
and long titles were crushed between the icons. The header is
now two lines: a toolbar row (grip left, actions right) with
the **title on its own full-width line below it**. Titles wrap
normally — no ellipsis, no truncation — at phone width and
ultrawide alike. Dragging by the grip and dropping cards into
the column work exactly as before (the drag logic keys off the
header container, which still wraps both rows). A test renames
a column to a long title through the real UI and measures the
rendered title: full column width, wrapped onto two lines,
nothing cut off.

## 4. Help button hover: the conic machinery is gone — plain and flat

You asked for simple over clever, so the whole v0.0.47/v0.0.48
apparatus — conic gradients, the halo element, masks, spin and
glow keyframes — is deleted. The audit found every rule in one
stylesheet (no generic `button:hover` was involved; the uneven
half-blue look came solely from the layered conic disc/halo,
which under reduced-motion froze into a static half-tint).

Hover (and keyboard focus) is now one flat step: the button's
background becomes the solid accent color, the "?" flips to
the on-accent color, border matches, one subtle shadow. No
animation, no scale. The test samples a 64-point grid across
the button's face during hover in both themes: every sampled
pixel is exactly the accent color (deviation 0.0) — there is
nothing left that *can* paint half the button. The 3-second
hover tooltip, the modal, and reduced-motion behavior are
unchanged.

## 5. Footer at the bottom of every page

The "© admindash4 · v0.0.49 · built …" line used to float
mid-page whenever a page's content was shorter than the
screen. The shared layout is now a full-height flex column
(percentage heights — deliberately no `vh`/`dvh`, which the
v0.0.45 sidebar work showed mis-resolving under the 90% zoom):
the shell stretches, the main column stretches with it, and
the footer carries `margin-top: auto`, so it sits at the
viewport bottom on short pages and simply follows the content
on long ones. No fixed/absolute positioning, nothing overlaps,
and the fixed sidebar card anchoring is untouched. Verified in
both nav modes and both themes: on the logged-out homepage the
footer's bottom edge lands exactly on the viewport bottom; on
the long Manage page it follows the content with no overlap.

## 6. Top mode: flyout deletes keep the flyout open through the red flash

Your repro: hover a tree → Pencil → Delete, and the flyout
closed behind the confirm modal, so the red flash played inside
a hidden panel. Root cause, measured with a real mouse: the
flyout chain was only *hover-open*. Moving the pointer toward
the edit modal started the hover-close countdown, which shut
the chain behind the still-open modal (~600 ms later); the
Delete and confirm clicks inside the `<dialog>` also fell into
the flyout handler's outside-click rule. The flash itself
always worked — on a row nobody could see. (That is also why
the v0.0.48 matrix stayed green: it proved the flash class
existed somewhere in the DOM — the hidden sidebar copy of the
row carries it too. The new suite asserts the flash on a
*visible row in an open flyout*.)

The fix, one shared mechanism in the nav code:

- **Pin on launch.** Any nav action launched from a flyout
  (pencil, row clone, +) now pins its whole flyout chain — the
  same pin a link click already applied in v0.0.47.
- **Dialog shield.** Clicks inside a `<dialog>` are never
  treated as flyout outside-clicks.
- **Hover-close stand-down.** The hover-close timer also
  stands down while any dialog is open (next to the existing
  unfocused-window stand-down).
- **Flash-window pin.** The delete handler re-pins the chain
  of a flash row living in an open flyout, covering deletes
  launched from search/Manage too.

After the delete lands, the usual refresh closes/refreshes
the flyout — no F5. Canceling returns you to the edit modal
with the chain still pinned (you're mid-task in that menu);
a later click-outside or Esc closes it as normal. Sibling
flows were audited in the same suite: pencil **edit** save
from a flyout now keeps the chain open and reveals the renamed
row in place, and row **clone** keeps its chain open while its
confirm modal is up (before, it only *looked* right because
the post-clone reveal reopened things). Left mode is
untouched.

## 7. Folder/URL kind integrity — enforced in the data model (schema v29)

The icon bug kept surviving client-side fixes, so this
release enforces kind where it can't be bypassed: at the one
shared node-save path, and in the stored JSON itself.

**The invariant, exactly as implemented:** *On every shared
node save (create and edit, site trees and My Bookmarks): a
node saved as Type=Folder never carries a URL — the URL is
cleared server-side; and when the save's icon picker was not
manually touched, a Folder is stored with icon `"folder"` and
a URL item is stored with no icon (Lucide and custom icon
both cleared); a deliberate manual icon pick in the modal is
always stored exactly as picked, for folders and URLs alike.*

Why it kept breaking, two root causes:

1. The type→picker sync in the browser was gated on a marker
   the server stamped **only on create forms** — edit modals
   at every entry point never moved the picker when you
   switched Type. The shared picker now always carries the
   marker, and one shared handler covers every editor (the
   audit found exactly two server-rendered forms — the site
   tree editor and the My Bookmarks editor — and no JS-built
   editor form; navbar +, topbar flyout +, ButtonBoard and
   Manage all reuse the first).
2. The server had a create-only safety net and no way to tell
   an untouched picker from a manual pick. The picker now
   submits a hidden `icon_manual` flag that only a deliberate
   pick/upload/clear sets; the automatic type-sync never sets
   it. Untouched ⇒ the server applies the kind default above.
   (A hand-posted form without the flag is treated as manual —
   the submitted icon is respected.)

**Migration (v28→v29)** normalizes folders only, recursively
through every tree, clone and My Bookmarks list: a folder
carrying a URL loses it; a folder with no icon gains
`"folder"`. **Existing URL nodes are deliberately not
rewritten** — a URL node whose icon is "folder" might be a
manual pick, and intent can't be told from data; the
before-change backup makes the migration recoverable, and
any such node fixes itself the next time it's saved with an
untouched picker. The node JSON stays flat — `notes/
V049-NODE-FIELDS.md` documents which field a human edits by
hand. A test drives the entry-point × type matrix (left +,
top flyout +, sidebar-pencil edit, ButtonBoard, Manage, My
Bookmarks) and checks the picker in the *open modal* after a
type switch **and** the stored JSON after save.

## 8. Restores no longer trip over usage-video.mp4

Your error — "backup folder contains a file that is not
allowed: usage-video.mp4" — was the backup system's own
fault on both sides: backup creation swept *every* regular
file in the data dir into the backup folder (the help video
is data-dir media, not backup data), and restore validation
then refused the very folders backups had created.

- Backup creation (folder snapshots and download zips) now
  excludes `usage-video.mp4`; re-zipping an old backup folder
  drops it too. The rest of the data dir is the dataset,
  already-excluded retired/temp files, or subdirectories,
  which were never swept.
- Restore validation exempts `usage-video.mp4` **by name
  only**: old backups already on disk that contain it restore
  successfully (it is ignored, never written back), while any
  other disallowed file still refuses the restore before
  anything changes. The video keeps living in `./data`,
  outside the JSON backup, as designed.

## Verification

- Cargo: **304 passed, 0 failed, zero warnings** (includes new
  tests for the v28→v29 migration and the video-exempt
  backup/restore round-trips).
- Frontend: build + `tsc --noEmit` clean; check-icons OK.
- New real-UI suites: `v049-graying-browser` (18 checks),
  `v049-node-kind-browser` (25), `v049-restore-video-browser`
  (10), `v049-remoteshell-saved-library` (37),
  `v049-kanban-footer` (23), `v049-top-flyout-delete-flash`
  (43); `v048-help-halo` rewritten as the uniformity proof
  (20). Suites asserting the old graying truth table, the old
  icon defaults, or release/schema pins were re-derived and
  updated with comments — none weakened.
- Everything above is proven in headless Chromium through the
  real UI (real typing, keyboard, mouse drags, form submits,
  pixel sampling for the help button). Visual siting in your
  own browser stays on the eye-check list in TODO.md.


