# Trees and bookmarks — admindash4 v0.0.30

The model, the seed counts, and the migration history. If this
file and the code disagree, the code wins — re-count from
`backend/seed/admindash4.json` and re-read
`backend/src/model.rs` / `backend/src/schema.rs`.

## 0. The model in one paragraph

There are **two nav trees** plus **two bookmark lists**. Do not
merge them in your head — they have different data keys,
different visibility, and different editors.

| List | Data key | Who sees it | What it is |
| --- | --- | --- | --- |
| **Bookmarks** | `tree` | Everyone (visitors included) | The public nav tree. Was called "System" before v0.0.14. 23 seed nodes. |
| **Administrative** | `admin_tree` | Logged-in users only, red-tinted | The imported admindash3 groups as a tree. Was called "Admin" before v0.0.14. 23 seed nodes. Its data is the old ButtonBoard data, converted by schema step v8→v9. |
| **Admin Bookmarks** | `admin_bookmarks` | Logged-in users (per-user plain-URL list) | Ships empty since v0.0.34 (the old seed rows `Admindash3` (`/`) and `cp/` (`http://cp/`) were removed; existing installs keep their own bookmarks). Shown in the nav as **My Bookmarks**. Since v0.0.27 it is a tree in Manage, with the same editor as the other trees. |
| **User bookmarks** (`/bookmarks` routes) | `bookmarks` in `bookmarks.rs` | Logged-in users | The per-user bookmark CRUD (create/edit/pin/clone/delete) behind `/bookmarks*`. |

A **node** in a tree is one of three kinds: `link` (title + URL),
`divider` (a horizontal rule), or `navitemjs` (its own HTML/CSS/JS
that opens in an unsandboxed iframe modal — Lock explicitly wants
it insecure; keep the warnings). Nodes nest: a node with children
is a folder/group; the top-level nodes are the groups.

## 1. Who sees what (summary)

| Viewer | Bookmarks tree | Administrative tree | My Bookmarks | ButtonBoard page |
| --- | --- | --- | --- | --- |
| Visitor | yes | no | no | nav: no (default); URL: no — the route rule needs a navbar flag |
| Logged in | yes | yes | yes | nav: yes (default); URL: yes |
| Admin | yes | yes, + edit | yes | yes |

The route rule (deliberate, do not "simplify"): a page is
reachable when its `homepage` flag OR that viewer's navbar flag
is set. "Any flag serves" would let anyone bypass the nav by
typing the URL.

## 2. Search

The home search searches one or both trees, per login state:
`site.search_scope_anon` / `site.search_scope_user`
(`"bookmarks"`, `"administrative"` or `"both"`). **Both default
to `"bookmarks"`** (logged-in default changed in v0.0.20 — it
was Administrative before). `site.search_scope_toggle`
(default `false`) hides the scope toggle in the search box.
When the scope is Administrative the logged-in search box turns
red. The index is built in `backend/src/pages.rs`
(`search_index`) and served at `GET /api/search-index`.

## 3. The rename decision (v0.0.3, kept)

The admindash3 import renamed things once, on purpose: the old
admindash3 "buttons" became tree nodes, the old "groups" became
top-level nodes, and the old ButtonBoard's data became the
Administrative tree (v0.0.14). The ButtonBoard **page**
(`/buttonboard`, re-added v0.0.20) is a visualiser over the two
trees — it holds no data of its own. If you are looking for
"where is the ButtonBoard data?", the answer is `admin_tree`.

## 4. Seed counts (v0.0.30, counted from the seed file)

| Thing | Count |
| --- | --- |
| Bookmarks tree nodes | **23** |
| Administrative tree nodes | **23** |
| Admin Bookmarks rows | **2** |
| Login users | **3** (`admin`, `editor`, `sas`) |
| Domain users | **1** (`bob`) |
| Tags | **6** (`#dioxus`, `#docs`, `#rust`, `#tests`, `#ubuntu`, `#example` — v0.0.27 added `#example` to all seed data) |

Both trees still have 23 nodes. (An older version of this
section said the v0.0.3 import scripts reproduce the seed
byte-identically — that was true for the v0.0.3 seed. The seed
has since evolved: the v0.0.16 `bob`→`sas` rename, a third
widget, the v0.0.27 `#example` tags and the dns-dhcp-cleaner
apps row. The scripts still reproduce the *eudashboard2 /
admindash3 side* counts — see `notes/importing/IMPORTING.md`
and the v0.0.27 changelog entry for the exact drift.)

## 5. Migration history (schema v1 → v20)

The full step table is in [RUNBOOK.md](RUNBOOK.md). The
tree-relevant steps:

- **v1→v2** (v0.0.3): `user_bookmarks` → `admin_bookmarks`.
- **v2→v3** (v0.0.3): Admindash3 (`/`) and cp/ (`http://cp/`)
  nodes move out of the tree into Admin Bookmarks.
- **v3→v4** (v0.0.3): seed user `alice` replaced by `bob`
  (domain users only — the login users are separate).
- **v8→v9** (v0.0.14): ButtonBoard data becomes the
  Administrative tree; the ButtonBoard app/section is removed;
  Links home default off.
- **v9→v10** (v0.0.16): seed operator login `bob` → `sas`,
  password `operator`. (The domain user `bob` stays `bob` —
  that is a different list.)
- **v10→v11** (v0.0.20): ButtonBoard app row re-added as a tree
  visualiser.
- **v11→v12** (v0.0.23): apps registry normalised (one row per
  id); ButtonBoard `navbar_anon` set false once.
- **v12→v13** (v0.0.27): trees registry created (`tree.trees`);
  "New!" flag fields are serde defaults on `Node`.
- **v13→v14** (v0.0.27): dns-dhcp-cleaner apps row appended for
  existing installs.
- **v16→v17** (v0.0.28): `dns_dhcp` section added (the full
  DNS/DHCP Cleaner config + run history, placeholders only);
  the AD page's `cleaner_enabled` switch is turned on for
  existing installs.
- **v17→v18** (v0.0.29): AD/DNS master flag `ad.ad_tools_enabled`
  (default false) set from the cleaner's enabled state — on only
  when both `ad.cleaner_enabled` and `dns_dhcp.enabled` were
  explicitly true; a file that already carries the flag is never
  rewritten.
- **v18→v19** (v0.0.30): kanban cards rename `desc` → `contents`
  and gain `color: ""`; columns gain `color: ""`. (Tree data is
  untouched by this step.)
- **v19→v20** (v0.0.32): the cleaner baseline gains the fetched
  record vecs (A / PTR / reservations / leases) + found and
  missing zones. (Tree data is untouched by this step.)
- **v20→v21** (v0.0.33): a stored `site.favicon_url` of exactly
  `/static/icons/home.svg` is rewritten to
  `/static/favicon.ico`; any other value is never touched.
  (Tree data is untouched by this step.)

## 6. v0.0.27 tree features

- **Rename / clone a whole tree.** A tree has a pencil icon
  (nav + Manage) to rename it, and Manage can clone it whole
  (cloning "Bookmarks" makes "Bookmarks2", which appears as
  another tree in Manage → Trees).
- **Move button in Edit Items.** Move a bookmark from one folder
  to another (bookmarks, nav, ButtonBoard) without drag.
- **Drag in Manage → Trees.** Drag an item to another section
  with a landing indicator and an "are you sure?" confirm.
- **"New!" flags.** A bookmark URL can be flagged "New!" by
  hand, lasting 72 hours, 1 week or 2 weeks from save, then
  unflagging itself. Editing a URL never flags it automatically.
- **Cleanup filter.** Tree views filter by name / description /
  URL / hashtag. Seed data carries `#example`, so filtering
  `#example` selects the seed rows for bulk delete (confirm
  modal).
- **My Bookmarks is a tree.** It appears in Manage as a tree and
  in the nav in both top and left modes, styled like the other
  trees.

## 7. The true-clone rule (v0.0.30)

A clone copies EVERY user-visible field + EVERY state flag
(pinned, protected/locked, colour, tags/hashtags, comments,
secrets, icon, widget code where applicable) — with ONLY the
identity (id) and creation timestamp regenerated — and where a
cloned item's name/title would collide, it is disambiguated
("… (copy)"). The rule was written down because two clone
handlers broke it: the board post clone and the CopyPasta
duplicate both did a whole-struct clone and then explicitly
reset the flags (`copy.pinned = false; copy.protected = false;`)
— the fix was deleting those lines. Widget, node, tree and user
clones already followed the rule (pin tests exist so a future
reset gets caught). Alt+drop drag-clone also disambiguates its
title now ("X (copy)" / "X (copy 2)" against the destination
folder). A column clone in kanban copies the column definition
(name + colour) ONLY, never its cards — cloning the cards too
would duplicate every card; that is the documented exception.
Harness: `frontend/tests/true-clone.test.mjs` (18 checks).

## 8. Undo (v0.0.30)

Deleting a tree node, a whole tree, or a cleanup selection
offers **Undo for 20 s** (a toast with an Undo button, top
right). Undo restores the deleted item whole — same id, same
place, same fields (the true-clone rule applies to restores
too). The mechanism is a server-side trash (`data/trash.json`,
one-time tokens, `POST /api/undo/{token}`) — see
[CHANGELOG.md](CHANGELOG.md) §14 for the design and its
limits (20 s window, 5 min server entry, closing the tab drops
pending undos). Manage reset is NOT covered by the toast — its
undo path is the full system backup it takes first.

## 9. Parity note (eudashboard2 v3.17 → admindash4)

admindash4 started as a copy of eudashboard2 v3.17 plus the
admindash3 import. The per-version parity table that used to
live here (v3.0.0–v3.17.0, every feature mapped) is retired:
it was written for v0.0.3, every row said "not re-verified", and
it described behaviour (docked search, clock, Manage mode) that
no longer exists in this codebase. What carries over and still
matters: the single-file data model, the `eu_freq`/`eu_recent`
search-history keys, the flyout/pin behaviour, the toast system,
and the "one Manage link" navigation. If you need the old table,
it is in the v0.0.9-era notes history — do not treat it as
current.
