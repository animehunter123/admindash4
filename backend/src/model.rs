//! The unified link tree.
//!
//! One tree feeds three views:
//!   * the top navbar     (top-level nodes with `in_navbar = true`, nested dropdowns)
//!   * the link cards     (top-level nodes with `in_cards  = true`)
//!   * the search index   (every node that has a URL)
//!
//! Unknown JSON fields are preserved in `extra`, so you can add experimental
//! fields by hand without losing them when the app rewrites the file.
use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use std::collections::HashSet;

pub const MAX_DEPTH: usize = 6;

fn yes() -> bool {
    true
}

/// serde helper (v0.0.31 item 4a, moved here from
/// apps/dnsdhcp/pure.rs in v0.0.32 so the record structs below can
/// live in `model` — the library crate only exposes `model` +
/// `schema`, and the baseline must STORE these records, so they
/// cannot live in the server-only `pure` module): a JSON `null`
/// reads as `""`. `#[serde(default)]` only fills in a MISSING
/// field — a present `null` still fails with "invalid type: null,
/// expected a string", which is exactly what a Fetch DHCP hit when
/// Get-DhcpServerv4Lease returned $null HostName for a lease with
/// no registered hostname.
pub fn null_to_empty<'de, D>(d: D) -> Result<String, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(<Option<String> as serde::Deserialize>::deserialize(d)?.unwrap_or_default())
}

/// One DNS A record, as parsed from the PowerShell export JSON.
/// (Moved to `model` in v0.0.32 — see `null_to_empty` above.)
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DnsA {
    #[serde(default, deserialize_with = "null_to_empty")]
    pub hostname: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub ip: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub zone: String,
}

/// One PTR record, as parsed from the PowerShell export JSON.
/// `ip` is the address the reverse record points AT (rebuilt from
/// the reverse zone + the record's host octet by the export
/// script), `ptr_hostname` is the target name.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PtrRec {
    #[serde(default, deserialize_with = "null_to_empty")]
    pub ip: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub ptr_hostname: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub zone: String,
}

/// One DHCP reservation.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DhcpRes {
    #[serde(default, deserialize_with = "null_to_empty")]
    pub ip: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub hostname: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub mac: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub scope: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub description: String,
}

/// One DHCP lease. `state` is "Active", "InactiveReservation" or
/// "Reservation" (the values Get-DhcpServerv4Lease reports).
/// `scope` (v0.0.32) is the scope the lease was exported from —
/// the export script emits it, so the Excel backup and the
/// per-scope counts can show leases per scope instead of lumping
/// them together; older files / exports without it read as "".
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DhcpLease {
    #[serde(default, deserialize_with = "null_to_empty")]
    pub ip: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub hostname: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub mac: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub state: String,
    #[serde(default, deserialize_with = "null_to_empty")]
    pub scope: String,
}

fn is_false(b: &bool) -> bool {
    !*b
}

fn is_zero(n: &u64) -> bool {
    *n == 0
}

pub fn new_id() -> String {
    uuid::Uuid::new_v4().simple().to_string()[..8].to_string()
}

/// The timestamp format used everywhere (v3.8): UTC, RFC 3339,
/// seconds precision, `2026-11-22T01:23:45Z` — the same shape
/// `Post.created` already used, so every `*_at` field in every JSON
/// file sorts and compares as plain text.
pub fn now_iso() -> String {
    chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

/// Short human form of an `*_at` timestamp for the edit forms
/// ("22 Nov 2026 01:23 UTC"). An unparsable value is shown as-is
/// rather than crashing the form — old hand-edited JSON may hold
/// anything.
pub fn short_time(iso: &str) -> String {
    match chrono::DateTime::parse_from_rfc3339(iso) {
        Ok(dt) => dt.format("%d %b %Y %H:%M UTC").to_string(),
        Err(_) => iso.to_string(),
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NodeKind {
    #[default]
    Link,
    Divider,
    /// A JavaScript item ("navitemjs"): clicking it opens the node's
    /// own HTML/CSS/JS in a modal iframe (see `html`/`css`/`js` below).
    /// It has no URL — the code *is* the destination.
    Js,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Node {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub kind: NodeKind,
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default = "yes")]
    pub new_window: bool,
    #[serde(default = "yes")]
    pub in_navbar: bool,
    #[serde(default = "yes")]
    pub in_cards: bool,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// Extra search words/aliases, e.g. "nas zfs" for TrueNAS.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub keywords: Vec<String>,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub comments: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub secret: String,
    /// JavaScript capability for this nav item: the id of a widget in
    /// `widgets.json` to launch when the item is clicked, instead of
    /// navigating to `url`. The widget runs in the same sandboxed
    /// `<iframe srcdoc>` as the Widgets panel, so its JS cannot touch
    /// the page, cookies or storage. If both `url` and `widget_id` are
    /// set, the widget wins on click (the URL is still shown in search
    /// and in the editor). Empty / missing = plain link or menu.
    /// Editors set this in the tree editor ("Launch widget" field).
    /// Optional Lucide icon name (e.g. "server"), shown in the sidebar
    /// next to the title — and as the only thing visible when the
    /// sidebar is collapsed to its icon rail. Empty / missing = no
    /// icon (the row is text-only). Set in the tree editor (text input
    /// + datalist of the icons in the sprite); only names of
    /// lowercase letters, digits and dashes are rendered.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    /// Custom uploaded icon (v3.4 §1): a URL under `/uploads/icons/…`
    /// (see uploads.rs — images only, ≤ 2 MB). When set it wins over
    /// `icon` in the sidebar (layout.rs `node_icon`); a transparent
    /// PNG looks best, a white-background JPG shows its white box.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_icon: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub widget_id: Option<String>,
    /// Only used when `kind == Js` (a "navitemjs"). The HTML, CSS and
    /// JavaScript the editor pasted in for this item. They are rendered
    /// into an *unsandboxed* srcdoc iframe in its own modal, so the code
    /// can do anything a page can: fetch, await, post, spinners, ...
    /// That is the point — and the risk: only editors can set these
    /// fields, and a JS item runs with the dashboard's origin, so it can
    /// reach the page and its cookies. Homelab only; never paste code
    /// you did not read. Empty for link/divider items.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub html: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub css: String,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub js: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<Node>,
    /// When this item last changed (v3.8): any edit, clone, or move
    /// stamps it (see `NodeForm::apply`, `clone_node`, `move_to`,
    /// `place`). Pure reordering (↑/↓) does not — the item itself
    /// didn't change. Old nodes load with "" (serde default) until
    /// they are next edited; the edit form shows "Last changed" only
    /// when this is non-empty.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub updated_at: String,
    /// v0.0.27 §10 — the MANUAL "New!" flag. Set ONLY by ticking
    /// the checkbox in the Edit Item UI (never as a side effect of
    /// editing/saving a URL — see `NodeForm::apply` in admin.rs).
    /// `new_set_at` is the RFC 3339 timestamp the flag was set (or
    /// re-set after expiring); `new_duration_hours` is one of
    /// 72 / 168 / 336 (72 hours / 1 week / 2 weeks). Expiry is
    /// computed, never stored: `is_new_active` compares
    /// `new_set_at + duration` against now, so a flag whose time
    /// has run out simply stops rendering (navbar, ButtonBoard,
    /// Manage list) and the edit UI shows it unflagged — no stale
    /// "new" is ever shown. Old nodes load with all three at their
    /// defaults (false / "" / 0): no flag, nothing wiped.
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_new: bool,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub new_set_at: String,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub new_duration_hours: u64,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

impl Node {
    pub fn new(title: impl Into<String>) -> Self {
        Node {
            id: new_id(),
            kind: NodeKind::Link,
            title: title.into(),
            url: None,
            // v3.5 §5: links open in a new tab by default. A node saved
            // without the field (or built by Node::new, e.g. the tree
            // editor's "add item" form) loads as `true` via the serde
            // default above; an explicit `false` in the JSON still
            // wins, so the per-item checkbox can turn it off.
            new_window: true,
            in_navbar: true,
            in_cards: true,
            tags: vec![],
            keywords: vec![],
            comments: String::new(),
            secret: String::new(),
            icon: None,
            custom_icon: None,
            widget_id: None,
            html: String::new(),
            css: String::new(),
            js: String::new(),
            children: vec![],
            updated_at: now_iso(),
            // v0.0.27 §10: a fresh node is never "new" — the flag
            // is only ever set by hand in the Edit Item UI.
            is_new: false,
            new_set_at: String::new(),
            new_duration_hours: 0,
            extra: Map::new(),
        }
    }
    pub fn href(&self) -> Option<&str> {
        self.url.as_deref().filter(|u| !u.trim().is_empty())
    }

    /// v0.0.27 §10 — the "New!" durations the Edit Item UI offers:
    /// (hours, label). Anything else stored in the file is treated
    /// as 72 hours by `new_duration_hours_valid`.
    pub const NEW_DURATIONS: [(u64, &'static str); 3] =
        [(72, "72 hours"), (168, "1 week"), (336, "2 weeks")];

    /// The stored duration, or 72 hours when the stored value is
    /// not one of the three offered durations (a hand-edited file).
    pub fn new_duration_valid(&self) -> u64 {
        if Self::NEW_DURATIONS
            .iter()
            .any(|(h, _)| *h == self.new_duration_hours)
        {
            self.new_duration_hours
        } else {
            72
        }
    }

    /// When the flag runs out (`new_set_at + duration`), or None
    /// when the flag is off / the timestamp does not parse.
    pub fn new_expiry(&self) -> Option<chrono::DateTime<chrono::Utc>> {
        if !self.is_new {
            return None;
        }
        let set = chrono::DateTime::parse_from_rfc3339(&self.new_set_at)
            .ok()?
            .with_timezone(&chrono::Utc);
        Some(set + chrono::Duration::hours(self.new_duration_valid() as i64))
    }

    /// Is the "New!" indicator live RIGHT NOW? False when the flag
    /// is off, when the timestamp is missing/unparsable, and when
    /// the expiry has passed — the render path (`layout.rs`
    /// `menu_item`, the Manage list) calls this, so an expired
    /// flag is never shown.
    pub fn is_new_active(&self) -> bool {
        self.is_new_active_at(chrono::Utc::now())
    }

    /// The same check at a given moment (the unit tests drive the
    /// clock through here; production passes `Utc::now()`).
    pub fn is_new_active_at(&self, now: chrono::DateTime<chrono::Utc>) -> bool {
        match self.new_expiry() {
            Some(exp) => now < exp,
            None => false,
        }
    }

    /// "New until <date>" for the Edit Item UI, or None when the
    /// flag is not live.
    pub fn new_until_label(&self) -> Option<String> {
        self.new_expiry()
            .filter(|_| self.is_new_active())
            .map(|exp| short_time(&exp.to_rfc3339_opts(chrono::SecondsFormat::Secs, true)))
    }

    /// Clear a flag whose time has run out. Returns true when it
    /// cleared something — the edit-form handler calls this on
    /// load so a stored flag never sits stale after expiry (the
    /// render path would hide it anyway; this is the tidy-up).
    pub fn clear_expired_new(&mut self) -> bool {
        if self.is_new && !self.is_new_active() {
            self.is_new = false;
            self.new_set_at.clear();
            self.new_duration_hours = 0;
            true
        } else {
            false
        }
    }

    /// (Re-)set the flag by hand: now + `duration_hours` (clamped
    /// to one of the three offered durations, default 72).
    pub fn set_new_flag(&mut self, duration_hours: u64) {
        self.is_new = true;
        self.new_set_at = now_iso();
        self.new_duration_hours = if Self::NEW_DURATIONS
            .iter()
            .any(|(h, _)| *h == duration_hours)
        {
            duration_hours
        } else {
            72
        };
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct TreeFile {
    #[serde(default)]
    pub nodes: Vec<Node>,
    /// v0.0.27 §11 — the trees registry. ONE entry per tree in the
    /// install: the two built-ins (Bookmarks, Administrative) plus
    /// every tree cloned from them. This field lives on the
    /// Bookmarks `TreeFile` (`tree.trees` in the JSON) as the
    /// MINIMAL change that makes rename/clone real without touching
    /// `AdmindashData` (store.rs) or `AppState` (main.rs): the
    /// built-ins keep their nodes in the existing `tree` /
    /// `admin_tree` keys (their registry entries carry `nodes: []`
    /// and a `nodes_key`), and only CLONED trees carry their nodes
    /// here, in their own entry. The registry is the source of
    /// truth for tree NAMES (rename = edit the entry) and for the
    /// list of trees (clone = append an entry, delete = remove it);
    /// `tree` / `admin_tree` stay the storage for the two built-in
    /// trees, so existing installs migrate, never wipe (schema
    /// v12 -> v13 builds the registry from the two keys). The
    /// canonical home for this list is a top-level `trees` key on
    /// `AdmindashData` — moving it there is mechanical (add the
    /// field in store.rs, point the readers at it; `TreeEntry` and
    /// every helper below move unchanged) and is listed as a
    /// follow-up in notes/CHANGELOG-v0.0.27-fragment-trees.md.
    /// The `admin_tree` section's own `trees` (if a hand edit ever
    /// puts one there) is ignored — only `tree.trees` is read.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub trees: Vec<TreeEntry>,
}

/// v0.0.27 §11 — one tree in the registry: its stable id, its
/// display name (what the nav and Manage show, and what rename
/// edits), whether it is one of the two built-ins (built-ins can
/// be renamed but never deleted), and where its nodes live.
/// Built-ins: `nodes_key` is "tree" (Bookmarks) or "admin_tree"
/// (Administrative) and `nodes` is empty — the nodes stay in that
/// existing key. Clones: `nodes_key` is "" and `nodes` holds the
/// deep-copied nodes (fresh ids throughout, see `clone_detached`).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TreeEntry {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub builtin: bool,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub nodes_key: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub nodes: Vec<Node>,
    /// v0.0.27 §11 — who sees this tree in the nav: false =
    /// everyone (like Bookmarks), true = logged-in users only
    /// (like Administrative). Set at clone time from the SOURCE
    /// tree, so cloning Administrative gives a logged-in-only
    /// tree and cloning Bookmarks gives a public one. Old
    /// registry entries load as false (public).
    #[serde(default, skip_serializing_if = "is_false")]
    pub admin_only: bool,
}

impl TreeEntry {
    pub fn builtin(id: &str, name: &str, nodes_key: &str) -> Self {
        TreeEntry {
            id: id.to_string(),
            name: name.to_string(),
            builtin: true,
            nodes_key: nodes_key.to_string(),
            nodes: vec![],
            admin_only: id == TREE_ADMIN_ID,
        }
    }
}

/// The registry ids of the two built-in trees.
pub const TREE_BOOKMARKS_ID: &str = "bookmarks";
pub const TREE_ADMIN_ID: &str = "admin";

/// The registry a fresh install (or a migrated old file) gets:
/// Bookmarks + Administrative, in nav order.
/// v0.0.27: test-only — production builds the registry inline in
/// the v12->v13 migration (schema.rs) and repairs it with
/// `ensure_tree_registry`; the tests use this as the fixture.
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Board / widget / Kanban data shapes (v0.0.28 refactor): moved here from
// apps/board/mod.rs (Post, PostsFile), apps/widgets/mod.rs (WidgetCommand,
// Widget, WidgetsFile) and kanban.rs (KanbanFile, KanbanColumn,
// AttachmentKind, CardAttachment, KanbanCard). model.rs is the single
// home of data shapes, so core (store.rs) never imports an app module.
// Fields unchanged; behaviour lives in the app modules.
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Post {
    pub id: String,
    pub author: String,
    #[serde(default)]
    pub title: String,
    pub html: String,
    pub created: String,
    /// When this post last changed (v3.8): any edit, pin/protect
    /// toggle, drag, or clone stamps it. Equals `created` for a new
    /// post. Old posts load with "" (serde default) until they are
    /// next touched.
    #[serde(default)]
    pub updated_at: String,
    /// Pinned posts stick to the top of the board and stand out.
    #[serde(default)]
    pub pinned: bool,
    /// Protected posts can only be deleted/edited by an admin.
    #[serde(default)]
    pub protected: bool,
    /// v0.0.27 §16: hashtags, so the seed welcome post can carry
    /// `#example` like the tree nodes do. Old posts load with none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct PostsFile {
    #[serde(default)]
    pub posts: Vec<Post>,
}

/// One button in the widgets list (v3.11 §2): a named JavaScript
/// snippet that runs against the widget's HTML/CSS. A widget with
/// commands shows one button per command; a widget without commands
/// shows a single "Launch" button that runs its main `js` field.
/// `#[serde(default)]` on the parent means old widgets.json files
/// (which have no `commands` key) load with an empty list — no
/// migration step needed.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct WidgetCommand {
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub js: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Widget {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub html: String,
    #[serde(default)]
    pub css: String,
    #[serde(default)]
    pub js: String,
    #[serde(default)]
    pub owner: String,
    #[serde(default = "default_height")]
    pub height: u32,
    #[serde(default)]
    pub commands: Vec<WidgetCommand>,
    /// v0.0.16: hidden unless logged in — the widget does not
    /// render for anonymous visitors anywhere (home panel, the
    /// /widgets page, nav items, search results) and its launch
    /// endpoint 404s for them. Any logged-in user sees and runs
    /// it normally.
    #[serde(default)]
    pub login_only: bool,
    /// Disabled widgets are hidden from non-admin viewers. Admins keep
    /// seeing the card and can re-enable it without editing its code.
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    /// v0.0.27 §16: hashtags, so seed/example widgets can carry
    /// `#example` like the tree nodes do (the Manage cleanup
    /// filter matches on tags). Old widgets load with none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// v0.0.24 (board parity): pinned widgets sort to the top of
    /// the list, in both the home panel and /widgets.
    #[serde(default)]
    pub pinned: bool,
    /// v0.0.24 (board parity): a protected widget can only be
    /// edited, cloned, pinned, moved or deleted by an admin —
    /// even its owner loses write access until an admin
    /// unprotects it. It stays visible and launchable.
    #[serde(default)]
    pub protected: bool,
}

fn default_enabled() -> bool {
    true
}

fn default_height() -> u32 {
    180
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct WidgetsFile {
    #[serde(default)]
    pub widgets: Vec<Widget>,
}

/// v0.0.28 — widget history now lives in the single JSON file
/// (`AdmindashData::widget_history`), not in a separate
/// `data/widget-history.json`. Moved here from the deleted
/// `widget_history.rs` so core (store.rs) never imports an app
/// module: the entry type is a data shape, like `Widget` itself.
/// Newest first in the stored array; capped at
/// `WIDGET_HISTORY_KEEP` (see the cheap append path in store.rs).
pub const WIDGET_HISTORY_KEEP: usize = 500;

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct WidgetHistoryEntry {
    pub timestamp: String,
    pub widget_id: String,
    pub widget_title: String,
    pub username: Option<String>,
    /// `launch`, `run` or `console`.
    pub event: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub level: String,
    #[serde(default)]
    pub message: String,
}

/// v0.0.28 — backup METADATA inside the single JSON file
/// (`AdmindashData::backup_meta`). This is deliberately NOT the
/// backup manifest: manifests stay as backup artifacts (see
/// backup.rs — moving one into this file would break restore and
/// listing of every pre-existing backup and create a
/// self-reference, the manifest describing the file it lives in).
/// This section only answers "what was the last backup?" — stamp,
/// time, file count, app version — and it may lag one mutation
/// behind (see store.rs `record_backup_meta_locked`).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct BackupMeta {
    /// UTC RFC 3339 of the last snapshot (from its manifest).
    #[serde(default)]
    pub last_snapshot_at: String,
    /// Folder stamp, e.g. `20261128-220000-042`.
    #[serde(default)]
    pub last_snapshot_stamp: String,
    #[serde(default)]
    pub last_snapshot_file_count: usize,
    #[serde(default)]
    pub last_snapshot_app_version: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct KanbanFile {
    #[serde(default)]
    pub schema_version: u32,
    #[serde(default)]
    pub columns: Vec<KanbanColumn>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct KanbanColumn {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub cards: Vec<KanbanCard>,
    /// Accent colour for the whole column (`#rrggbb`, or "" for
    /// none — v0.0.30). Shown as the column header accent in both
    /// themes; a column clone copies it (TRUE-CLONE RULE).
    #[serde(default)]
    pub color: String,
    /// When this column last changed (v3.8): created, or a card was
    /// added/moved into or out of it. Old columns load with "".
    #[serde(default)]
    pub updated_at: String,
}

/// What kind of attachment a card carries. Serialised as `"image"` /
/// `"file"` in `kanban.json` and in the hidden form fields.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AttachmentKind {
    #[default]
    File,
    Image,
}

impl AttachmentKind {
    pub fn label(self) -> &'static str {
        match self {
            AttachmentKind::Image => "image",
            AttachmentKind::File => "file",
        }
    }
}

/// One file/picture attached to a card. `url` always points at our own
/// uploads (`/uploads/<uuid>.<ext>`) — it is validated on save, so a
/// hand-edited form cannot smuggle in an off-site URL.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CardAttachment {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub kind: AttachmentKind,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct KanbanCard {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    /// Rich-text contents (HTML from the shared Tiptap editor,
    /// v0.0.30). Renamed from `desc` — the v18->v19 schema step
    /// renames the stored key, and the `alias` below lets an
    /// un-migrated / hand-edited file with the old key still load
    /// (its plain text renders as one paragraph; the editor
    /// re-saves it as HTML). Rendered only through the kanban
    /// sanitiser (ammonia + a colour-only style scrub) — never raw.
    #[serde(default, alias = "desc")]
    pub contents: String,
    /// Accent colour for the card (`#rrggbb`, or "" for none —
    /// v0.0.30). Shown as the card's left border + background tint
    /// in both themes; a card clone copies it (TRUE-CLONE RULE).
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub tags: Vec<String>,
    /// Due date, free text in `YYYY-MM-DD` form. `None` = no due date.
    #[serde(default)]
    pub due: Option<String>,
    /// Assignee, free text (a username).
    #[serde(default)]
    pub assignee: String,
    /// File/picture attachments (see `CardAttachment`). Old cards
    /// without the field load with an empty list.
    #[serde(default)]
    pub attachments: Vec<CardAttachment>,
    /// When this card was created and when it last changed (v3.8):
    /// any edit, drag, or clone stamps `updated_at`. Old cards load
    /// with "" for both until they are next touched.
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

// Widget seed constants (v0.0.28 refactor): moved here from
// apps/widgets/mod.rs — model.rs is the single home of data shapes and
// seed constants, so core (schema.rs) never imports an app module.
// Values unchanged; widgets.rs and schema.rs import them from here.
// ---------------------------------------------------------------------------

/// v0.0.3 §h: `alert001` ("Plain JavaScript button") used to alert
/// only — and in the shipped seed the alert lives in the button's
/// inline `onclick` in `html` while `js` is EMPTY, so the widget
/// never logged anything to the console (the workbench console pane
/// stayed empty when Lock clicked it). The new behaviour: clicking
/// the button logs AND alerts.
///
/// The `js` field is the right place for the handler: the workbench
/// runs `js` as the widget's script, and an inline `onclick` in
/// `html` cannot log first. So the migration rewrites BOTH fields
/// for exactly the old widget — and nothing else:
///   old html: `<button onclick="alert('Hello from a sandboxed widget!')">Say hello</button>`
///   old js:   `` (empty), or an alert-only script from an older edit
///   new html: `<button>Say hello</button>`
///   new js:   ALERT001_NEW_JS (below)
/// A widget Lock already edited (different html/js), or one already
/// migrated, is left alone. Idempotent: running it twice changes
/// nothing the second time.
///
/// WIRING NOTE (for the coordinator): this function is pure and is
/// applied to a clone on every read path in this file (see
/// migrated_widgets), so the widget behaves as new immediately. It
/// does NOT rewrite the stored data/admindash4.json by itself — that
/// needs either the seed edit (the exact strings below, for fresh
/// installs) or a schema step calling this from store.rs/main.rs
/// (files owned by other workers). Either way the strings below are
/// the single source of truth; keep them in sync.
pub const ALERT001_ID: &str = "alert001";
pub const ALERT001_TITLE: &str = "Plain JavaScript button";
pub const ALERT001_OLD_HTML: &str =
    "<button onclick=\"alert('Hello from a sandboxed widget!')\">Say hello</button>";
/// The v0.0.3 shape (one button, log + alert "hello world") — kept
/// so the v0.0.13 upgrade below can recognise it.
pub const ALERT001_V1_HTML: &str = "<button>Say hello</button>";
pub const ALERT001_V1_JS: &str = "document.querySelector(\"button\").addEventListener(\"click\", function () { console.log(\"hello world\"); alert(\"hello world\"); });";
/// v0.0.13 §5b: THREE buttons now — hello1 / hello2 / hello3, each
/// logging and alerting its own message (Lock's request: the one
/// working example, multiplied so the per-button wiring is
/// visible). NOTE: the seed's `html` must change to
/// ALERT001_NEW_HTML at the same time — leaving an old `onclick`
/// in place would alert the OLD message as well, on every click.
pub const ALERT001_NEW_HTML: &str = "<button data-n=\"1\">Say hello 1</button> <button data-n=\"2\">Say hello 2</button> <button data-n=\"3\">Say hello 3</button>";
pub const ALERT001_NEW_JS: &str = "document.querySelectorAll(\"button\").forEach(function (b) { b.addEventListener(\"click\", function () { var m = \"hello\" + b.dataset.n; console.log(m); alert(m); }); });";

/// v0.0.13 §5a: the `clock001` "Server time" example, hardened.
/// Lock reported the shipped example dead in the workbench —
/// "Ask the server" did nothing visible and edits seemed to go
/// nowhere. The endpoint itself was fine (GET /api/widget/time
/// answers 200 with CORS `*`), but the shipped script had three
/// weaknesses that made any failure invisible: it bound with
/// `onclick` (a second handler silently replaces it), it never
/// checked `r.ok`, and it wrote errors only into the <pre> in
/// the same breath as the result. The new script binds with
/// addEventListener, checks the status, logs to the console
/// (visible in the workbench console pane) AND the <pre>, and —
/// Lock's §5c ask — the button turns RED and disables while the
/// request is in flight, back to green when it lands. The CSS
/// also fixes the spinner: `#spin{display:inline-block}` used to
/// override the `hidden` attribute, so the spinner never hid.
pub const CLOCK001_ID: &str = "clock001";
pub const CLOCK001_TITLE: &str = "Server time (calls /api/widget/time)";
pub const CLOCK001_OLD_HTML: &str = "<button id=\"go\">Ask the server</button> <span id=\"spin\" hidden></span> <pre id=\"out\">press the button</pre>";
pub const CLOCK001_OLD_CSS: &str = "button{padding:.4rem .8rem;border-radius:6px;cursor:pointer}#spin{display:inline-block;width:14px;height:14px;border:2px solid #888;border-top-color:transparent;border-radius:50%;animation:s .7s linear infinite;vertical-align:middle}@keyframes s{to{transform:rotate(360deg)}}";
pub const CLOCK001_OLD_JS: &str = "const go=document.getElementById('go'),spin=document.getElementById('spin'),out=document.getElementById('out');go.onclick=async()=>{spin.hidden=false;out.textContent='...';try{const r=await fetch('/api/widget/time');out.textContent=JSON.stringify(await r.json(),null,2)}catch(e){out.textContent='error: '+e}finally{spin.hidden=true}};";
pub const CLOCK001_NEW_HTML: &str = CLOCK001_OLD_HTML;
pub const CLOCK001_NEW_CSS: &str = "button{padding:.4rem .8rem;border-radius:6px;cursor:pointer;background:#2e7d32;color:#fff;border:0}button.busy{background:#c62828}button:disabled{opacity:.8;cursor:wait}#spin{display:inline-block;width:14px;height:14px;border:2px solid #888;border-top-color:transparent;border-radius:50%;animation:s .7s linear infinite;vertical-align:middle}#spin[hidden]{display:none}@keyframes s{to{transform:rotate(360deg)}}";
pub const CLOCK001_NEW_JS: &str = "const go=document.getElementById('go'),spin=document.getElementById('spin'),out=document.getElementById('out');go.addEventListener('click',async()=>{go.disabled=true;go.classList.add('busy');spin.hidden=false;out.textContent='asking the server...';try{const r=await fetch('/api/widget/time');if(!r.ok)throw new Error('HTTP '+r.status);const d=await r.json();console.log('server time:',d.time);out.textContent='server time: '+new Date(d.time).toLocaleTimeString()+'\\n'+JSON.stringify(d,null,2)}catch(e){console.error('server time failed:',e);out.textContent='error: '+e}finally{spin.hidden=true;go.classList.remove('busy');go.disabled=false}});";

/// v0.0.13 §5c: the third example widget — the async pattern
/// itself. The button starts GREEN, turns RED and unclickable
/// (with the spinner showing) while it sleeps 2s and then POSTs
/// to /api/widget/echo, and goes back green when the POST
/// returns. Clone it for real slow POSTs: the busy state is the
/// whole trick (disable + class + spinner in a finally). The
/// schema step ad4_v7_to_v8 appends it to existing data files;
/// these constants are the single source for that step and the
/// seed.
pub const ASYNC001_ID: &str = "async001";
pub const ASYNC001_TITLE: &str = "Async button (red while a POST + sleep runs)";
pub const ASYNC001_HTML: &str = "<button id=\"go\">Run the slow POST</button> <span id=\"spin\" hidden></span> <pre id=\"out\">press the button — it turns red and unclickable until the POST returns</pre>";
pub const ASYNC001_CSS: &str = "button{padding:.4rem .8rem;border-radius:6px;cursor:pointer;background:#2e7d32;color:#fff;border:0}button.busy{background:#c62828}button:disabled{opacity:.8;cursor:wait}#spin{display:inline-block;width:14px;height:14px;border:2px solid #888;border-top-color:transparent;border-radius:50%;animation:s .7s linear infinite;vertical-align:middle}#spin[hidden]{display:none}@keyframes s{to{transform:rotate(360deg)}}";
pub const ASYNC001_JS: &str = "const go=document.getElementById('go'),spin=document.getElementById('spin'),out=document.getElementById('out');const sleep=function(ms){return new Promise(function(r){setTimeout(r,ms)})};go.addEventListener('click',async()=>{go.disabled=true;go.classList.add('busy');spin.hidden=false;const t0=Date.now();out.textContent='working... (sleeping 2s, then POSTing to /api/widget/echo)';try{await sleep(2000);const r=await fetch('/api/widget/echo',{method:'POST',body:'hello from the async widget'});if(!r.ok)throw new Error('HTTP '+r.status);const d=await r.json();console.log('echo reply:',d);out.textContent='done in '+((Date.now()-t0)/1000).toFixed(1)+'s — the server echoed: '+JSON.stringify(d)}catch(e){console.error('async demo failed:',e);out.textContent='error: '+e}finally{spin.hidden=true;go.classList.remove('busy');go.disabled=false}});";
pub const ASYNC001_HEIGHT: u32 = 130;

/// v0.0.29 item 6 — the shipped #example seed, migrated to the
/// current schema, as a raw JSON value.
///
/// This is the ONE place that reads the seed file
/// (`backend/seed/admindash4.json`, which ships at v11): it parses
/// it and runs the app's own boot migration over it
/// (`schema::migrate` with `AD4_STEPS` — the exact steps
/// `JsonFileStore::open` applies to a fresh install), so the value
/// returned here is byte-for-byte the data a fresh install boots
/// with. The "Reset to seeded defaults" handler in admin.rs
/// deserialises this into `AdmindashData` and copies the content
/// sections out of it — the seed is never duplicated by hand, in
/// code or in a test fixture, so a seed edit flows into the reset
/// automatically. Returns the migrated `Value`, not the struct:
/// model.rs owns the data shapes, store.rs owns `AdmindashData`,
/// and this helper sits below both — the caller does the
/// `serde_json::from_value` where the struct lives.
pub fn seeded_value() -> Result<Value> {
    let mut v: Value = serde_json::from_str(include_str!("../seed/admindash4.json"))?;
    crate::schema::migrate(&mut v, crate::schema::AD4_STEPS)?;
    Ok(v)
}

#[cfg(test)]
pub fn default_tree_registry() -> Vec<TreeEntry> {
    vec![
        TreeEntry::builtin(TREE_BOOKMARKS_ID, "Bookmarks", "tree"),
        TreeEntry::builtin(TREE_ADMIN_ID, "Administrative", "admin_tree"),
    ]
}

/// Make a registry whole: the two built-ins are always present
/// (added at the front, in order, when missing — a hand edit that
/// dropped one must not lose a tree), entries are deduplicated by
/// id (first wins), entries with an empty id are dropped, and a
/// built-in that lost its `nodes_key` gets it back. Existing
/// entries — names, clones — are never rewritten.
pub fn ensure_tree_registry(reg: &mut Vec<TreeEntry>) {
    let mut seen: HashSet<String> = HashSet::new();
    reg.retain(|e| !e.id.is_empty() && seen.insert(e.id.clone()));
    for (id, name, key) in [
        (TREE_BOOKMARKS_ID, "Bookmarks", "tree"),
        (TREE_ADMIN_ID, "Administrative", "admin_tree"),
    ] {
        match reg.iter_mut().find(|e| e.id == id) {
            Some(e) => {
                e.builtin = true;
                if e.nodes_key.is_empty() {
                    e.nodes_key = key.to_string();
                }
                if e.name.trim().is_empty() {
                    e.name = name.to_string();
                }
            }
            None => reg.insert(
                if id == TREE_BOOKMARKS_ID { 0 } else { 1.min(reg.len()) },
                TreeEntry::builtin(id, name, key),
            ),
        }
    }
    // Built-ins first, in nav order; clones keep their order after.
    reg.sort_by_key(|e| match e.id.as_str() {
        TREE_BOOKMARKS_ID => 0,
        TREE_ADMIN_ID => 1,
        _ => 2,
    });
}

/// The display name of a tree id ("Bookmarks" when the registry
/// has no such entry — a missing registry must never blank a nav
/// label).
pub fn registry_tree_name(reg: &[TreeEntry], id: &str) -> String {
    reg.iter()
        .find(|e| e.id == id)
        .map(|e| e.name.clone())
        .unwrap_or_else(|| match id {
            TREE_ADMIN_ID => "Administrative".to_string(),
            _ => "Bookmarks".to_string(),
        })
}

/// The name for a clone of `base` among the registry trees:
/// "X2", then "X3", … — the first name no tree already has.
/// (Clone names default to the source name + a number, so
/// cloning Bookmarks twice gives "Bookmarks2" then "Bookmarks3".)
pub fn unique_tree_name(reg: &[TreeEntry], base: &str) -> String {
    let base = base.trim();
    let base = if base.is_empty() { "Copy" } else { base };
    let mut i = 2;
    loop {
        let cand = format!("{base}{i}");
        if !reg.iter().any(|e| e.name.eq_ignore_ascii_case(&cand)) {
            return cand;
        }
        i += 1;
    }
}

/// Rename a tree (built-ins and clones alike). The name must be
/// non-empty (≤ 80 chars) and unique among trees
/// (case-insensitive) — two trees called "Links" would make the
/// nav lie about which list a pencil edits.
pub fn rename_tree_entry(reg: &mut [TreeEntry], id: &str, name: &str) -> Result<()> {
    let name = name.trim();
    if name.is_empty() {
        bail!("The tree needs a name.");
    }
    if name.chars().count() > 80 {
        bail!("The tree name is too long (80 characters max).");
    }
    if reg
        .iter()
        .any(|e| e.id != id && e.name.eq_ignore_ascii_case(name))
    {
        bail!("There is already a tree called “{name}”.");
    }
    let e = reg
        .iter_mut()
        .find(|e| e.id == id)
        .ok_or_else(|| anyhow::anyhow!("tree not found"))?;
    e.name = name.to_string();
    Ok(())
}

/// Clone a whole tree into a new registry entry. `src_nodes` is
/// the source tree's nodes (the caller reads them from `tree`,
/// `admin_tree`, or another registry entry); every node in the
/// copy gets a fresh id throughout (`clone_detached`), so the
/// clone shares nothing with the original — not ids (search
/// results and pencils address nodes by id), not timestamps.
/// `admin_only` is the clone's nav visibility, copied from the
/// source tree by the caller (Administrative's clones are
/// logged-in-only, Bookmarks' are public).
/// Returns the new tree's id. The name defaults to
/// `unique_tree_name` ("Bookmarks2"); an explicit name must be
/// unique like a rename. Undo = delete the clone (see
/// `delete_tree_entry`).
pub fn clone_tree_entry(
    reg: &mut Vec<TreeEntry>,
    src_nodes: &[Node],
    src_name: &str,
    admin_only: bool,
    name: Option<&str>,
) -> Result<String> {
    let name = match name.map(str::trim).filter(|t| !t.is_empty()) {
        Some(n) => {
            if n.chars().count() > 80 {
                bail!("The tree name is too long (80 characters max).");
            }
            if reg.iter().any(|e| e.name.eq_ignore_ascii_case(n)) {
                bail!("There is already a tree called “{n}”.");
            }
            n.to_string()
        }
        // No name given: the source name + a number ("Bookmarks2",
        // then "Bookmarks3" — see `unique_tree_name`).
        None => unique_tree_name(reg, src_name),
    };
    let nodes: Vec<Node> = src_nodes.iter().map(clone_detached).collect();
    let id = new_id();
    reg.push(TreeEntry {
        id: id.clone(),
        name,
        builtin: false,
        nodes_key: String::new(),
        nodes,
        admin_only,
    });
    Ok(id)
}

/// Delete a tree. User-created (cloned) trees only — a built-in
/// tree is refused, so "Bookmarks" / "Administrative" can never
/// be deleted out from under the nav, the search index and the
/// ButtonBoard. Deleting a clone drops its nodes with it; the
/// undo for a clone is this delete (and the whole-file history
/// snapshot the store takes before the write).
pub fn delete_tree_entry(reg: &mut Vec<TreeEntry>, id: &str) -> Result<()> {
    let pos = reg
        .iter()
        .position(|e| e.id == id)
        .ok_or_else(|| anyhow::anyhow!("tree not found"))?;
    if reg[pos].builtin {
        bail!("The built-in trees cannot be deleted — only renamed.");
    }
    reg.remove(pos);
    Ok(())
}

/// Move a node (with its whole subtree) from one tree's node list
/// to another's — the cross-tree half of the Edit Item "Move"
/// control (admin.rs `move_submit`; the same-tree case stays
/// `move_to`). `dst_parent` is a node id in `dst` (None = top
/// level of the destination tree). The caller guarantees `src`
/// and `dst` are DIFFERENT lists (same-tree moves go through
/// `move_to`, which owns the cycle check — a node cannot be its
/// own descendant in another tree). Refused: a missing node, a
/// missing destination folder, a move that would exceed
/// `MAX_DEPTH`. The moved node keeps ALL its metadata (url,
/// comments, secret, tags, New! flag + timestamp — the whole
/// `Node` is moved, not rebuilt).
/// v0.0.27: test-only — production cross-tree moves run inside a
/// `st.data.update` closure in admin.rs (one whole-file write);
/// the tests pin the helper's validation here.
#[cfg(test)]
pub fn move_node_between(
    src: &mut Vec<Node>,
    dst: &mut Vec<Node>,
    id: &str,
    dst_parent: Option<&str>,
) -> Result<()> {
    let node = find(src, id).ok_or_else(|| anyhow::anyhow!("item not found"))?;
    let src_height = height(node);
    if let Some(pid) = dst_parent {
        let dest = locate(dst, pid).ok_or_else(|| anyhow::anyhow!("destination folder not found"))?;
        if dest.len() + src_height > MAX_DEPTH {
            bail!("That move would exceed the {MAX_DEPTH}-level nesting limit.");
        }
    }
    let mut node = remove(src, id).ok_or_else(|| anyhow::anyhow!("item not found"))?;
    node.updated_at = now_iso();
    if let Err(e) = insert(dst, dst_parent, node) {
        bail!("{e:#}");
    }
    Ok(())
}

/// Make sure every node has a unique id (hand-edited files may omit them).
pub fn normalize_tree(t: &mut TreeFile) -> bool {
    fn rec(nodes: &mut [Node], seen: &mut HashSet<String>) -> bool {
        let mut changed = false;
        for n in nodes.iter_mut() {
            if n.id.is_empty() || !seen.insert(n.id.clone()) {
                n.id = new_id();
                seen.insert(n.id.clone());
                changed = true;
            }
            changed |= rec(&mut n.children, seen);
        }
        changed
    }
    rec(&mut t.nodes, &mut HashSet::new())
}

/// v0.0.14: which tree list(s) the home search searches for one
/// viewer — resolved from the two site settings by
/// `SiteConfig::search_scope`. The two trees are the Bookmarks
/// tree (data key `tree`, the old "System" tree) and the
/// Administrative tree (data key `admin_tree`, the old ButtonBoard
/// data, converted by schema step v8 -> v9).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SearchScope {
    Bookmarks,
    Administrative,
    Both,
}

impl SearchScope {
    /// The stored setting string for this scope (Manage form value).
    pub fn as_str(&self) -> &'static str {
        match self {
            SearchScope::Bookmarks => "bookmarks",
            SearchScope::Administrative => "administrative",
            SearchScope::Both => "both",
        }
    }
    /// Parse a stored setting; None = unrecognised.
    pub fn parse(v: &str) -> Option<SearchScope> {
        match v {
            "bookmarks" => Some(SearchScope::Bookmarks),
            "administrative" => Some(SearchScope::Administrative),
            "both" => Some(SearchScope::Both),
            _ => None,
        }
    }
    pub fn includes_bookmarks(&self) -> bool {
        matches!(self, SearchScope::Bookmarks | SearchScope::Both)
    }
    pub fn includes_administrative(&self) -> bool {
        matches!(self, SearchScope::Administrative | SearchScope::Both)
    }
    /// The label the search box shows for this scope.
    pub fn label(&self) -> &'static str {
        match self {
            SearchScope::Bookmarks => "Bookmarks",
            SearchScope::Administrative => "Administrative",
            SearchScope::Both => "Bookmarks + Administrative",
        }
    }
}

fn default_scope_anon() -> String {
    "bookmarks".to_string()
}
fn default_scope_user() -> String {
    // v0.0.20: logged-in users default to Bookmarks only (same as
    // visitors). The search box gains a scope toggle so they can
    // switch to Administrative or Both without a Manage visit.
    //"bookmarks".to_string()
    "both".to_string()
}

// ---------------------------------------------------------------------------
// Site configuration (data/admindash4.json -> site)
// ---------------------------------------------------------------------------

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PanelCfg {
    pub id: String,
    #[serde(default = "yes")]
    pub enabled: bool,
    #[serde(default)]
    pub title: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SiteConfig {
    #[serde(default = "default_title")]
    pub site_title: String,
    /// v0.0.19: selected site favicon URL (built-in SVG or uploaded image).
    #[serde(default = "default_favicon_url")]
    pub favicon_url: String,
    #[serde(default = "default_placeholder")]
    pub search_placeholder: String,
    /// How many previous searches the empty search box shows (v3.7).
    /// 0 hides the history entirely. Configurable on the Manage page
    /// (Site settings); clamped to 0..=50 on save. Missing in old
    /// files = 10, via serde default.
    #[serde(default = "default_history_limit")]
    pub search_history_limit: usize,
    /// v3.9 §1: whether a theme a user picks is REMEMBERED (cookie +
    /// localStorage + the user_prefs section) or the page always follows the
    /// operating system's dark/light setting. Default true (allow):
    /// a picked theme is saved and re-used on the next visit; when
    /// false the saved choice is ignored everywhere (server, first
    /// paint script, app.ts) and the OS wins. Missing in old
    /// files = true, via serde default.
    #[serde(default = "default_allow_saved_theme")]
    pub allow_saved_theme: bool,
    /// v3.16 §3: which fields the search matches. All three default
    /// true (the search matches label, URL and tags, as it always
    /// has). The Manage page (Site settings) lets an admin turn
    /// each off, but at least one must stay on — enforced in
    /// admin.rs `update_site` (server safety net) and by a guard in
    /// app.ts (the form will not let the last box be unchecked).
    /// Missing in old config.json files = true, via serde default.
    /// Keywords, the breadcrumb path and comments are NOT toggles:
    /// they are always searched too, as lower-priority matches.
    #[serde(default = "default_true")]
    pub search_match_label: bool,
    #[serde(default = "default_true")]
    pub search_match_url: bool,
    #[serde(default = "default_true")]
    pub search_match_tags: bool,
    /// v0.0.5 §2: milliseconds the mouse may leave a flyout menu
    /// before the unpinned flyouts close (the hover-close grace).
    /// Configurable on the Manage page (Site settings) as seconds
    /// (0–2); clamped to 0..=2000 on save (admin.rs `update_site`
    /// via `flyout_close_delay_ms_from_secs`). Missing in old
    /// files = 600, via serde default. The old
    /// hardcoded 200 ms is gone — app.ts reads this from the
    /// served page (`data-flyout-close-delay`) and uses it for the
    /// hover-close timer in both nav modes; the hover-OPEN delay
    /// stays 150 ms.
    #[serde(default = "default_flyout_close_delay_ms")]
    pub flyout_close_delay_ms: u32,
    #[serde(default)]
    pub panels: Vec<PanelCfg>,
    /// v0.0.2: where the navigation lives — "top" (the default: a
    /// single top navbar with System/Admin Bookmarks dropdowns and the
    /// apps) or "left" (the v0.0.1 sidebar shell). Stored in the
    /// single JSON file; old files without the field load as "top"
    /// via the serde default. Only "top" / "left" are accepted on
    /// save (admin.rs `update_site`); anything else in a hand-edited
    /// file is treated as "top" by layout.rs.
    #[serde(default = "default_navbar_position")]
    pub navbar_position: String,
    /// v0.0.15: the navbar position for LOGGED-IN users — "left",
    /// "top", or "" (empty = same as `navbar_position`, the
    /// visitors' position). Lock's convenience case: the bar sits
    /// on the left for logged-out visitors and on top once you log
    /// in (or any other mix). Default "" so existing installs keep
    /// one position for everyone until an admin splits them on
    /// the Manage page. (A per-BROWSER choice made with the
    /// nav-toggle button still wins over both, as before.)
    #[serde(default)]
    pub navbar_position_user: String,
    /// v0.0.2: the theme a visitor with NO saved choice gets —
    /// "system" (follow the OS, the default) or one of the ten theme
    /// names in prefs::THEMES. Old files without the field load as
    /// "system". This is a site default, not a saved user choice:
    /// a visitor who then picks a theme still gets their own choice
    /// (when `allow_saved_theme` is on), and when that setting is
    /// off the OS always wins over this default too.
    #[serde(default = "default_default_theme")]
    pub default_theme: String,
    /// v0.0.14: which tree list(s) the home search searches, per
    /// login state — "bookmarks" (the Bookmarks tree, the old
    /// System tree), "administrative" (the Administrative tree,
    /// the old ButtonBoard data), or "both". Defaults: logged-out
    /// visitors search Bookmarks only; logged-in users also search
    /// Bookmarks only by default (v0.0.20 — was Administrative).
    /// Logged-in users can toggle scope from the search box.
    /// Configurable on the Manage page (Site settings);
    /// anything unrecognised in a hand-edited file falls back to
    /// the default for that login state. Missing in old files =
    /// the defaults, via serde default.
    #[serde(default = "default_scope_anon")]
    pub search_scope_anon: String,
    #[serde(default = "default_scope_user")]
    pub search_scope_user: String,
    /// admindash4: admindash3's `system_preferences.json -> autosort`
    /// (true in the import). Kept for compatibility with the
    /// admindash3 import; since v0.0.14 the imported buttons live
    /// in the Administrative tree, whose order is the stored
    /// order (drag it in the tree editor). Default false.
    #[serde(default)]
    pub autosort: bool,
    /// v0.0.27 §7: the Button Board section on the home page shows
    /// EVERY button by default (the whole Bookmarks list plus, when
    /// logged in, the whole Administrative list) instead of only
    /// the first 12 Bookmarks + 6 Administrative buttons — and
    /// (v0.0.36 item 8) in one grid in the navbar's order, not
    /// split across a main grid plus an open <details> holding the
    /// rest, which put a 13th Bookmark after the Administrative
    /// tiles. Turning this off restores the subset view with its
    /// closed "Show all (N more)" <details> to expand it, so the
    /// collapsed state stays reachable from this checkbox. Site
    /// settings (Manage), not Pages & sections: it is a display
    /// default for one home section, like the search-scope
    /// defaults — not a question of whether the page exists for
    /// somebody. Default true, via `default_true` — and that serde
    /// default is what gives EXISTING installs the enabled default:
    /// an old file without the field loads as true (same pattern as
    /// `search_match_*`), so no schema step is needed. A stored
    /// explicit false still wins.
    #[serde(default = "default_true")]
    pub buttonboard_open_full_default: bool,
    /// v0.0.4: the editable global keyboard-shortcut registry.
    /// One entry per shortcut: `id` (stable, the default rows use
    /// their action as the id), `key` (e.g. "/", "?", "T", "\\",
    /// "Ctrl+K" — see `normalize_shortcut_key`), `action` (one of
    /// `SHORTCUT_ACTIONS`), `label` (the table text), `enabled`.
    /// Missing in old config.json files = the built-in defaults
    /// (see `default_shortcuts`); a stored list is sanitised on
    /// read by `effective_shortcuts`, never trusted as-is.
    #[serde(default = "default_shortcuts")]
    pub shortcuts: Vec<Shortcut>,

    // for adding a manage setting TO TOGGLE THE SEARCHSCOPE ON AND OFF!!!!
    #[serde(default)]
    pub search_scope_toggle: bool,
}
impl Default for SiteConfig {
    fn default() -> Self {
        SiteConfig {
            site_title: default_title(),
            favicon_url: default_favicon_url(),
            search_placeholder: default_placeholder(),
            search_history_limit: default_history_limit(),
            allow_saved_theme: default_allow_saved_theme(),
            search_match_label: true,
            search_match_url: true,
            search_match_tags: true,
            flyout_close_delay_ms: default_flyout_close_delay_ms(),
            panels: vec![],
            navbar_position: default_navbar_position(),
            navbar_position_user: String::new(),
            default_theme: default_default_theme(),
            shortcuts: default_shortcuts(),
            search_scope_toggle: false,
            search_scope_anon: default_scope_anon(),
            search_scope_user: default_scope_user(),
            autosort: false,
            buttonboard_open_full_default: true,
        }
    }
}

impl SiteConfig {
    /// v0.0.15: is the navbar on top for a viewer in this login
    /// state? Logged-in users use `navbar_position_user` when it
    /// is set ("left"/"top"); empty means "same as the visitors'
    /// position". Only "left" restores the sidebar; anything else
    /// is the top navbar (the long-standing read rule).
    pub fn navbar_top(&self, logged_in: bool) -> bool {
        let pos = if logged_in && !self.navbar_position_user.trim().is_empty() {
            self.navbar_position_user.as_str()
        } else {
            self.navbar_position.as_str()
        };
        pos != "left"
    }

    /// v0.0.14: the effective search scope for a viewer in this
    /// login state (see SearchScope). Unrecognised stored values
    /// fall back to the shipped defaults: Bookmarks for both
    /// visitors and logged-in users (v0.0.20).
    pub fn search_scope(&self, logged_in: bool) -> SearchScope {
        let (raw, fallback) = if logged_in {
            (self.search_scope_user.as_str(), SearchScope::Both) // IF YOU ARE LOGGED IN THEN YOU
        // ...CAN SEARCH BOTH!!!!!!!!!!!!!!!!!!
        } else {
            (self.search_scope_anon.as_str(), SearchScope::Bookmarks)
        };
        SearchScope::parse(raw).unwrap_or(fallback)
    }
}

/// One editable global keyboard shortcut (v0.0.4, stored in
/// `SiteConfig.shortcuts` in the single JSON file).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Shortcut {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub action: String,
    #[serde(default)]
    pub label: String,
    #[serde(default = "yes")]
    pub enabled: bool,
}

/// The FIXED action registry: (action id, default label). A stored
/// shortcut whose action is not in this list is ignored on read
/// (`effective_shortcuts`) and refused on save — an admin can
/// rebind keys, never invent an action, so a hand-edited config
/// cannot make a key do something the code does not know.
pub const SHORTCUT_ACTIONS: &[(&str, &str)] = &[
    ("focus-search", "Focus search"),
    (
        "open-help",
        "Keyboard shortcuts — this table on the Manage page, for editors and admins, or the /help page for everyone else. On CopyPasta, “?” opens CopyPasta help instead.",
    ),
    (
        "toggle-theme",
        "Toggle dark / light (the theme picker on Manage has all 10 themes)",
    ),
    (
        "open-login",
        "When logged out: open / close the login dialog. When logged in: open the account menu with Log out focused. As the first character in the (empty) search box it does the same instead of typing a backslash. On a Japanese Mac keyboard the same key produces ¥, which works exactly like backslash.",
    ),
    ("toggle-nav", "Toggle the navigation position (top / left)"),
    ("go-home", "Go to the home page"),
    ("go-copypasta", "Go to CopyPasta"),
    ("go-remoteshell", "Go to RemoteShell"),
    ("go-board", "Go to the Message Board"),
    ("go-kanban", "Go to Kanban"),
    ("go-widgets", "Go to Widgets"),
    ("go-links", "Go to Links"),
];

pub fn shortcut_action_label(action: &str) -> Option<&'static str> {
    SHORTCUT_ACTIONS
        .iter()
        .find(|(a, _)| *a == action)
        .map(|(_, l)| *l)
}

/// The built-in default set — EXACTLY the v0.0.3 keys and actions
/// (there was no "L" shortcut in v0.0.3: the login key is "\\",
/// search is owned by search.ts but "/" is listed here so the
/// table shows it; "T" is Shift+T — `e.key` is "T" only with
/// Shift held, a plain lowercase "t" never toggled the theme).
/// `focus-search` ("/") is dispatched by app.ts only when a search
/// box exists on the page; on the home page search.ts handles it
/// too (same focus, idempotent).
pub fn default_shortcuts() -> Vec<Shortcut> {
    vec![
        Shortcut {
            id: "focus-search".into(),
            key: "/".into(),
            action: "focus-search".into(),
            label: "Focus search".into(),
            enabled: true,
        },
        Shortcut {
            id: "open-help".into(),
            key: "?".into(),
            action: "open-help".into(),
            label: shortcut_action_label("open-help").unwrap_or("").into(),
            enabled: true,
        },
        Shortcut {
            id: "toggle-theme".into(),
            key: "T".into(),
            action: "toggle-theme".into(),
            label: shortcut_action_label("toggle-theme").unwrap_or("").into(),
            enabled: true,
        },
        Shortcut {
            id: "open-login".into(),
            key: "\\".into(),
            action: "open-login".into(),
            label: shortcut_action_label("open-login").unwrap_or("").into(),
            enabled: true,
        },
    ]
}

/// Keys a global shortcut may never take: Esc (closes dialogs),
/// Tab (focus / the dialog trap), Enter / Space / Backspace /
/// Delete (editing and activation keys), the arrow / navigation
/// keys (search-result movement), and the function keys. A single
/// printable character IS allowed — global shortcuts never fire
/// while typing in a field (the app.ts in-field guard), so a
/// printable key cannot steal typing; what it cannot do is take
/// one of these reserved keys.
fn shortcut_reserved(key: &str) -> bool {
    matches!(
        key.to_ascii_lowercase().as_str(),
        "esc"
            | "escape"
            | "tab"
            | "enter"
            | " "
            | "space"
            | "spacebar"
            | "backspace"
            | "delete"
            | "del"
            | "arrowup"
            | "arrowdown"
            | "arrowleft"
            | "arrowright"
            | "up"
            | "down"
            | "left"
            | "right"
            | "home"
            | "end"
            | "pageup"
            | "pagedown"
            | "capslock"
            | "insert"
            | "contextmenu"
            | "f1"
            | "f2"
            | "f3"
            | "f4"
            | "f5"
            | "f6"
            | "f7"
            | "f8"
            | "f9"
            | "f10"
            | "f11"
            | "f12"
    )
}

/// Canonicalise a key string ("ctrl+k" -> "Ctrl+K", "t" stays "t",
/// "T" stays "T" — case matters for a bare single character, see
/// `default_shortcuts`), or refuse it. `+`-separated modifiers
/// must be Ctrl / Alt / Shift / Meta (any case, any order,
/// duplicates dropped); the final part is the key itself. A bare
/// modifier, an empty key and a reserved key are all refused.
/// Bare single letters — INCLUDING the CopyPasta page keys "c" /
/// "n" / "d" — are allowed (v0.0.8): the conflict only exists ON
/// the CopyPasta page, and the page-local handler wins there (see
/// the precedence rule on `validate_shortcut` and in app.ts), so
/// a global "d" -> go-copypasta fires everywhere else and still
/// opens the delete-all confirm on CopyPasta itself. "?" is the
/// same shape: a default global, claimed first by CopyPasta on
/// its own page, exactly as in v0.0.3.
pub fn normalize_shortcut_key(raw: &str) -> Result<String, String> {
    let raw = raw.trim();
    // v0.0.29: ¥ is backslash on a Japanese Mac keyboard — a JP
    // admin typing the login key into the Manage form produces ¥;
    // store it as "\" so the row can match (the TS side does the
    // same in app.ts `normalizeShortcutKey`, and dispatch maps a
    // ¥ press to "\" in `eventShortcutKey`).
    let raw = if raw == "¥" { "\\" } else { raw };
    if raw.is_empty() {
        return Err("the key is empty".to_string());
    }
    let parts: Vec<&str> = raw.split('+').map(str::trim).collect();
    if parts.iter().any(|p| p.is_empty()) {
        return Err(format!("bad key “{raw}”: empty part"));
    }
    let (mods, key) = parts.split_at(parts.len() - 1);
    let key = key[0];
    if mods.is_empty()
        && matches!(
            key.to_ascii_lowercase().as_str(),
            "ctrl" | "alt" | "shift" | "meta" | "control" | "cmd" | "command"
        )
    {
        return Err(format!(
            "bad key “{raw}”: a modifier on its own is not a shortcut"
        ));
    }
    let mut canon_mods: Vec<&str> = vec![];
    for m in mods {
        let canon = match m.to_ascii_lowercase().as_str() {
            "ctrl" | "control" => "Ctrl",
            "alt" => "Alt",
            "shift" => "Shift",
            "meta" | "cmd" | "command" => "Meta",
            other => return Err(format!("bad key “{raw}”: unknown modifier “{other}”")),
        };
        if !canon_mods.contains(&canon) {
            canon_mods.push(canon);
        }
    }
    // Canonical modifier order, so "shift+ctrl+k" and "ctrl+shift+k"
    // are the same key for the duplicate check.
    canon_mods.sort_by_key(|m| match *m {
        "Ctrl" => 0,
        "Alt" => 1,
        "Shift" => 2,
        _ => 3,
    });
    // Shift is already IN a single character: "?" and "T" only
    // exist with Shift held (`e.key` is "?" / "T"), so a stored
    // "Shift+T" is just "T" and "Shift+?" is just "?" — keep
    // Shift only for named keys ("Shift+F5", "Shift+ArrowUp").
    // The TS side (app.ts `eventShortcutKey`) applies the same
    // rule, so a stored key and a pressed key always compare
    // equal. (For a digit key, bind the character actually
    // pressed — "Ctrl+%", not "Ctrl+Shift+5".)
    if key.chars().count() == 1 {
        canon_mods.retain(|m| *m != "Shift");
    }
    if shortcut_reserved(key) {
        return Err(format!(
            "“{key}” is reserved (Esc / Tab / Enter / arrows and the other navigation keys cannot be rebound)"
        ));
    }
    // No ban on the CopyPasta page keys "c" / "n" / "d" (v0.0.8):
    // the page-local handler claims them on the CopyPasta page
    // (capture phase + stopPropagation, and the app.ts guard),
    // and the global binding fires everywhere else — that split
    // is the precedence rule, not a reason to refuse the key.
    // With a modifier held, a single letter is case-insensitive
    // (Ctrl+K and Ctrl+k are the same press); bare, it is not
    // ("T" is Shift+T, "t" is a plain t — see default_shortcuts).
    let key_out = if !mods.is_empty() && key.chars().count() == 1 {
        key.to_ascii_uppercase()
    } else {
        key.to_string()
    };
    if canon_mods.is_empty() {
        Ok(key_out)
    } else {
        Ok(format!("{}+{key_out}", canon_mods.join("+")))
    }
}

/// Validate one shortcut row for saving: known action, a usable
/// key, no duplicate of another row's key (case-insensitive for
/// the duplicate check, so "t" and "T" cannot both exist).
/// `exclude_id` skips the row being edited. Returns the row to
/// store (key canonicalised, blank label filled from the action).
///
/// Precedence rule (v0.0.8): a bare "c" / "n" / "d" may be a
/// global shortcut. On the CopyPasta page the page-local key
/// wins — "c" copies, "n" opens a new card, "d" opens the
/// delete-all confirm, "?" opens CopyPasta help — and everywhere
/// else the global shortcut fires. The reserved-key ban and the
/// duplicate-key check still apply.
pub fn validate_shortcut(
    id: &str,
    key: &str,
    action: &str,
    label: &str,
    enabled: bool,
    existing: &[Shortcut],
) -> Result<Shortcut, String> {
    let label = label.trim();
    let action_label =
        shortcut_action_label(action).ok_or_else(|| format!("unknown action “{action}”"))?;
    let canon = normalize_shortcut_key(key)?;
    for other in existing {
        if other.id != id
            && normalize_shortcut_key(&other.key)
                .map(|k| k.eq_ignore_ascii_case(&canon))
                .unwrap_or(false)
        {
            return Err(format!(
                "“{canon}” is already used by “{}” ({})",
                other.label, other.id
            ));
        }
    }
    Ok(Shortcut {
        id: id.to_string(),
        key: canon,
        action: action.to_string(),
        label: if label.is_empty() {
            action_label.to_string()
        } else {
            label.to_string()
        },
        enabled,
    })
}

/// The registry the app actually uses: the stored rows, sanitised
/// row by row — a bad key, an unknown action or a duplicate is
/// dropped (the TS side logs a console warning per dropped row),
/// a disabled row is kept (it shows in the table as disabled) —
/// and then any MISSING default row is filled back in from
/// `default_shortcuts`, so a hand-edited file can never lose
/// "/" / "?" / "T" / "\\" entirely. Never panics, never empty.
pub fn effective_shortcuts(stored: &[Shortcut]) -> Vec<Shortcut> {
    let mut out: Vec<Shortcut> = vec![];
    let mut seen: Vec<String> = vec![];
    for s in stored {
        let Ok(key) = normalize_shortcut_key(&s.key) else {
            continue;
        };
        if shortcut_action_label(&s.action).is_none() {
            continue;
        }
        if seen.iter().any(|k: &String| k.eq_ignore_ascii_case(&key)) {
            continue;
        }
        seen.push(key.clone());
        out.push(Shortcut {
            id: s.id.clone(),
            key,
            action: s.action.clone(),
            label: if s.label.trim().is_empty() {
                shortcut_action_label(&s.action).unwrap_or("").to_string()
            } else {
                s.label.clone()
            },
            enabled: s.enabled,
        });
    }
    for d in default_shortcuts() {
        // Fill a missing default back in — but only when its KEY
        // is still free. A stored row that already took "/" (with
        // another id/action) means the admin deliberately rebound
        // that key; adding the default too would leave two rows
        // with one key, and the first would always win.
        if !out.iter().any(|s| s.id == d.id)
            && !seen.iter().any(|k: &String| k.eq_ignore_ascii_case(&d.key))
        {
            seen.push(d.key.clone());
            out.push(d);
        }
    }
    out
}

// v0.0.34: the tab favicon IS the generated PNG
// (/static/favicon.png, 48x48, scripts/make-favicon.py).
// History: v0.0.33 made it the generated ICO
// (/static/favicon.ico) to replace the Lucide "home" SVG — a
// thin stroke="currentColor" outline that all but disappears
// as a tab icon on a dark tab bar, which is exactly what Lock
// reported ("I see an icon in the navbar but not in the
// browser tab"). The ICO was measured working in the sandbox
// (stock Chromium 157 and real Brave 158, fresh and upgrade
// profiles, default Shields — fetched, decoded, stored in the
// profile's Favicons DB), yet Lock's Brave still shows a
// globe while Firefox shows the icon, so the cause lives in
// his long-lived profile (or his Brave version), not in the
// file. The PNG at a NEW URL fixes both halves without
// diagnosing his profile: PNG is decoded identically by
// every browser's favicon path (no ICO-container decoding
// at all), and the new URL forces every browser to treat the
// icon as brand-new — fresh fetch, fresh icon_id, fresh
// mapping — bypassing any stale mapping the profile holds
// for the ICO URL. The navbar brand keeps using the same URL
// (the v0.0.19 design: one image, favicon + brand); the PNG
// renders in the 20x20 brand box via object-fit: contain, and
// the harness asserts it still loads there. The ICO is still
// generated (BMP/DIB-encoded since v0.0.34) and still served
// at /favicon.ico for browsers that request the default path,
// and the picker still offers it as a deliberate choice. A
// file with no favicon_url key loads this default via serde;
// a file that already STORES the old default needs the
// v21->v22 schema step in schema.rs (the store persists the
// whole struct, so the old default is baked into live files).
fn default_favicon_url() -> String {
    "/static/favicon.png".to_string()
}

fn default_title() -> String {
    "admindash4".into()
}
fn default_placeholder() -> String {
    // v0.0.6: the placeholder is just "Search…" — the old
    // "Search everything… press / to search" is rewritten to this
    // by the v6->v7 schema migration in schema.rs `ad4_v6_to_v7`,
    // so existing installs get the new text too.
    "Search…".into()
}

fn default_history_limit() -> usize {
    // v3.7: how many previous searches the empty search box shows.
    10
}
fn default_allow_saved_theme() -> bool {
    // v3.9 §1: saved themes are allowed by default.
    true
}

fn default_true() -> bool {
    // v3.16 §3: the search matches label, URL and tags by default.
    true
}

fn default_flyout_close_delay_ms() -> u32 {
    // v0.0.5 §2: how long an unpinned flyout waits after the mouse
    // leaves the menu system before closing (600 ms).
    600
}

/// Convert the Manage form's seconds value (0–2) to the stored
/// milliseconds, clamped to 0..=2000. Returns None for a
/// non-finite value (NaN / ±inf) — the caller refuses that with a
/// 400 instead of storing a nonsense delay. A non-numeric value
/// never reaches here: axum's Form deserialisation rejects the
/// whole post first.
pub fn flyout_close_delay_ms_from_secs(secs: f64) -> Option<u32> {
    if !secs.is_finite() {
        return None;
    }
    Some((secs.clamp(0.0, 2.0) * 1000.0).round() as u32)
}

fn default_navbar_position() -> String {
    // v0.0.2: the top navbar was the default shell.
    // v0.0.13: the LEFT navbar is the default (Lock's call). The
    // schema step ad4_v7_to_v8 flips a stored "top" from the old
    // default era to "left" once; a position chosen afterwards
    // in Manage is never touched again.
    "left".into()
}

fn default_default_theme() -> String {
    // v0.0.2: new visitors follow the OS until they pick a theme.
    "system".into()
}

// ---------------------------------------------------------------------------
// Tree operations (all id based; paths are index vectors)
// ---------------------------------------------------------------------------

pub fn locate(nodes: &[Node], id: &str) -> Option<Vec<usize>> {
    fn rec(nodes: &[Node], id: &str, path: &mut Vec<usize>) -> bool {
        for (i, n) in nodes.iter().enumerate() {
            path.push(i);
            if n.id == id || rec(&n.children, id, path) {
                return true;
            }
            path.pop();
        }
        false
    }
    let mut p = Vec::new();
    if rec(nodes, id, &mut p) {
        Some(p)
    } else {
        None
    }
}

fn get_at<'a>(nodes: &'a [Node], path: &[usize]) -> Option<&'a Node> {
    let (first, rest) = path.split_first()?;
    let n = nodes.get(*first)?;
    if rest.is_empty() {
        Some(n)
    } else {
        get_at(&n.children, rest)
    }
}

pub fn find<'a>(nodes: &'a [Node], id: &str) -> Option<&'a Node> {
    get_at(nodes, &locate(nodes, id)?)
}

/// The Vec that holds the children of the node at `path` (empty path = root list).
fn vec_at_mut<'a>(root: &'a mut Vec<Node>, path: &[usize]) -> Option<&'a mut Vec<Node>> {
    let mut cur = root;
    for &i in path {
        cur = &mut cur.get_mut(i)?.children;
    }
    Some(cur)
}

/// The read-only twin of `vec_at_mut` (v3.9 §6: the clone confirm
/// modal needs the siblings to suggest a unique copy name).
pub fn vec_at<'a>(root: &'a [Node], path: &[usize]) -> Option<&'a [Node]> {
    let mut cur: &[Node] = root;
    for &i in path {
        cur = &cur.get(i)?.children;
    }
    Some(cur)
}

pub fn find_mut<'a>(root: &'a mut Vec<Node>, id: &str) -> Option<&'a mut Node> {
    let p = locate(root, id)?;
    let (last, parent) = p.split_last()?;
    vec_at_mut(root, parent)?.get_mut(*last)
}

pub fn height(n: &Node) -> usize {
    1 + n.children.iter().map(height).max().unwrap_or(0)
}

fn subtree_ids(n: &Node, out: &mut HashSet<String>) {
    out.insert(n.id.clone());
    for c in &n.children {
        subtree_ids(c, out);
    }
}

pub fn remove(root: &mut Vec<Node>, id: &str) -> Option<Node> {
    let p = locate(root, id)?;
    let (last, parent) = p.split_last()?;
    let v = vec_at_mut(root, parent)?;
    (*last < v.len()).then(|| v.remove(*last))
}

pub fn insert(root: &mut Vec<Node>, parent: Option<&str>, node: Node) -> Result<()> {
    let ppath = match parent {
        Some(pid) => match locate(root, pid) {
            Some(p) => p,
            None => bail!("parent node not found"),
        },
        None => vec![],
    };
    if ppath.len() + height(&node) > MAX_DEPTH {
        bail!("Nesting is limited to {MAX_DEPTH} levels.");
    }
    match vec_at_mut(root, &ppath) {
        Some(v) => {
            v.push(node);
            Ok(())
        }
        None => bail!("parent node not found"),
    }
}

/// Move `id` (with its whole subtree) to be the last child of `parent` (None = top level).
pub fn move_to(root: &mut Vec<Node>, id: &str, parent: Option<&str>) -> Result<()> {
    let src_path = locate(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let src_height = height(get_at(root, &src_path).unwrap());
    if let Some(pid) = parent {
        let dest = locate(root, pid).ok_or_else(|| anyhow::anyhow!("destination not found"))?;
        if dest.starts_with(&src_path) {
            bail!("An item cannot be moved under itself or one of its children.");
        }
        if dest.len() + src_height > MAX_DEPTH {
            bail!("That move would exceed the {MAX_DEPTH}-level nesting limit.");
        }
    } else if src_height > MAX_DEPTH {
        bail!("Too deep.");
    }
    let mut node = remove(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    // Moving to another parent changes the item: stamp it.
    node.updated_at = now_iso();
    insert(root, parent, node)
}

/// Valid destinations for moving `id`: (node id, label with breadcrumb).
pub fn destinations(root: &[Node], id: &str) -> Vec<(String, String)> {
    let mut banned = HashSet::new();
    let src_height = match find(root, id) {
        Some(n) => {
            subtree_ids(n, &mut banned);
            height(n)
        }
        None => return vec![],
    };
    let mut flat = vec![];
    flatten(root, &mut vec![], &mut flat);
    flat.into_iter()
        .filter(|f| f.node.kind == NodeKind::Link && !banned.contains(&f.node.id))
        .filter(|f| f.depth + src_height <= MAX_DEPTH)
        .map(|f| {
            let mut label = f.crumbs.join(" › ");
            if !label.is_empty() {
                label.push_str(" › ");
            }
            label.push_str(&f.node.title);
            (f.node.id.clone(), label)
        })
        .collect()
}

/// The name for a clone of `base` among `siblings`: "X (copy)",
/// then "X (copy 2)", "X (copy 3)", … — the first name no sibling
/// already has. Used by the clone confirm modal (v3.9 §6) to prefill
/// the rename field, and by `clone_node` itself when no name is
/// given, so repeated clones never collide.
pub fn unique_copy_title(siblings: &[Node], base: &str) -> String {
    let first = format!("{base} (copy)");
    if !siblings.iter().any(|n| n.title == first) {
        return first;
    }
    let mut i = 2;
    loop {
        let cand = format!("{base} (copy {i})");
        if !siblings.iter().any(|n| n.title == cand) {
            return cand;
        }
        i += 1;
    }
}

/// Clone a node (with all its children) and insert the copy right
/// after the original. `title` overrides the copy's name; when it
/// is None or blank, `unique_copy_title` names it.
/// Clone `id` (with its whole subtree) and insert the copy right
/// after the original. Returns the new copy's id (v3.13 §2 — the
/// handler puts it in the X-EU-Node-Id header so the client can
/// reveal + flash the copy, just like a fresh add).
pub fn clone_node(root: &mut Vec<Node>, id: &str, title: Option<&str>) -> Result<String> {
    fn reid(n: &mut Node) {
        n.id = new_id();
        // The copy (and its children) are new records: fresh stamp.
        n.updated_at = now_iso();
        n.children.iter_mut().for_each(reid);
    }
    let p = locate(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let (last, parent) = p.split_last().unwrap();
    let siblings = vec_at_mut(root, parent).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let base = siblings[*last].title.clone();
    let mut copy = siblings[*last].clone();
    reid(&mut copy);
    copy.title = match title.map(str::trim).filter(|t| !t.is_empty()) {
        Some(t) => t.to_string(),
        None => unique_copy_title(siblings, &base),
    };
    let new_id = copy.id.clone();
    siblings.insert(*last + 1, copy);
    Ok(new_id)
}

/// Move `id` (with its whole subtree) to position `index` among the
/// children of `parent` (None = top level). This is what drag-and-drop
/// in the tree editor calls (POST /admin/nodes/{id}/place) and what
/// the Button Board's drag endpoint calls (POST /admin/nodes/{id}/drag).
/// `index` is in POST-REMOVAL coordinates: the position in the list
/// as it stands AFTER the source node is taken out. Both clients send
/// it that way (the tree-drag client computes it; the ButtonBoard
/// client converts its displayed-list index before POSTing — see
/// pages.rs `dropInfo`). It is clamped to the end of the destination
/// list, and dropping a node in its old spot is a no-op. See the unit
/// tests below.
///
/// v0.0.27 — why the contract is post-removal: the old no-op check
/// (`index == last || index == last + 1`, pre-removal `last`) swallowed
/// a downward move by exactly one sibling (a client sending the
/// post-removal index for "one slot down" hit `last + 1` and got a
/// silent no-op), while the same index inserted one slot too far when
/// it did move. One coordinate system, stated here, ends that.
pub fn place(root: &mut Vec<Node>, id: &str, parent: Option<&str>, index: usize) -> Result<()> {
    let src_path = locate(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let src_height = height(get_at(root, &src_path).unwrap());
    // Validate against the *pre-removal* paths (cycle + depth), but do
    // not keep the destination path: removing the source can shift the
    // indices in it (e.g. moving a later sibling under an earlier one),
    // so the parent is re-located by id *after* the removal below.
    match parent {
        Some(pid) => {
            let dest = locate(root, pid).ok_or_else(|| anyhow::anyhow!("destination not found"))?;
            if dest.starts_with(&src_path) {
                bail!("An item cannot be moved under itself or one of its children.");
            }
            if dest.len() + src_height > MAX_DEPTH {
                bail!("That move would exceed the {MAX_DEPTH}-level nesting limit.");
            }
        }
        None => {}
    }
    // Same parent, same position (post-removal coordinates): no-op.
    // In post-removal coordinates the node's old slot IS `last` —
    // inserting there puts it back where it was — so ONLY `index ==
    // last` is a no-op. `last + 1` is a real move: one slot down.
    // (The old check treated `last + 1` as a no-op too, which
    // silently swallowed every down-by-one drag.)
    let (last, src_parent) = src_path.split_last().unwrap();
    let dest_path_before = match parent {
        Some(pid) => locate(root, pid).unwrap_or_default(),
        None => vec![],
    };
    if src_parent == dest_path_before.as_slice() && *last == index {
        return Ok(());
    }
    let mut node = remove(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    // Moving to another parent (or position) changes the item: stamp it.
    node.updated_at = now_iso();
    let dest_path = match parent {
        Some(pid) => locate(root, pid).ok_or_else(|| anyhow::anyhow!("destination not found"))?,
        None => vec![],
    };
    let dest =
        vec_at_mut(root, &dest_path).ok_or_else(|| anyhow::anyhow!("destination not found"))?;
    let at = index.min(dest.len());
    dest.insert(at, node);
    Ok(())
}

/// v0.0.23: a deep copy of `n` with fresh ids throughout — the
/// detached half of a clone that may land in the OTHER tree (the
/// Button Board's Alt-drop clone). `clone_node` is the in-place
/// version (copy lands next to the original in the same list).
pub fn clone_detached(n: &Node) -> Node {
    fn reid(n: &mut Node) {
        n.id = new_id();
        n.updated_at = now_iso();
        n.children.iter_mut().for_each(reid);
    }
    let mut copy = n.clone();
    reid(&mut copy);
    copy
}

/// v0.0.23: insert an already-detached `node` under `parent`
/// (None = top level) at position `index` among the destination's
/// children (clamped to the end). The placement half of a
/// cross-tree drag: the caller validates the destination and the
/// depth first (see `place` for the same-tree version, which also
/// removes the source).
pub fn insert_at(
    root: &mut Vec<Node>,
    parent: Option<&str>,
    index: usize,
    node: Node,
) -> Result<()> {
    let dest_path = match parent {
        Some(pid) => locate(root, pid).ok_or_else(|| anyhow::anyhow!("destination not found"))?,
        None => vec![],
    };
    if dest_path.len() + height(&node) > MAX_DEPTH {
        bail!("That move would exceed the {MAX_DEPTH}-level nesting limit.");
    }
    let dest =
        vec_at_mut(root, &dest_path).ok_or_else(|| anyhow::anyhow!("destination not found"))?;
    let at = index.min(dest.len());
    dest.insert(at, node);
    Ok(())
}

/// Move a node one step earlier (-1) or later (+1) among its siblings.
pub fn shift(root: &mut Vec<Node>, id: &str, delta: isize) -> Result<()> {
    let p = locate(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let (last, parent) = p.split_last().unwrap();
    let siblings = vec_at_mut(root, parent).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let to = *last as isize + delta;
    if to >= 0 && (to as usize) < siblings.len() {
        siblings.swap(*last, to as usize);
    }
    Ok(())
}

pub struct Flat<'a> {
    pub node: &'a Node,
    pub crumbs: Vec<&'a str>,
    /// 1 = top level
    pub depth: usize,
}

pub fn flatten<'a>(nodes: &'a [Node], crumbs: &mut Vec<&'a str>, out: &mut Vec<Flat<'a>>) {
    for n in nodes {
        out.push(Flat {
            node: n,
            crumbs: crumbs.clone(),
            depth: crumbs.len() + 1,
        });
        crumbs.push(&n.title);
        flatten(&n.children, crumbs, out);
        crumbs.pop();
    }
}

/// "#a, b  #c" -> ["a","b","c"] (deduplicated, no leading '#')
/// Parse space/comma-separated hashtags. Leading `#` is stripped;
/// tags shorter than 4 letters are dropped (admindash3 parity,
/// v0.0.20). Case-insensitive de-dupe.
pub fn parse_words(s: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for w in s.split(|c: char| c.is_whitespace() || c == ',') {
        let w = w.trim().trim_start_matches('#');
        if w.chars().count() >= 4 && !out.iter().any(|x| x.eq_ignore_ascii_case(w)) {
            out.push(w.to_string());
        }
    }
    out
}

// ---------------------------------------------------------------------------
// admindash4 additions: apps registry, CopyPasta, RemoteShell.
// These types live in model.rs (with the tree + site types) because the
// single-file store (store.rs `AdmindashData`) holds all of them, and
// every page handler reads them through `AppState`.
// ---------------------------------------------------------------------------

/// One app's visibility (v0.0.5): the three-visibility-columns
/// model that replaces the old per-app `enabled` flag (on the
/// registry) plus the per-app `*_hidden` flags (on SiteConfig).
/// This is the ONE home for visibility: `apps[].visibility` in the
/// single JSON file, next to the app it describes — the Manage
/// "Pages & sections" table edits it, and the nav, the home page,
/// the per-page route checks and the search index all read it
/// through `AppEntry::visibility` below, so they can never disagree.
///
///   * `homepage` — the app's home-page section shows on home
///     (the board / widgets / links panel). Home is the SAME for
///     logged-out and logged-in
///     visitors: there is only one `<main>`, so this flag has no
///     anon/logged-in split. For apps with no home section
///     (CopyPasta, RemoteShell, Kanban) it is the "show on home"
///     box anyway (off by default) — it does not hide the page.
///   * `navbar_anon` — the app's nav link shows to visitors who
///     are NOT logged in.
///   * `navbar_logged_in` — the nav link shows to logged-in users.
///
/// ROUTE RULE (the same everywhere): a route serves a viewer when
/// it is reachable FOR THAT VIEWER — `homepage ||
/// navbar_visible(viewer)`. Home serves everyone (there is only
/// one `<main>`); a navbar flag serves only its login state. So
/// RemoteShell's default (homepage false, anon false, logged_in
/// true) 404s for anonymous visitors by URL too, not just in the
/// nav — "hidden when logged out" means hidden, not just unlinked.
/// All three off is OFF for everyone: the route 404s, and the app
/// contributes nothing to search. (The search rule is the same
/// formula — see `search_visible` — so search never finds a page
/// its viewer could not open.)
///
/// A missing `visibility` object (a hand-edited v6 file, or an app
/// entry predating the field) loads as all-true — fully visible,
/// the same "missing = enabled" rule the old `enabled` flag had.
/// A missing app entry entirely loads as `default_visibility(id)`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct AppVisibility {
    #[serde(default = "yes")]
    pub homepage: bool,
    #[serde(default = "yes")]
    pub navbar_anon: bool,
    #[serde(default = "yes")]
    pub navbar_logged_in: bool,
}

impl Default for AppVisibility {
    fn default() -> Self {
        AppVisibility {
            homepage: true,
            navbar_anon: true,
            navbar_logged_in: true,
        }
    }
}

impl AppVisibility {
    /// True when at least one column is on — the app exists for
    /// somebody. All three off is OFF (see the route rule above).
    pub fn any_on(self) -> bool {
        self.homepage || self.navbar_anon || self.navbar_logged_in
    }

    /// True when every column is off — the route 404s for everyone.
    pub fn is_off(self) -> bool {
        !self.any_on()
    }

    /// Whether this viewer sees the app in the nav: anonymous
    /// visitors get `navbar_anon`, logged-in users get
    /// `navbar_logged_in`. (Home is the same for both — see above.)
    pub fn navbar_visible(self, logged_in: bool) -> bool {
        if logged_in {
            self.navbar_logged_in
        } else {
            self.navbar_anon
        }
    }

    /// The route rule for this viewer: the page serves when its
    /// home section is on (home serves everyone) or its nav link
    /// is on for this login state.
    pub fn reachable_for(self, logged_in: bool) -> bool {
        self.homepage || self.navbar_visible(logged_in)
    }

    /// Whether this viewer can FIND the app through search: the
    /// nav link for their login state, or the home section (which
    /// shows to everyone when on). An app that is all-off is
    /// findable by nobody; an app that is only on for logged-in
    /// users is findable by nobody while logged out. Same formula
    /// as `reachable_for`, on purpose: search never finds a page
    /// its viewer could not open.
    pub fn search_visible(self, logged_in: bool) -> bool {
        self.reachable_for(logged_in)
    }
}

/// One entry of the apps registry (`admindash4.json -> apps`).
/// The top navbar renders apps in `order` (see layout.rs
/// `nav_apps`); `route` is the app's home path.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AppEntry {
    pub id: String,
    pub name: String,
    pub route: String,
    #[serde(default)]
    pub visibility: AppVisibility,
    #[serde(default)]
    pub order: usize,
}

impl AppEntry {
    /// The shipped defaults (v0.0.5), per app id. Note RemoteShell:
    /// its nav link is hidden from logged-out visitors by DEFAULT
    /// (`navbar_anon: false`) — Lock asked for that explicitly — so
    /// a fresh install (and a v0.0.4 file migrated with
    /// `remoteshell_hidden: false`) both hide RemoteShell from the
    /// nav until someone logs in. An unknown id loads as fully
    /// visible (the old "missing = enabled" rule).
    pub fn default_visibility(id: &str) -> AppVisibility {
        match id {
            "copypasta" => AppVisibility {
                homepage: false,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            "remoteshell" => AppVisibility {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            "board" => AppVisibility {
                homepage: true,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            "widgets" => AppVisibility {
                homepage: true,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            "kanban" => AppVisibility {
                homepage: false,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            // v0.0.14: Links is OFF the homepage by default (Lock:
            // a fresh home shows only Message Board + Widgets).
            "links" => AppVisibility {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            // v0.0.20: Button Board — visual grid over the bookmark
            // trees (Bookmarks + Administrative). Navbar for both
            // visitors and logged-in users; not a home panel.
            "buttonboard" => AppVisibility {
                homepage: false,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            // v0.0.30: DNS/DHCP Cleaner — ALL OFF by default.
            // Hidden until an admin checks at least one box in
            // Manage → Pages & sections, exactly like every other
            // app (v0.0.28 shipped navbar_logged_in: true, so the
            // row *claimed* to be on while the v0.0.29 master-flag
            // filter in layout::nav_apps hid it from both navs
            // whenever the master flag was off — the checkbox
            // looked broken; see the v0.0.30 navbar fix). An
            // explicit arm (not the all-true `_` fallback):
            // deleting the apps row must never silently make the
            // cleaner fully public — without this arm a missing
            // row would load as homepage + navbar for everyone,
            // including anonymous visitors, which for a page that
            // can write DHCP reservations would be a real hole.
            "dns-dhcp-cleaner" => AppVisibility {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: false,
            },
            _ => AppVisibility::default(),
        }
    }

    /// An app's visibility: the stored row when present, the
    /// shipped default for that id when the registry has no row
    /// for it at all (a hand-edited file that predates an app must
    /// not silently lose a page).
    pub fn visibility(id: &str, apps: &[AppEntry]) -> AppVisibility {
        // v0.0.23: the id match is case-insensitive — a hand-edited
        // or once-migrated row spelled `buttonBoard` must not
        // silently read as "no such app" (which defaults every
        // column off and made a ticked homepage flag look ignored).
        // The v11->v12 schema step canonicalises stored ids; this
        // is the belt-and-braces for files that skip it.
        apps.iter()
            .find(|a| a.id.eq_ignore_ascii_case(id))
            .map(|a| a.visibility)
            .unwrap_or_else(|| Self::default_visibility(id))
    }

    /// Route rule, any viewer: the route exists at all when any
    /// column is on (see `AppVisibility::any_on`). Page handlers
    /// use `reachable_for` for the viewer in front of them; API
    /// endpoints use this — the v0.0.4 rule, where an API only
    /// checked the app was on at all.
    pub fn is_reachable(id: &str, apps: &[AppEntry]) -> bool {
        Self::visibility(id, apps).any_on()
    }

    /// Nav rule for this viewer (see `AppVisibility::navbar_visible`).
    pub fn navbar_visible(id: &str, apps: &[AppEntry], logged_in: bool) -> bool {
        Self::visibility(id, apps).navbar_visible(logged_in)
    }

    /// Search rule for this viewer (see `AppVisibility::search_visible`).
    pub fn search_visible(id: &str, apps: &[AppEntry], logged_in: bool) -> bool {
        Self::visibility(id, apps).search_visible(logged_in)
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CopyKind {
    #[default]
    Note,
    File,
}

/// One CopyPasta item. `content` holds a note's text; a file item
/// keeps its bytes under `data/copypasta/files/<id>-<filename>` and
/// `content` empty. `expires_at` is RFC 3339 or None (never expires);
/// favourites are never auto-expired (Meteor rule, kept).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct CopyItem {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub kind: CopyKind,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub language: String,
    #[serde(default)]
    pub favorite: bool,
    #[serde(default)]
    pub protected: bool,
    #[serde(default)]
    pub created_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub filename: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub size: Option<u64>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct CopyPastaFile {
    #[serde(default)]
    pub items: Vec<CopyItem>,
}

/// One RemoteShell command button. `method` is one of
/// "bash" | "ssh-key" | "ssh-password" | "powershell" (validated in
/// remoteshell.rs). No password is ever stored here: ssh-password
/// takes the password per request, and it is never logged.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct RemoteCommand {
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub target: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub command: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct RemoteGroup {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub commands: Vec<RemoteCommand>,
}

/// One finished RemoteShell run (last 50 kept, newest first).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct RemoteJob {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub target: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub stdout: String,
    #[serde(default)]
    pub stderr: String,
    #[serde(default)]
    pub rc: i32,
    #[serde(default)]
    pub error_msg: String,
    #[serde(default)]
    pub started_at: String,
    #[serde(default)]
    pub finished_at: String,
    /// v0.0.3: saved-host id this job ran on ("" for an ad-hoc target)
    /// and the tags copied from the host / saved command at run time.
    #[serde(default)]
    pub host: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct RemoteShellFile {
    #[serde(default)]
    pub groups: Vec<RemoteGroup>,
    #[serde(default)]
    pub jobs: Vec<RemoteJob>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ssh_key_path: Option<String>,
    /// v0.0.3: saved hosts (no password is ever stored here — the
    /// user types it per run or uses a key), host groups, and saved
    /// commands/scripts. See remoteshell.rs for the model.
    #[serde(default)]
    pub hosts: Vec<RemoteHost>,
    #[serde(default)]
    pub host_groups: Vec<RemoteHostGroup>,
    #[serde(default)]
    pub saved_commands: Vec<SavedCommand>,
}

// ---------------------------------------------------------------------------
// DNS/DHCP Cleaner (v0.0.28) — the `dns_dhcp` top-level section of
// admindash4.json. ALL values are placeholders the admin replaces
// (example.local / dc01.example.local / dhcp01.example.local /
// 10.0.0.0/16) — the real infrastructure names from the original
// PowerShell script are NEVER seeded here, in docs, or in tests.
//
// CREDENTIALS: the WinRM credential is stored in PLAIN TEXT here
// (homelab rule, same as AdFile) because the cleaner must run
// unattended — there is no per-run password prompt for a scheduled
// or background step. By default (`use_ad_service_account:
// false`) the cleaner uses its OWN typed username/password
// below; checking the box reuses the AdFile username/password
// from /admin/ad instead. The password is never logged and
// never appears in a run record.
// ---------------------------------------------------------------------------

/// One site (the PS1's `choose_site` — four sites, each with its own
/// DNS server, DHCP server, two forward zones and a network). The
/// excluded prefixes are config-driven per site (the PS1 hardcoded
/// a different exclusion list per site inside steps 9/10); an IP
/// whose address starts with one of them is skipped by the DNS
/// steps, e.g. infrastructure ranges that must never be flagged.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DnsDhcpSite {
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub dns_server: String,
    #[serde(default)]
    pub dhcp_server: String,
    #[serde(default)]
    pub zone1: String,
    #[serde(default)]
    pub zone2: String,
    /// The site network, e.g. "10.0.0.0/16". Step 2 scans it, and
    /// it is also one of the scopes `scope_for_ip` matches against.
    #[serde(default)]
    pub network: String,
    #[serde(default)]
    pub excluded_prefixes: Vec<String>,
}

impl Default for DnsDhcpSite {
    fn default() -> Self {
        DnsDhcpSite {
            key: "site-a".into(),
            label: "Site A (placeholder — replace)".into(),
            dns_server: "dc01.example.local".into(),
            dhcp_server: "dhcp01.example.local".into(),
            zone1: "example.local".into(),
            zone2: "example.local".into(),
            network: "10.0.0.0/16".into(),
            excluded_prefixes: vec!["192.168.".into(), "172.24.".into()],
        }
    }
}

/// One DNS or DHCP server the cleaner may talk to (WinRM target).
/// A DHCP server also names its failover group, so step 3 knows
/// which partner `Invoke-DhcpServerv4FailoverReplication` replicates
/// to — the PS1 replicated with no group name at all.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DnsDhcpServer {
    #[serde(default)]
    pub name: String,
    /// Only used for DHCP servers: the failover-group / partner name.
    #[serde(default)]
    pub failover_group: String,
}

/// WinRM credential for the cleaner. Default: the cleaner's own
/// typed `username`/`password` below (`use_ad_service_account`
/// is false). Check the box to reuse the AD service account
/// from /admin/ad (AdFile) instead.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DnsDhcpCreds {
    #[serde(default)]
    pub use_ad_service_account: bool,
    #[serde(default)]
    pub username: String,
    /// Plain text (homelab rule). Never logged, never in run records.
    #[serde(default)]
    pub password: String,
}

impl Default for DnsDhcpCreds {
    fn default() -> Self {
        DnsDhcpCreds { use_ad_service_account: false, username: String::new(), password: String::new() }
    }
}

/// One finding row in a run record. `reviewed` is the admin
/// working through a list one at a time (persisted on the run).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DnsDhcpFinding {
    #[serde(default)]
    pub hostname: String,
    #[serde(default)]
    pub ip: String,
    #[serde(default)]
    pub mac: String,
    #[serde(default)]
    pub zone: String,
    #[serde(default)]
    pub scope: String,
    #[serde(default)]
    pub detail: String,
    #[serde(default)]
    pub reviewed: bool,
    /// Which run record this finding belongs to, and its index in
    /// that run's findings — so the frontend's "reviewed" checkbox
    /// can persist against the right run even when a job (steps 1,
    /// 2, run-all) aggregates findings from several runs. Set by
    /// `finish_run` in dnsdhcp/mod.rs; empty/0 for hand-built rows.
    #[serde(default)]
    pub run_id: String,
    #[serde(default)]
    pub run_index: usize,
}

/// One planned step-3 reservation (the dry-run list). Shown to the
/// admin BEFORE anything is created, and executed one by one only
/// after the confirm modal (typed scope + backup checkbox).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DnsDhcpPlanned {
    #[serde(default)]
    pub hostname: String,
    #[serde(default)]
    pub ip: String,
    #[serde(default)]
    pub mac: String,
    #[serde(default)]
    pub scope: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub failover_target: String,
    #[serde(default)]
    pub result: String,
}

/// The pre-change snapshot for a step-3 (mutating) run
/// (v0.0.30): taken BEFORE step 3 creates anything, by running
/// the DHCP + DNS export scripts over WinRM and recording what
/// they returned (counts + when), plus the system-backup stamps
/// taken before the first create and after the run finished.
/// The exports themselves are the same data the step-3 dry-run
/// compares (see `snapshot_*_script` in apps/dnsdhcp/mod.rs):
///   * DHCP: `Export-DhcpServer` scope dump, realised as
///     `Get-DhcpServerv4Scope` + `Get-DhcpServerv4Reservation` +
///     `Get-DhcpServerv4Lease` per scope, answered as JSON.
///   * DNS: `Get-DnsServerZone` + `Get-DnsServerResourceRecord`
///     (A + PTR) per zone, answered as JSON.
/// The full export JSON is NOT stored here (a big site's export
/// is far larger than a run record should be) — the counts +
/// the before/after system-backup stamps are the restore path:
/// the stamps name folders in `data/backups/` (the whole
/// dataset, byte-identical restore), and the counts prove the
/// snapshot saw the same data the dry-run planned against. All
/// fields serde-default, so older run records read as "no
/// snapshot" — no schema step.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DnsDhcpSnapshot {
    #[serde(default)]
    pub taken_at: String,
    #[serde(default)]
    pub dns_a: usize,
    #[serde(default)]
    pub ptr: usize,
    #[serde(default)]
    pub reservations: usize,
    #[serde(default)]
    pub leases: usize,
    /// What the DHCP export ran (human-readable, for the run
    /// record + the page's "snapshot taken" line).
    #[serde(default)]
    pub dhcp_export: String,
    /// What the DNS export ran.
    #[serde(default)]
    pub dns_export: String,
    /// System-backup folder stamp taken BEFORE the first create
    /// (empty when the snapshot itself failed — then the run
    /// never starts, see step3_execute).
    #[serde(default)]
    pub backup_before: String,
    /// System-backup folder stamp taken AFTER the run finished
    /// (empty on a stopped/failed run — the after-state is the
    /// partial one, and the before-backup is the restore path).
    #[serde(default)]
    pub backup_after: String,
}

/// One cleaner step run (the run history, newest first, capped at
/// 50 — the RemoteJob pattern). Findings are capped at 1000
/// entries; `finding_total` is the true count when capped.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DnsDhcpRun {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub step: u8,
    #[serde(default)]
    pub step_name: String,
    #[serde(default)]
    pub site: String,
    #[serde(default)]
    pub started_at: String,
    #[serde(default)]
    pub finished_at: String,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub counts: serde_json::Value,
    #[serde(default)]
    pub error: String,
    #[serde(default)]
    pub findings: Vec<DnsDhcpFinding>,
    #[serde(default)]
    pub finding_total: usize,
    #[serde(default)]
    pub planned: Vec<DnsDhcpPlanned>,
    /// Step 3 only: "stopped at item N" when a create failed.
    #[serde(default)]
    pub stopped_at: Option<usize>,
    /// Step 3 only: the pre-change snapshot (v0.0.30). None /
    /// default on every other step and on older records.
    #[serde(default)]
    pub snapshot: Option<DnsDhcpSnapshot>,
}

/// How many cleaner runs are kept (RemoteJob keeps 50; same rule).
pub const DNS_DHCP_RUNS_KEEP: usize = 50;
/// Findings stored per run record (the total is always shown).
pub const DNS_DHCP_FINDINGS_KEEP: usize = 1000;

/// The fetched baseline (v0.0.29): the last successful explicit
/// "Fetch DNS" / "Fetch DHCP" for one site. A step's Run button is
/// disabled until its prerequisite fetch is recorded here — the
/// disabled-with-reason state is the enforcement, and the server
/// refuses a run whose fetch is missing, so a step can never run
/// on data that was never fetched. All fields default (missing in
/// an older file = never fetched), so no schema step is needed:
/// a v17 file deserializes with an empty baseline.
/// `site` is the active-site key the fetch ran against — a fetch
/// for another site does not unlock steps for this one, and saving
/// connection settings that change the servers/sites/scopes clears
/// the baseline (see `connection_fields_changed` in
/// apps/dnsdhcp/mod.rs).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DnsDhcpBaseline {
    #[serde(default)]
    pub site: String,
    #[serde(default)]
    pub dns_fetched_at: String,
    #[serde(default)]
    pub dns_a: usize,
    #[serde(default)]
    pub ptr: usize,
    #[serde(default)]
    pub dhcp_fetched_at: String,
    #[serde(default)]
    pub reservations: usize,
    #[serde(default)]
    pub leases: usize,
    /// v0.0.32 (schema v20) — the fetched RECORDS themselves, not
    /// just the counts. Counts cannot carry per-zone counts or the
    /// rows an Excel backup needs, which is how a 0-A fetch hid
    /// behind one global number (Lock's "0 A records, 171 PTR"):
    /// the per-zone counts are derived from these vecs at display
    /// time, and the Excel export reads them straight from here.
    /// The count fields above are still written for backward
    /// compat (and so an old reader can still show the totals).
    /// A v19 file reads with empty vecs (serde defaults) and the
    /// v19->v20 step writes the empty keys in explicitly.
    #[serde(default)]
    pub dns_a_records: Vec<DnsA>,
    #[serde(default)]
    pub ptr_records: Vec<PtrRec>,
    #[serde(default)]
    pub reservation_records: Vec<DhcpRes>,
    #[serde(default)]
    pub lease_records: Vec<DhcpLease>,
    /// Forward zones the DNS export found on the server
    /// (enumerated, not configured — v0.0.32 recursive fetch).
    #[serde(default)]
    pub dns_zones: Vec<String>,
    /// Reverse zones the PTR export found on the server.
    #[serde(default)]
    pub reverse_zones: Vec<String>,
    /// Configured zone1/zone2 names that do NOT exist on the
    /// server (deduped). A fetch that silently returns 0 for a
    /// misspelled zone is the v0.0.31 bug — this list is what the
    /// fetch response and the status line warn about in plain
    /// words instead.
    #[serde(default)]
    pub missing_zones: Vec<String>,
}

impl DnsDhcpBaseline {
    pub fn dns_fetched_for(&self, site: &str) -> bool {
        !self.dns_fetched_at.is_empty() && self.site == site
    }
    pub fn dhcp_fetched_for(&self, site: &str) -> bool {
        !self.dhcp_fetched_at.is_empty() && self.site == site
    }

    /// Per-zone A counts, in first-seen zone order: ("zone",
    /// count). Derived from the stored records, so a reload shows
    /// the same breakdown the fetch returned — never a single
    /// global number that can hide a 0.
    pub fn dns_a_by_zone(&self) -> Vec<(String, usize)> {
        count_by_key(self.dns_a_records.iter().map(|r| r.zone.clone()))
    }
    /// Per-zone PTR counts, same shape.
    pub fn ptr_by_zone(&self) -> Vec<(String, usize)> {
        count_by_key(self.ptr_records.iter().map(|r| r.zone.clone()))
    }
    /// Per-scope reservation counts (scope "" = a record whose
    /// export carried no scope, shown as "(no scope)").
    pub fn reservations_by_scope(&self) -> Vec<(String, usize)> {
        count_by_key(self.reservation_records.iter().map(|r| r.scope.clone()))
    }
    /// Per-scope lease counts.
    pub fn leases_by_scope(&self) -> Vec<(String, usize)> {
        count_by_key(self.lease_records.iter().map(|r| r.scope.clone()))
    }
}

/// Count values by key, preserving first-seen order (so the
/// display order is stable and matches the fetch order, not
/// alphabetical — the zone the admin configured first reads
/// first). An empty key counts under "" and the caller labels it.
fn count_by_key(keys: impl Iterator<Item = String>) -> Vec<(String, usize)> {
    let mut order: Vec<String> = vec![];
    let mut counts: Vec<usize> = vec![];
    for k in keys {
        match order.iter().position(|x| *x == k) {
            Some(i) => counts[i] += 1,
            None => {
                order.push(k);
                counts.push(1);
            }
        }
    }
    order.into_iter().zip(counts).collect()
}

/// The whole `dns_dhcp` section. `enabled` is the cleaner's OWN
/// switch (the page's Settings section); the page additionally
/// requires the AD page's `cleaner_enabled` switch (AdFile) and
/// the apps row — all three must allow, see dnsdhcp/mod.rs
/// `cleaner_gate`. `runs` is the run history (see DnsDhcpRun).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DnsDhcpFile {
    #[serde(default = "yes")]
    pub enabled: bool,
    #[serde(default)]
    pub domain: String,
    #[serde(default)]
    pub sites: Vec<DnsDhcpSite>,
    #[serde(default)]
    pub active_site: String,
    #[serde(default)]
    pub dns_servers: Vec<DnsDhcpServer>,
    #[serde(default)]
    pub dhcp_servers: Vec<DnsDhcpServer>,
    /// Scan ranges for step 2, in CIDR form (defaults to the
    /// active site's network when empty).
    #[serde(default)]
    pub scan_ranges: Vec<String>,
    /// DHCP scopes, in CIDR form, for longest-prefix scope lookup
    /// (never derived as /24 from an IP — the PS1 bug).
    #[serde(default)]
    pub scopes: Vec<String>,
    #[serde(default)]
    pub creds: DnsDhcpCreds,
    #[serde(default = "default_ping_concurrency")]
    pub ping_concurrency: usize,
    #[serde(default = "default_ping_timeout")]
    pub ping_timeout_secs: u64,
    /// Last explicit Fetch DNS / Fetch DHCP (v0.0.29, optional —
    /// a v17 file has none and reads as "never fetched").
    #[serde(default)]
    pub baseline: DnsDhcpBaseline,
    #[serde(default)]
    pub runs: Vec<DnsDhcpRun>,
}

fn default_ping_concurrency() -> usize {
    20
}

fn default_ping_timeout() -> u64 {
    2
}

impl Default for DnsDhcpFile {
    fn default() -> Self {
        DnsDhcpFile {
            enabled: true,
            domain: "example.local".into(),
            sites: vec![DnsDhcpSite::default()],
            active_site: "site-a".into(),
            dns_servers: vec![DnsDhcpServer { name: "dc01.example.local".into(), failover_group: String::new() }],
            dhcp_servers: vec![DnsDhcpServer { name: "dhcp01.example.local".into(), failover_group: "dhcp-failover".into() }],
            // v0.0.30: the "subnet to ping" default is
            // 192.168.0.0/24 (was the 10.0.0.0/16 site network —
            // a /16 sweeps 256 /24 chunks in step 2). The site
            // network stays 10.0.0.0/16; only the scan default
            // changed. The v16->v17 schema step inserts the same
            // value for files that have no dns_dhcp section yet.
            scan_ranges: vec!["192.168.0.0/24".into()],
            // Placeholder DHCP scope: the 10.0.1.0/24 scope inside
            // the 10.0.0.0/16 site network (a /16 is a network, not
            // a DHCP scope — longest-prefix lookup would otherwise
            // hand step 3 a ScopeId of 10.0.0.0).
            scopes: vec!["10.0.1.0/24".into()],
            creds: DnsDhcpCreds::default(),
            ping_concurrency: 20,
            ping_timeout_secs: 2,
            baseline: DnsDhcpBaseline::default(),
            runs: vec![],
        }
    }
}

impl DnsDhcpFile {
    /// The active site (falls back to the first site, then the
    /// built-in placeholder site, so a hand-edited file with an
    /// empty `sites` list still yields a usable config).
    pub fn active_site_cfg(&self) -> DnsDhcpSite {
        self.sites
            .iter()
            .find(|s| s.key == self.active_site)
            .cloned()
            .or_else(|| self.sites.first().cloned())
            .unwrap_or_default()
    }

    /// All scopes `scope_for_ip` matches against: the configured
    /// `scopes` plus every site network (deduped).
    pub fn all_scopes(&self) -> Vec<String> {
        let mut out: Vec<String> = self.scopes.clone();
        for s in &self.sites {
            if !s.network.trim().is_empty() && !out.contains(&s.network) {
                out.push(s.network.clone());
            }
        }
        out
    }
}

/// v0.0.3: a saved RemoteShell host. Passwords are NEVER stored:
/// ssh-password runs ask for the password each time (or use a key).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct RemoteHost {    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub hostname: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

/// v0.0.3: a named group of saved hosts (run on every host in it).
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct RemoteHostGroup {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub host_ids: Vec<String>,
    #[serde(default)]
    pub tags: Vec<String>,
}

/// v0.0.3: a saved command or multi-line script, loadable later.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct SavedCommand {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub is_script: bool,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub target_host: String,
    #[serde(default)]
    pub target_group: String,
    #[serde(default)]
    pub created_at: String,
    #[serde(default)]
    pub updated_at: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn navbar_top_per_login_state() {
        // v0.0.15: "" for the logged-in position = same as visitors.
        let mut site = SiteConfig {
            navbar_position: "left".into(),
            ..Default::default()
        };
        assert!(!site.navbar_top(false));
        assert!(!site.navbar_top(true));
        site.navbar_position_user = "top".into();
        assert!(!site.navbar_top(false), "visitors keep the base position");
        assert!(site.navbar_top(true), "logged-in users get their own");
        site.navbar_position = "top".into();
        site.navbar_position_user = "left".into();
        assert!(site.navbar_top(false));
        assert!(!site.navbar_top(true));
    }

    fn n(title: &str, kids: Vec<Node>) -> Node {
        let mut x = Node::new(title);
        x.id = title.to_string();
        x.children = kids;
        x
    }

    #[test]
    fn move_and_cycle() {
        let mut t = vec![n("a", vec![n("b", vec![n("c", vec![])])]), n("d", vec![])];
        assert!(move_to(&mut t, "a", Some("c")).is_err());
        assert!(move_to(&mut t, "a", Some("a")).is_err());
        move_to(&mut t, "b", Some("d")).unwrap();
        assert_eq!(locate(&t, "c"), Some(vec![1, 0, 0]));
        move_to(&mut t, "c", None).unwrap();
        assert_eq!(locate(&t, "c"), Some(vec![2]));
    }

    #[test]
    fn depth_limit() {
        let mut deep = n("l6", vec![]);
        for i in (1..MAX_DEPTH).rev() {
            deep = n(&format!("l{i}"), vec![deep]);
        }
        let mut t = vec![deep, n("x", vec![])];
        assert!(move_to(&mut t, "x", Some("l6")).is_err());
        assert!(insert(&mut t, Some("l6"), n("y", vec![])).is_err());
    }

    #[test]
    fn place_moves_to_index() {
        let mut t = vec![n("a", vec![]), n("b", vec![]), n("c", vec![])];
        place(&mut t, "c", None, 0).unwrap();
        assert_eq!(t[0].title, "c");
        place(&mut t, "a", Some("b"), 0).unwrap();
        assert_eq!(locate(&t, "a"), Some(vec![1, 0]));
        // cycle + depth are still refused
        assert!(place(&mut t, "b", Some("a"), 0).is_err());
        // dropping in the same spot is a no-op, not an error
        place(&mut t, "c", None, 0).unwrap();
        assert_eq!(t[0].title, "c");
    }

    /// v0.0.27: a downward move by exactly one sibling is a REAL
    /// move, not a no-op — the pre-fix no-op check swallowed it
    /// (the ButtonBoard drag bug: dragging a tile one slot down
    /// did nothing). Post-removal coordinates: [a, b, c, d], move
    /// b down one = insert at 2 after removal ([a, c, d]).
    #[test]
    fn place_moves_down_by_one() {
        let mut t = vec![n("a", vec![]), n("b", vec![]), n("c", vec![]), n("d", vec![])];
        place(&mut t, "b", None, 2).unwrap();
        assert_eq!(
            t.iter().map(|n| n.title.as_str()).collect::<Vec<_>>(),
            vec!["a", "c", "b", "d"]
        );
        // And moving it back up one works the same way.
        place(&mut t, "b", None, 1).unwrap();
        assert_eq!(
            t.iter().map(|n| n.title.as_str()).collect::<Vec<_>>(),
            vec!["a", "b", "c", "d"]
        );
    }

    #[test]
    fn clone_and_shift() {
        let mut t = vec![n("a", vec![n("b", vec![])]), n("z", vec![])];
        clone_node(&mut t, "a", None).unwrap();
        assert_eq!(t.len(), 3);
        assert_eq!(t[1].title, "a (copy)");
        assert_ne!(t[1].id, "a");
        shift(&mut t, "z", -1).unwrap();
        assert_eq!(t[1].title, "z");
    }

    /// v0.0.23: the cross-tree drag halves — a detached clone has
    /// fresh ids throughout, and insert_at places it under a
    /// parent at a clamped index (and refuses too-deep drops).
    #[test]
    fn drag_clone_detached_and_insert_at() {
        let src = vec![n("a", vec![n("b", vec![])])];
        let copy = clone_detached(&src[0]);
        assert_ne!(copy.id, "a");
        assert_ne!(copy.children[0].id, "b");
        assert_eq!(copy.title, "a");
        let mut dst = vec![n("folder", vec![n("x", vec![])])];
        insert_at(&mut dst, Some("folder"), 99, copy).unwrap();
        let folder = &dst[0];
        assert_eq!(folder.children.len(), 2);
        assert_eq!(folder.children[1].title, "a");
        assert_eq!(folder.children[1].children[0].title, "b");
        assert!(insert_at(&mut dst, Some("missing"), 0, n("q", vec![])).is_err());
    }

    /// v3.5 §5: new-tab is the default. A node without the field
    /// loads as `true`; an explicit `false` is honoured (the
    /// per-item checkbox can still turn it off for one item).
    #[test]
    fn new_window_defaults_to_true() {
        assert!(
            Node::new("x").new_window,
            "Node::new must default to a new tab"
        );
        let without: Node =
            serde_json::from_str(r#"{"title":"x","url":"https://example.com"}"#).unwrap();
        assert!(
            without.new_window,
            "a saved node without the field must load as true"
        );
        let explicit: Node =
            serde_json::from_str(r#"{"title":"x","url":"https://example.com","new_window":false}"#)
                .unwrap();
        assert!(!explicit.new_window, "an explicit false must be kept");
    }

    /// v3.8 §5: timestamps. A new node is stamped, the stamp parses
    /// as RFC 3339, `short_time` renders it, and an old node without
    /// the field loads with an empty stamp instead of failing.
    #[test]
    fn timestamps() {
        let n = Node::new("x");
        assert!(!n.updated_at.is_empty(), "Node::new must stamp updated_at");
        assert!(
            chrono::DateTime::parse_from_rfc3339(&n.updated_at).is_ok(),
            "stamp must be RFC 3339"
        );
        assert!(
            short_time(&n.updated_at).ends_with(" UTC"),
            "short_time must render a UTC label"
        );
        assert_eq!(
            short_time("not-a-date"),
            "not-a-date",
            "an unparsable stamp is shown as-is"
        );
        let old: Node =
            serde_json::from_str(r#"{"title":"x","url":"https://example.com"}"#).unwrap();
        assert!(
            old.updated_at.is_empty(),
            "a saved node without the field must load with an empty stamp"
        );
        let json = serde_json::to_string(&n).unwrap();
        assert!(
            json.contains("\"updated_at\""),
            "a stamped node must serialise the field"
        );
    }

    /// v3.9 §6: unique copy names. The first clone is "X (copy)",
    /// the next is "X (copy 2)", and so on — and `clone_node` uses
    /// the same generator when no name is given, so repeated clones
    /// (from the tree row modal or the edit modal's Clone button)
    /// never collide.
    #[test]
    fn unique_copy_titles() {
        let sibs = vec![n("Storage", vec![]), n("Docs", vec![])];
        assert_eq!(unique_copy_title(&sibs, "Storage"), "Storage (copy)");
        let mut sibs = sibs;
        sibs.push(n("Storage (copy)", vec![]));
        assert_eq!(unique_copy_title(&sibs, "Storage"), "Storage (copy 2)");
        sibs.push(n("Storage (copy 2)", vec![]));
        assert_eq!(unique_copy_title(&sibs, "Storage"), "Storage (copy 3)");
        // Cloning twice through clone_node names them in order.
        // (Each copy lands right after the original, so the newest
        // clone is first — compare the set of titles, not positions.)
        let mut t = vec![n("Storage", vec![n("Ceph", vec![])])];
        clone_node(&mut t, "Storage", None).unwrap();
        clone_node(&mut t, "Storage", None).unwrap();
        fn titles_of(t: &[Node]) -> Vec<String> {
            t.iter().map(|x| x.title.clone()).collect()
        }
        assert!(
            titles_of(&t).contains(&"Storage (copy)".to_string()),
            "first clone: {:?}",
            titles_of(&t)
        );
        assert!(
            titles_of(&t).contains(&"Storage (copy 2)".to_string()),
            "second clone: {:?}",
            titles_of(&t)
        );
        let copy = t.iter().find(|x| x.title == "Storage (copy)").unwrap();
        assert_eq!(copy.children.len(), 1, "the child comes along");
        assert_ne!(copy.id, "Storage", "the copy gets a fresh id");
        // An explicit name wins, and a blank one falls back.
        clone_node(&mut t, "Storage", Some("My copy")).unwrap();
        assert!(
            titles_of(&t).contains(&"My copy".to_string()),
            "explicit name: {:?}",
            titles_of(&t)
        );
        clone_node(&mut t, "Storage", Some("   ")).unwrap();
        assert!(
            titles_of(&t).contains(&"Storage (copy 3)".to_string()),
            "blank name falls back to the next unique name: {:?}",
            titles_of(&t)
        );
    }

    /// v0.0.2: the new SiteConfig fields. A fresh default was the
    /// top navbar with the OS theme for new visitors; v0.0.13 made
    /// the LEFT navbar the default. An old JSON file without either
    /// field loads the same way (serde defaults), and explicit
    /// values survive a round-trip.
    #[test]
    fn site_config_navbar_and_default_theme() {
        let d = SiteConfig::default();
        assert_eq!(
            d.navbar_position, "left",
            "the left navbar is the default (v0.0.13)"
        );
        assert_eq!(
            d.default_theme, "system",
            "new visitors follow the OS by default"
        );
        assert_eq!(
            d.favicon_url, "/static/favicon.png",
            "the default dashboard favicon is the generated PNG (v0.0.34: the ICO stayed a globe in Lock's Brave; the PNG at a new URL bypasses his profile's stale mapping)"
        );
        // An old file (no new fields at all) loads as the defaults.
        let old: SiteConfig = serde_json::from_str(r#"{"site_title":"x"}"#).unwrap();
        assert_eq!(
            old.navbar_position, "left",
            "an old file without the field loads as left (v0.0.13)"
        );
        assert_eq!(
            old.default_theme, "system",
            "an old file without the field loads as system"
        );
        assert_eq!(
            old.favicon_url, "/static/favicon.png",
            "an old file without favicon_url keeps the default icon"
        );
        assert_eq!(old.site_title, "x", "the other fields still load");
        // Explicit values round-trip.
        let json = serde_json::to_string(&SiteConfig {
            navbar_position: "left".into(),
            default_theme: "ocean".into(),
            ..SiteConfig::default()
        })
        .unwrap();
        let back: SiteConfig = serde_json::from_str(&json).unwrap();
        assert_eq!(back.navbar_position, "left");
        assert_eq!(back.default_theme, "ocean");
    }

    /// v0.0.5: the three-visibility-columns defaults (see
    /// `AppEntry::default_visibility`): the shipped table, exactly.
    /// A missing app entry loads as its default; an unknown id loads
    /// as fully visible; a stored row round-trips. The shortcut
    /// registry still defaults to the v0.0.3 set.
    #[test]
    fn app_visibility_defaults() {
        use AppVisibility as V;
        // v0.0.14: the ButtonBoard app is gone (its data is the
        // Administrative tree now) — an unknown id loads as fully
        // visible, the "missing = enabled" rule.
        assert_eq!(
            AppEntry::default_visibility("copypasta"),
            V {
                homepage: false,
                navbar_anon: true,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("remoteshell"),
            V {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: true
            },
            "RemoteShell hides from the nav when logged out, by default"
        );
        assert_eq!(
            AppEntry::default_visibility("board"),
            V {
                homepage: true,
                navbar_anon: true,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("widgets"),
            V {
                homepage: true,
                navbar_anon: false,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("kanban"),
            V {
                homepage: false,
                navbar_anon: true,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("links"),
            V {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: true
            },
            "v0.0.14: Links off the homepage by default"
        );
        assert_eq!(
            AppEntry::default_visibility("something-new"),
            V {
                homepage: true,
                navbar_anon: true,
                navbar_logged_in: true
            },
            "an unknown id is fully visible"
        );
        // v0.0.28: the cleaner has an EXPLICIT arm — a missing row
        // must NOT fall through to the all-true `_` default above.
        // v0.0.30: the arm is ALL OFF — hidden by default until
        // an admin checks a box in Manage (v0.0.28 shipped
        // navbar_logged_in: true, which claimed "on" while the
        // master-flag nav filter hid it anyway).
        assert_eq!(
            AppEntry::default_visibility("dns-dhcp-cleaner"),
            V {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: false
            },
            "cleaner: all off by default — hidden until a Manage box is checked"
        );
        let apps: Vec<AppEntry> = vec![];
        assert!(
            !AppEntry::visibility("dns-dhcp-cleaner", &apps).reachable_for(false),
            "cleaner: anon gets no page even with no registry row"
        );
        assert!(
            !AppEntry::visibility("dns-dhcp-cleaner", &apps).reachable_for(true),
            "cleaner: logged in gets no page with no registry row either (all-off default)"
        );
        assert!(
            AppEntry::visibility("dns-dhcp-cleaner", &apps).is_off(),
            "cleaner: the all-off default is OFF, so the route 404s for everyone"
        );
        // v0.0.28: the placeholder config — all example values, the
        // cleaner's own credentials by default (v0.0.35: the AD
        // service account is NOT reused unless the box is checked),
        // runs empty.
        let cfg = DnsDhcpFile::default();
        assert!(cfg.enabled, "cleaner config defaults on (gates decide)");
        assert_eq!(cfg.domain, "example.local");
        assert_eq!(cfg.active_site_cfg().dns_server, "dc01.example.local");
        assert_eq!(cfg.active_site_cfg().dhcp_server, "dhcp01.example.local");
        assert!(!cfg.creds.use_ad_service_account, "v0.0.35: the AD service account is opt-in, not the default");
        assert!(cfg.creds.password.is_empty(), "no override password seeded");
        // v0.0.30: the scan default is 192.168.0.0/24 (the site
        // network is still 10.0.0.0/16 — all_scopes still sees it).
        assert_eq!(cfg.scan_ranges, vec!["192.168.0.0/24".to_string()], "subnet to ping defaults to 192.168.0.0/24");
        assert!(cfg.all_scopes().contains(&"10.0.0.0/16".to_string()));
        assert!(cfg.runs.is_empty());
        // A missing registry row loads as that id's default, and the
        // route/search/nav rules follow from it.
        let apps: Vec<AppEntry> = vec![];
        assert_eq!(
            AppEntry::visibility("remoteshell", &apps),
            V {
                homepage: false,
                navbar_anon: false,
                navbar_logged_in: true
            }
        );
        assert!(
            AppEntry::is_reachable("remoteshell", &apps),
            "one flag on means the app exists for somebody"
        );
        assert!(
            !AppEntry::visibility("remoteshell", &apps).reachable_for(false),
            "anon: no RemoteShell page, by URL as well as in the nav"
        );
        assert!(
            AppEntry::visibility("remoteshell", &apps).reachable_for(true),
            "logged in: the RemoteShell page serves"
        );
        assert!(
            !AppEntry::navbar_visible("remoteshell", &apps, false),
            "anon: no RemoteShell nav link"
        );
        assert!(
            AppEntry::navbar_visible("remoteshell", &apps, true),
            "logged in: RemoteShell nav link shows"
        );
        assert!(
            !AppEntry::search_visible("remoteshell", &apps, false),
            "anon: RemoteShell is not findable in search either"
        );
        assert!(AppEntry::search_visible("remoteshell", &apps, true));
        // All three off is OFF: no route, no nav, no search, for anyone.
        let off = V {
            homepage: false,
            navbar_anon: false,
            navbar_logged_in: false,
        };
        assert!(off.is_off());
        assert!(!off.any_on());
        assert!(!off.navbar_visible(false) && !off.navbar_visible(true));
        assert!(!off.reachable_for(false) && !off.reachable_for(true));
        assert!(!off.search_visible(false) && !off.search_visible(true));
        // A stored row round-trips (including the new field), and an
        // entry without the field loads as fully visible.
        let e = AppEntry {
            id: "board".into(),
            name: "Message Board".into(),
            route: "/board".into(),
            visibility: V {
                homepage: true,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            order: 4,
        };
        let json = serde_json::to_string(&e).unwrap();
        assert!(
            json.contains("\"visibility\""),
            "the field must serialise: {json}"
        );
        let back: AppEntry = serde_json::from_str(&json).unwrap();
        assert_eq!(back.visibility, e.visibility);
        let no_field: AppEntry = serde_json::from_str(
            r#"{"id":"board","name":"Message Board","route":"/board","order":4}"#,
        )
        .unwrap();
        assert_eq!(
            no_field.visibility,
            V::default(),
            "a row without the field loads as fully visible"
        );
        // The shortcut defaults are untouched by the visibility change.
        let d = SiteConfig::default();
        assert_eq!(d.shortcuts.len(), 4, "defaults are /, ?, T, \\");
        assert_eq!(
            d.shortcuts
                .iter()
                .map(|s| s.key.as_str())
                .collect::<Vec<_>>(),
            vec!["/", "?", "T", "\\"]
        );
        let old: SiteConfig = serde_json::from_str(r#"{"site_title":"x"}"#).unwrap();
        assert_eq!(
            old.shortcuts.len(),
            4,
            "an old file without the field loads the defaults"
        );
    }

    /// v0.0.4: key validation — reserved keys, bad modifiers and
    /// duplicates are refused; modifier order and case do not
    /// matter for the duplicate check. v0.0.8: the bare CopyPasta
    /// page keys "c" / "n" / "d" are ALLOWED as globals — the
    /// page-local handler wins on the CopyPasta page (see the
    /// precedence rule on `validate_shortcut`), so "d" bound to
    /// go-copypasta navigates everywhere else.
    #[test]
    fn shortcut_key_validation() {
        // v0.0.29: a bare ¥ stores as the backslash key.
        assert_eq!(normalize_shortcut_key("¥").unwrap(), "\\");
        assert!(normalize_shortcut_key("Esc").is_err(), "Esc is reserved");
        assert!(normalize_shortcut_key("Tab").is_err(), "Tab is reserved");
        assert!(
            normalize_shortcut_key("ArrowDown").is_err(),
            "arrows are reserved"
        );
        assert!(
            normalize_shortcut_key("Enter").is_err(),
            "Enter is reserved"
        );
        assert_eq!(
            normalize_shortcut_key("D").unwrap(),
            "D",
            "capital D is the letter, not the Delete key (that reports e.key \"Delete\")"
        );
        assert_eq!(
            normalize_shortcut_key("c").unwrap(),
            "c",
            "c is allowed now (CopyPasta claims it first on its own page)"
        );
        assert_eq!(normalize_shortcut_key("n").unwrap(), "n");
        assert_eq!(
            normalize_shortcut_key("d").unwrap(),
            "d",
            "d is allowed now: the key Lock asked for"
        );
        assert!(
            normalize_shortcut_key("Ctrl").is_err(),
            "a bare modifier is not a shortcut"
        );
        assert!(normalize_shortcut_key("Foo+K").is_err(), "unknown modifier");
        assert!(normalize_shortcut_key("").is_err(), "empty key");
        assert_eq!(normalize_shortcut_key("ctrl+k").unwrap(), "Ctrl+K");
        assert_eq!(
            normalize_shortcut_key("shift+ctrl+k").unwrap(),
            "Ctrl+K",
            "Shift is already in a single character, so it drops out"
        );
        assert_eq!(
            normalize_shortcut_key("Shift+T").unwrap(),
            "T",
            "Shift+T is just T"
        );
        assert_eq!(
            normalize_shortcut_key("Shift+?").unwrap(),
            "?",
            "Shift+? is just ?"
        );
        assert_eq!(
            normalize_shortcut_key("T").unwrap(),
            "T",
            "a bare letter keeps its case: T is Shift+T"
        );
        assert_eq!(normalize_shortcut_key("t").unwrap(), "t");
        assert!(
            normalize_shortcut_key("?").is_ok(),
            "? stays allowed (CopyPasta claims it first on its own page)"
        );
        // Duplicates: "t" vs "T" collide, and so do two Ctrl+K spellings.
        let existing = default_shortcuts();
        assert!(
            validate_shortcut("x", "t", "go-home", "", true, &existing).is_err(),
            "t collides with the default T"
        );
        assert!(validate_shortcut("x", "Ctrl+K", "go-home", "", true, &existing).is_ok());
        let with_k = {
            let mut v = existing.clone();
            v.push(validate_shortcut("k1", "Ctrl+K", "go-home", "", true, &v).unwrap());
            v
        };
        assert!(
            validate_shortcut("x", "ctrl+k", "go-board", "", true, &with_k).is_err(),
            "Ctrl+K twice, different spelling"
        );
        assert!(validate_shortcut("x", "G", "go-home", "", true, &existing).is_ok());
        assert!(
            validate_shortcut("x", "/", "go-home", "", true, &existing).is_err(),
            "a duplicate global key is refused"
        );
        assert!(
            validate_shortcut("x", "G", "not-an-action", "", true, &existing).is_err(),
            "unknown action refused"
        );
        // v0.0.8: the exact row Lock asked for — "d" + go-copypasta
        // validates, and so do the other two CopyPasta page keys.
        assert!(
            validate_shortcut("x", "d", "go-copypasta", "", true, &existing).is_ok(),
            "d -> go-copypasta must validate"
        );
        assert!(validate_shortcut("x", "c", "go-board", "", true, &existing).is_ok());
        assert!(validate_shortcut("x", "n", "go-kanban", "", true, &existing).is_ok());
        // …but "d" and "D" still collide with each other: the
        // duplicate check is case-insensitive for bare letters.
        let with_d = {
            let mut v = existing.clone();
            v.push(validate_shortcut("d1", "d", "go-copypasta", "", true, &v).unwrap());
            v
        };
        assert!(
            validate_shortcut("x", "D", "go-board", "", true, &with_d).is_err(),
            "D collides with a stored d"
        );
    }

    /// v0.0.4: a malformed stored registry is sanitised row by
    /// row — bad key, unknown action and duplicate dropped, the
    /// rest kept — and any missing default row is filled back in,
    /// so the result is never empty and never loses the defaults.
    #[test]
    fn effective_shortcuts_ignores_malformed_rows() {
        let stored = vec![
            Shortcut {
                id: "a".into(),
                key: "G".into(),
                action: "go-home".into(),
                label: "Home".into(),
                enabled: true,
            },
            Shortcut {
                id: "b".into(),
                key: "Esc".into(),
                action: "go-board".into(),
                label: "bad key".into(),
                enabled: true,
            },
            Shortcut {
                id: "c".into(),
                key: "H".into(),
                action: "nope".into(),
                label: "bad action".into(),
                enabled: true,
            },
            Shortcut {
                id: "d".into(),
                key: "g".into(),
                action: "go-kanban".into(),
                label: "duplicate of G".into(),
                enabled: true,
            },
            Shortcut {
                id: "e".into(),
                key: "J".into(),
                action: "go-links".into(),
                label: "".into(),
                enabled: false,
            },
        ];
        let eff = effective_shortcuts(&stored);
        assert!(
            eff.iter().any(|s| s.id == "a" && s.key == "G"),
            "the good row survives"
        );
        assert!(
            !eff.iter().any(|s| s.id == "b"),
            "the reserved-key row is dropped"
        );
        assert!(
            !eff.iter().any(|s| s.id == "c"),
            "the unknown-action row is dropped"
        );
        assert!(
            !eff.iter().any(|s| s.id == "d"),
            "the duplicate-key row is dropped"
        );
        let e = eff.iter().find(|s| s.id == "e").unwrap();
        assert!(!e.enabled, "a disabled row is kept, not dropped");
        assert_eq!(
            e.label, "Go to Links",
            "a blank label is filled from the action"
        );
        for d in default_shortcuts() {
            assert!(
                eff.iter().any(|s| s.id == d.id),
                "missing default {} is filled back in",
                d.id
            );
        }
        // An explicitly empty stored list still yields the defaults.
        assert_eq!(effective_shortcuts(&[]).len(), 4);
        // A stored row that took a default's key keeps it: the
        // default is NOT added alongside it (two rows, one key).
        let stolen = effective_shortcuts(&[Shortcut {
            id: "x".into(),
            key: "/".into(),
            action: "go-home".into(),
            label: "steals /".into(),
            enabled: true,
        }]);
        assert_eq!(
            stolen.iter().filter(|s| s.key == "/").count(),
            1,
            "one row owns /: {stolen:?}"
        );
        assert!(
            !stolen.iter().any(|s| s.id == "focus-search"),
            "the displaced default is not duplicated: {stolen:?}"
        );
        assert!(
            stolen.iter().any(|s| s.id == "open-help"),
            "the other defaults still fill in: {stolen:?}"
        );
    }

    /// v0.0.5 §2: the flyout close delay defaults to 600 ms, an
    /// old file without the field loads as 600, explicit values
    /// round-trip, and the seconds→ms conversion clamps to
    /// 0..=2000 (a non-finite value is refused, not stored).
    #[test]
    fn site_config_flyout_close_delay() {
        let d = SiteConfig::default();
        assert_eq!(
            d.flyout_close_delay_ms, 600,
            "the default close grace is 600 ms"
        );
        let old: SiteConfig = serde_json::from_str(r#"{"site_title":"x"}"#).unwrap();
        assert_eq!(
            old.flyout_close_delay_ms, 600,
            "an old file without the field loads as 600 ms"
        );
        let json = serde_json::to_string(&SiteConfig {
            flyout_close_delay_ms: 0,
            ..SiteConfig::default()
        })
        .unwrap();
        let back: SiteConfig = serde_json::from_str(&json).unwrap();
        assert_eq!(
            back.flyout_close_delay_ms, 0,
            "0 ms (close at once) round-trips"
        );
        assert_eq!(flyout_close_delay_ms_from_secs(0.6), Some(600));
        assert_eq!(flyout_close_delay_ms_from_secs(2.0), Some(2000));
        assert_eq!(flyout_close_delay_ms_from_secs(0.0), Some(0));
        assert_eq!(
            flyout_close_delay_ms_from_secs(5.0),
            Some(2000),
            "above 2 s clamps to 2000 ms"
        );
        assert_eq!(
            flyout_close_delay_ms_from_secs(-1.0),
            Some(0),
            "below 0 clamps to 0 ms"
        );
        assert_eq!(
            flyout_close_delay_ms_from_secs(0.1234),
            Some(123),
            "rounded to whole ms"
        );
        assert_eq!(
            flyout_close_delay_ms_from_secs(f64::NAN),
            None,
            "NaN is refused"
        );
        assert_eq!(
            flyout_close_delay_ms_from_secs(f64::INFINITY),
            None,
            "infinity is refused"
        );
    }

    /// v0.0.27 §7: "Open full Board by default". The shipped
    /// default is true, an old file without the field loads as
    /// true (the serde `default_true` — this is what gives
    /// existing installs the enabled default, with no schema
    /// step), and an explicit false survives a round-trip.
    #[test]
    fn site_config_buttonboard_open_full_default() {
        let d = SiteConfig::default();
        assert!(
            d.buttonboard_open_full_default,
            "the default is open-full"
        );
        let old: SiteConfig = serde_json::from_str(r#"{"site_title":"x"}"#).unwrap();
        assert!(
            old.buttonboard_open_full_default,
            "an old file without the field loads as open-full"
        );
        let json = serde_json::to_string(&SiteConfig {
            buttonboard_open_full_default: false,
            ..SiteConfig::default()
        })
        .unwrap();
        let back: SiteConfig = serde_json::from_str(&json).unwrap();
        assert!(
            !back.buttonboard_open_full_default,
            "an explicit false round-trips"
        );
    }

    /// v0.0.27 §10 — the "New!" flag: manual only, expiry from
    /// set-time + duration, and an expired flag never renders.
    #[test]
    fn new_flag_expiry() {
        let mut n = Node::new("Docs");
        assert!(!n.is_new_active(), "a fresh node is never new");
        assert!(n.new_until_label().is_none());
        // Set 72h at a fixed time: active now, gone after 73h.
        n.set_new_flag(72);
        let set = chrono::DateTime::parse_from_rfc3339(&n.new_set_at)
            .unwrap()
            .with_timezone(&chrono::Utc);
        assert!(n.is_new_active_at(set + chrono::Duration::hours(71)));
        assert!(!n.is_new_active_at(set + chrono::Duration::hours(73)));
        assert!(n.new_until_label().is_some(), "active flag shows its expiry");
        // An expired flag clears itself (the edit form calls this
        // on load) and stops rendering.
        n.new_set_at = (set - chrono::Duration::hours(100))
            .to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
        assert!(!n.is_new_active_at(set), "100h-old 72h flag is expired");
        assert!(n.clear_expired_new(), "the stale flag is cleared");
        assert!(!n.is_new && n.new_set_at.is_empty() && n.new_duration_hours == 0);
        assert!(!n.clear_expired_new(), "clearing twice is a no-op");
        // Durations: only 72 / 168 / 336 are stored; anything else
        // (a hand-edited file) reads back as 72.
        let mut m = Node::new("x");
        m.set_new_flag(999);
        assert_eq!(m.new_duration_hours, 72);
        m.set_new_flag(336);
        assert_eq!(m.new_duration_hours, 336);
        assert_eq!(m.new_duration_valid(), 336);
        m.new_duration_hours = 5;
        assert_eq!(m.new_duration_valid(), 72, "an unknown stored duration reads as 72h");
        // Old nodes load with no flag at all — nothing is wiped.
        let old: Node =
            serde_json::from_str(r#"{"title":"x","url":"https://example.com"}"#).unwrap();
        assert!(!old.is_new && old.new_set_at.is_empty() && old.new_duration_hours == 0);
        // …and a flagged node round-trips its flag + timestamp.
        let json = serde_json::to_string(&m).unwrap();
        let back: Node = serde_json::from_str(&json).unwrap();
        assert!(back.is_new && back.new_duration_hours == 5);
    }

    /// v0.0.27 §11 — the trees registry: built-ins always present,
    /// rename (either tree, unique names), clone (fresh ids, "X2"
    /// naming), delete (clones only — built-ins are refused).
    #[test]
    fn tree_registry_rename_clone_delete() {
        let mut reg = default_tree_registry();
        assert_eq!(reg.len(), 2);
        assert_eq!(registry_tree_name(&reg, "bookmarks"), "Bookmarks");
        // Rename a built-in: allowed, and the nav reads the new name.
        rename_tree_entry(&mut reg, "bookmarks", "Links").unwrap();
        assert_eq!(registry_tree_name(&reg, "bookmarks"), "Links");
        assert!(rename_tree_entry(&mut reg, "admin", "Links").is_err(), "two trees cannot share a name");
        assert!(rename_tree_entry(&mut reg, "admin", "  ").is_err(), "a blank name is refused");
        // Clone: deep copy, fresh ids, default name "Links2".
        let src = vec![n("Docs", vec![n("Sub", vec![])])];
        let id = clone_tree_entry(&mut reg, &src, "Links", false, None).unwrap();
        assert_eq!(reg.len(), 3);
        let entry = reg.iter().find(|e| e.id == id).unwrap();
        assert_eq!(entry.name, "Links2");
        assert!(!entry.builtin);
        assert_eq!(entry.nodes.len(), 1);
        assert_ne!(entry.nodes[0].id, "Docs", "the copy gets fresh ids");
        assert_ne!(entry.nodes[0].children[0].id, "Sub", "children too");
        assert_eq!(entry.nodes[0].title, "Docs", "titles survive the clone");
        // A second clone is "Links3"; an explicit name wins.
        let id2 = clone_tree_entry(&mut reg, &src, "Links", false, None).unwrap();
        assert_eq!(reg.iter().find(|e| e.id == id2).unwrap().name, "Links3");
        let id3 = clone_tree_entry(&mut reg, &src, "Links", false, Some("My copy")).unwrap();
        assert_eq!(reg.iter().find(|e| e.id == id3).unwrap().name, "My copy");
        assert!(clone_tree_entry(&mut reg, &src, "Links", false, Some("My copy")).is_err(), "an explicit duplicate name is refused");
        // Delete: clones go, built-ins do not.
        delete_tree_entry(&mut reg, &id).unwrap();
        assert_eq!(reg.len(), 4);
        assert!(delete_tree_entry(&mut reg, "bookmarks").is_err(), "a built-in cannot be deleted");
        assert!(delete_tree_entry(&mut reg, "nope").is_err(), "an unknown tree cannot be deleted");
        // ensure: a registry that lost a built-in gets it back.
        let mut broken = vec![TreeEntry { id: "bookmarks".into(), name: "".into(), builtin: false, nodes_key: "".into(), nodes: vec![], admin_only: false }];
        ensure_tree_registry(&mut broken);
        assert_eq!(broken.len(), 2, "the missing Administrative entry comes back");
        assert_eq!(broken[0].name, "Bookmarks", "an empty built-in name is restored");
        assert!(broken[0].builtin && broken[0].nodes_key == "tree");
    }

    /// v0.0.27 §6 — cross-tree moves: a node (with its subtree
    /// and ALL its metadata, New! flag included) moves to another
    /// tree's folder or top level; a missing destination and a
    /// too-deep move are refused and the source is untouched.
    #[test]
    fn cross_tree_move_keeps_metadata() {
        let mut src = vec![n("Folder", vec![{
            let mut c = n("Docs", vec![]);
            c.url = Some("https://example.com".into());
            c.comments = "keep me".into();
            c.secret = "s3cret".into();
            c.set_new_flag(168);
            c
        }])];
        let mut dst = vec![n("Target", vec![])];
        move_node_between(&mut src, &mut dst, "Docs", Some("Target")).unwrap();
        assert!(find(&src, "Docs").is_none(), "the source lost the node");
        let moved = find(&dst, "Docs").unwrap();
        assert_eq!(moved.url.as_deref(), Some("https://example.com"));
        assert_eq!(moved.comments, "keep me");
        assert_eq!(moved.secret, "s3cret");
        assert!(moved.is_new && moved.new_duration_hours == 168, "the New! flag travels with the item");
        assert_eq!(locate(&dst, "Docs"), Some(vec![0, 0]));
        // Missing destination: refused, source untouched.
        let mut src2 = vec![n("A", vec![])];
        let mut dst2 = vec![];
        assert!(move_node_between(&mut src2, &mut dst2, "A", Some("ghost")).is_err());
        assert_eq!(src2.len(), 1, "a refused move loses nothing");
        // Missing node: refused. Top-level move: allowed.
        assert!(move_node_between(&mut src2, &mut dst2, "ghost", None).is_err());
        move_node_between(&mut src2, &mut dst2, "A", None).unwrap();
        assert_eq!(dst2.len(), 1);
    }

    /// v0.0.29 item 6: `seeded_value` is the fresh-install data —
    /// the v11 seed file run through the same migration the boot
    /// path runs, landing at the current version with the seed's
    /// own content intact (trees, widgets, posts, tags, Admin
    /// Bookmarks). A seed edit would move these numbers; the
    /// test pins the shape the reset handler relies on.
    #[test]
    fn seeded_value_is_the_migrated_fresh_install_seed() {
        let v = seeded_value().unwrap();
        assert_eq!(v["schema_version"], crate::schema::current_version(crate::schema::AD4_STEPS));
        assert_eq!(v["tree"]["nodes"].as_array().unwrap().len(), 7, "seed Bookmarks tree, top level");
        assert_eq!(v["admin_tree"]["nodes"].as_array().unwrap().len(), 7, "seed Administrative tree, top level");
        assert_eq!(v["posts"]["posts"].as_array().unwrap().len(), 1, "seed welcome post");
        assert_eq!(v["widgets"]["widgets"].as_array().unwrap().len(), 3, "seed widgets");
        assert_eq!(v["tags"].as_array().unwrap().len(), 6, "seed tags incl. #example");
        assert_eq!(v["admin_bookmarks"]["bookmarks"].as_array().unwrap().len(), 0, "seed Admin Bookmarks (v0.0.34: My Bookmarks ships empty)");
        assert_eq!(v["site"]["site_title"], "admindash4");
        assert_eq!(v["tree"]["trees"].as_array().unwrap().len(), 2, "v12->v13 built the trees registry");
    }
}


