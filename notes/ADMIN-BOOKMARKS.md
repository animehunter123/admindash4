
# Admin Bookmarks — the bookmark trees in admindash4 (v0.0.38)

This guide explains the three different things admindash4 calls
"bookmarks", how they share one node model, and how search,
ButtonBoard and Manage all read the same data. If you only remember
one sentence: **there is one node shape, stored once, edited once —
every surface is a view of it.**

## 1. The three lists at a glance

| List | Data key in `data/admindash4.json` | Who sees it | Edited in |
|---|---|---|---|
| **Bookmarks** | `tree` (`TreeFile`) | Everyone, including anonymous visitors | Manage → tree editor (`?tree=` default), navbar pencil |
| **Administrative** | `admin_tree` (`TreeFile`) | Logged-in users only; red-tinted in the nav, shield icon | Manage → tree editor (Administrative tab), navbar pencil |
| **My Bookmarks** | `admin_bookmarks` (`UserBookmarksFile`) | Only its owner, one flat list per user | Sidebar section itself |

Historical names you will meet in comments: Bookmarks was called
"System", My Bookmarks was called "Admin Bookmarks" / "User
Bookmarks" (the Rust types `UserBookmark` / `UserBookmarksFile` and
the JSON key `admin_bookmarks` were deliberately kept through the
renames — see `backend/src/bookmarks.rs` header). The Administrative
tree is the old ButtonBoard data, converted by schema step
v8 → v9 (`backend/src/schema.rs`).

### Cloned trees (the registry)

Since schema v12 → v13, `tree.trees` holds a **registry**
(`Vec<TreeEntry>` in `model.rs`): one entry per tree — the two
built-ins plus any tree cloned from them. Built-ins keep their nodes
in the existing `tree` / `admin_tree` keys (their registry entry has
`nodes_key: "tree"` or `"admin_tree"` and empty `nodes`); a clone
carries a deep copy of its nodes inside its own registry entry, with
fresh ids throughout. A registry entry also records `builtin`
(built-ins can be renamed but never deleted) and whether the tree is
logged-in-only — inherited from the source tree at clone time.
Rename / clone / delete live in `backend/src/admin.rs`
(`/admin/trees/{id}/rename|clone|delete`).

## 2. The node model (`backend/src/model.rs`, `Node`)

Both trees are `TreeFile { nodes: Vec<Node>, trees: Vec<TreeEntry> }`.
A `Node` is recursive — folders are just nodes with `children`:

```json
{
  "id": "pve00001",
  "title": "Proxmox",
  "url": "https://pve.lab.local:8006",
  "icon": "server",
  "keywords": ["pve", "hypervisor"],
  "tags": ["virtualization"],
  "new_window": true,
  "children": []
}
```

Fields worth knowing (all `#[serde(default)]`, so old files load):

- `kind` — `link` (default), `divider`, or `js`. A `js` node
  ("navitemjs") has no URL; its `html`/`css`/`js` fields run in a
  modal iframe. Treat JS nodes as trusted code: only editors can
  create them, and they run with the dashboard's origin.
- `url: Option<String>` — `Node::href()` returns `None` for an
  empty/blank URL, which is how a folder (children, no URL) works.
- `new_window`, `in_navbar`, `in_cards` — default `true`. These are
  per-node visibility switches for the nav and the Links/ButtonBoard
  card surfaces.
- `tags: Vec<String>` — stored **bare** (`rust`, not `#rust`) on
  nodes. The site-wide tag list (`data.tags`) carries the `#`
  spelling; `buttonboard::tag_key` normalizes between the two.
- `keywords` — extra search words/aliases ("nas zfs" for TrueNAS).
- `comments`, `secret` — free text; `secret` is shown in the editor
  and treated as sensitive. It is plain text in the JSON file
  (homelab rule — see MEMORY.md).
- `icon` (a Lucide name — lowercase letters, digits, dashes only) and
  `custom_icon` (an uploaded image under `/uploads/icons/…`, ≤ 2 MB;
  wins over `icon` when set — `layout.rs` `node_icon`).
- `widget_id` — when set, clicking the node launches that widget in
  its sandboxed iframe instead of navigating; the widget wins over
  `url` on click, but the URL still shows in search and the editor.
- `updated_at` — stamped on edit/clone/move, **not** on pure
  reorder (↑/↓).
- The manual **"New!" flag**: `is_new` + `new_set_at` +
  `new_duration_hours` (72 / 168 / 336 only). Expiry is *computed*,
  never stored — `Node::is_new_active()` compares
  `new_set_at + duration` against now, so an expired flag simply
  stops rendering. It is only ever set by hand in the Edit Item UI.
- `extra` — a flattened `serde_json::Map` that preserves unknown
  fields from hand-edited files instead of dropping them.

Tree surgery lives in `model.rs` too: `locate`, `insert`, `move_to`,
`place`, `clone_node`, `shift`, plus the cross-tree drag helpers
(`clone_detached` — fresh ids throughout — and `insert_at`).
Invariants they enforce: no cycles (a node cannot move into its own
descendant), and a maximum depth (`MAX_DEPTH`).

### A tiny example tree

```json
{ "tree": { "nodes": [
  { "id": "virt0001", "title": "Virtualization", "icon": "server",
    "children": [
      { "id": "pve00001", "title": "Proxmox",
        "url": "https://pve.lab.local:8006", "tags": ["virtualization"] },
      { "id": "div00001", "title": "—", "kind": "divider" }
    ] }
] } }
```

The top node has children and no URL, so it renders as a folder.
The divider renders as a separator line; its title is ignored.

## 3. My Bookmarks — the odd one out

My Bookmarks is **not** a tree. `bookmarks.rs` defines
`UserBookmark { id, username, title, url, comments, tags, pinned,
new_window, icon, custom_icon, updated_at }` — a flat, per-user
list with the same *fields* as a tree link (since v0.0.4) plus an
owner and a pin. Differences that matter:

- **Owner-only.** Every handler checks `username` against the
  logged-in user (case-insensitive); anonymous users get 403 on
  every endpoint, and the sidebar renders nothing for them.
- **Plain URLs only.** Users cannot create `js` nodes in their own
  list — JS items are an editor privilege in the system trees.
- **No drag-and-drop** in the navbar (the two system trees drag;
  this flat list does not — see the v0.0.37 eye-check list in
  `TODO.md`).
- Routes: `POST /bookmarks`, `GET /bookmarks/new`,
  `GET /bookmarks/{id}/edit`, `POST|DELETE /bookmarks/{id}`,
  `POST /bookmarks/{id}/pin`, `POST /bookmarks/{id}/clone`.
  Mutations return the re-rendered sidebar section and htmx swaps it
  into `#user-bookmarks` (`hx-swap="outerHTML"`).
- Backwards compatibility: the old `desc` field name is a serde
  alias for `comments`, so pre-rename files load unchanged.

## 4. Tags

- Node tags are bare words; the site tag list in `data.tags` uses
  `#word`. They are the same tag — never store both spellings on a
  node.
- The **Tag Editor** (ButtonBoard page → `/buttonboard/tags`,
  editors only) renames, deletes and adds tags **across both trees
  plus the site list in one operation** (`rewrite_tag` in
  `backend/src/apps/buttonboard/mod.rs`). Renaming deduplicates: if
  the target tag already exists on a node, you get one copy, not two.
- In search, a `#token` is stripped of all its `#`s and scores like a
  plain word, plus tag matches score — see `frontend/src/search.ts`.
- The seeded example content is marked with the tag `example`;
  Manage → Reset → "Erase seeded examples" removes by that tag.

## 5. Search scopes

Search only ever searches the two system trees (never My Bookmarks).
The scope is a site setting resolved per viewer in
`SiteConfig::search_scope(logged_in)` (`model.rs`, `SearchScope`):

| Scope value | Meaning |
|---|---|
| `bookmarks` | Bookmarks tree only |
| `administrative` | Administrative tree only |
| `both` | Both trees |

- Stored as `site.search_scope_anon` (default `bookmarks`) and
  `site.search_scope_user` (default `both` in current code).
- When the Administrative scope is in play, the search box is tinted
  red and labeled "Searching: Administrative" — a deliberate
  warning that results include the logged-in-only tree.
  (v0.0.40: that label now renders BELOW the box and only when
  the Manage setting `show_search_scope_label` is enabled —
  default off; the scope itself still follows navbar visibility
  per the v0.0.39 rule above.)
- Logged-in users can switch scope from the search box itself when
  `site.search_scope_toggle` is enabled, without visiting Manage.
- The index itself is built server-side (`pages::search_index_json`,
  `GET /api/search-index?scope=…`) and embedded in the page; the
  frontend re-fetches it after an edit via `EURefreshSearchIndex`
  (see DEVELOPER-ONBOARDING-TYPESCRIPT-NEWBIE.md). Index entries for
  tree nodes carry the node id and which tree they came from, which
  is what powers the pencil-on-hover edit from a search result.

## 6. ButtonBoard and Manage — same data, three doors

There is **no separate ButtonBoard data**. The Button Board page
(`/buttonboard`, `backend/src/apps/buttonboard/mod.rs`) renders the
same two trees as tiles; Manage (`/admin/tree`, `backend/src/admin.rs`)
renders them as an editor list; the navbar renders them as menus.
An edit through any door — ButtonBoard pencil, navbar pencil hover,
Manage row — writes the same `Node` in the same section of the same
JSON file.

Consequences to rely on:

- **Order is shared.** Dragging a tile on ButtonBoard, dragging a
  navbar row, and ↑/↓ in Manage all reorder the same `children`
  vec. ButtonBoard drag posts to `POST /admin/nodes/{id}/drag`,
  which also handles moving into folders and Alt-clone across the
  two trees.
- **Autosort** (`site.autosort`, `POST /buttonboard/autosort`) is a
  *display* sort on ButtonBoard; while it is on, tile drag is off.
  It does not rewrite the stored order.
- **Navbar hover icons:** only **pencil** (edit — the modal it opens
  is also where delete lives) and **plus** (add: inside a folder,
  as a sibling after a link, or at the tree root). No trash icon in
  the navbar, by design.
- **Visibility of the ButtonBoard itself** is an apps-row setting
  (Manage → Page & sections): navbar / homepage / logged-in
  variants. It is not shown in the navbar until login by default and
  is unchecked by default in Manage.

## 7. Where to look in the code

| Question | File |
|---|---|
| Node / TreeFile / TreeEntry shapes | `backend/src/model.rs` |
| Tree surgery (move/place/clone) | `backend/src/model.rs` (`locate`, `place`, `move_to`) |
| My Bookmarks handlers + model | `backend/src/bookmarks.rs` |
| Tree editor, drag endpoint, tree registry | `backend/src/admin.rs` |
| ButtonBoard page, autosort, Tag Editor | `backend/src/apps/buttonboard/mod.rs` |
| Nav rendering, node icons | `backend/src/layout.rs` |
| Search scope resolution | `backend/src/model.rs` (`SearchScope`, `SiteConfig::search_scope`) |
| Search index endpoint | `backend/src/pages.rs` (`search_index_json`) |
| Importing old bookmark data | `notes/importing/IMPORTING.md`, `scripts/import_admindash3.py` |


