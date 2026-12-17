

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
use std::collections::{BTreeMap, HashSet};

pub const MAX_DEPTH: usize = 6;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    User,
    Editor,
    Admin,
}

impl Role {
    pub fn parse(s: &str) -> Option<Role> {
        match s.trim().to_lowercase().as_str() {
            "user" => Some(Role::User),
            "editor" => Some(Role::Editor),
            "admin" => Some(Role::Admin),
            _ => None,
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            Role::User => "user",
            Role::Editor => "editor",
            Role::Admin => "admin",
        }
    }
}

// ---------------------------------------------------------------------------
// v0.0.73: role ACL — three groups (admin / power user / none) and a
// per-webapp read-only vs read/write matrix.
//
// The model Lock asked for, in one place so it can be studied:
//   * Every local account belongs to ONE group (`users[].group`).
//     The old `role` field stays, kept in sync with the group
//     (admin->admin, editor->power, user->none), so every older
//     guard that reads `role` keeps meaning the same thing and a
//     hand-edited file with only `role` still loads (the group is
//     then derived from the role — see `UserRec::group`).
//   * The matrix lives in the top-level `access` section of
//     admindash4.json (so it backs up and syncs like everything
//     else, and in SQLite mode it is one row of the `sections`
//     table, exactly like `users`). It stores, for the power and
//     none groups, one boolean per webapp: true = read/write,
//     false = read only. The admin group is NOT stored: admins are
//     always read/write everywhere, so the matrix can never lock
//     every admin out of Manage.
//   * Enforcement is server-side in ONE middleware (main.rs
//     `acl_guard`): a logged-in viewer's write request (POST /
//     PUT / PATCH / DELETE) to a webapp their group is read-only
//     for is refused with 403 before the handler runs. The UI
//     also hides the edit affordances (`Viewer::can_write`), but
//     hiding is never the enforcement. Anonymous visitors are
//     untouched by the matrix (their access is whatever each
//     handler already allowed — the board/kanban login rules,
//     CopyPasta's open notes, and so on).
//   * The matrix is a restriction layer ON TOP of the older
//     admin-only guards: ticking "power user: read/write" for
//     Manage does not let a power user manage users, restore
//     backups, switch storage or edit this matrix — those stay
//     admin-group-only, as do the Sync token page and cleaner
//     config. What the matrix decides is whether a group may
//     write to a webapp at all. EXCEPTION (v0.0.75): the
//     Message Board and Kanban have NO admin-only layer left —
//     read/write there means full board/kanban admin (delete
//     and protect included), read-only means view only. Two
//     modes, driven by this matrix alone.

/// The three ACL groups. Serialised as "admin" / "power" / "none".
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Group {
    Admin,
    Power,
    None,
}

impl Group {
    pub fn parse(s: &str) -> Option<Group> {
        match s.trim().to_lowercase().as_str() {
            "admin" => Some(Group::Admin),
            "power" | "power user" | "poweruser" | "editor" => Some(Group::Power),
            "none" | "user" => Some(Group::None),
            _ => None,
        }
    }
    /// The value stored in admindash4.json (`users[].group`).
    pub fn label(&self) -> &'static str {
        match self {
            Group::Admin => "admin",
            Group::Power => "power",
            Group::None => "none",
        }
    }
    /// The name shown in Manage.
    pub fn display(&self) -> &'static str {
        match self {
            Group::Admin => "admin",
            Group::Power => "power user",
            Group::None => "none",
        }
    }
    /// The legacy role kept in sync with this group.
    pub fn role(&self) -> Role {
        match self {
            Group::Admin => Role::Admin,
            Group::Power => Role::Editor,
            Group::None => Role::User,
        }
    }
    /// The group an old account (role only, no group field) maps
    /// to — the v35 -> v36 migration writes exactly this mapping,
    /// so nobody's effective access changes on upgrade.
    pub fn from_role(role: Role) -> Group {
        match role {
            Role::Admin => Group::Admin,
            Role::Editor => Group::Power,
            Role::User => Group::None,
        }
    }
}

/// Every webapp the matrix has a row for, in Manage display order:
/// (id stored in `access`, i18n key for the row label). The ids are
/// also what `Viewer::can_write` and main.rs `acl_app_for_path`
/// speak. "navbar" is the link trees themselves (the pencils, the
/// Manage tree editor, drag/clone); "buttonboard" is the board
/// page's own writes (autosort toggle, tag editor) — editing a
/// tile's node is a navbar write. "links" has no writes of its own
/// (its pencils edit navbar nodes), so its row governs whether the
/// pencils/secrets show there. "manage" governs the Manage page's
/// non-admin writes; "sync" and "cleaner" likewise sit on top of
/// their admin-only guards. My Bookmarks is deliberately NOT a
/// row: a user's own lists stay theirs to write (the per-user vs
/// admin-only My Bookmarks decision is still open and this round
/// does not silently resolve it).
pub const ACCESS_APPS: &[(&str, &str)] = &[
    ("navbar", "admin.access_app_navbar"),
    ("buttonboard", "admin.access_app_buttonboard"),
    ("board", "admin.access_app_board"),
    ("widgets", "admin.access_app_widgets"),
    ("links", "admin.access_app_links"),
    ("kanban", "admin.access_app_kanban"),
    ("copypasta", "admin.access_app_copypasta"),
    ("remoteshell", "admin.access_app_remoteshell"),
    ("cleaner", "admin.access_app_cleaner"),
    ("sync", "admin.access_app_sync"),
    ("manage", "admin.access_app_manage"),
];

/// The shipped defaults (v0.0.74, Lock's tightening):
///   * power: read/write on the Message Board and Kanban ONLY;
///     read-only everywhere else (navbar trees, Button Board,
///     Widgets, Links, CopyPasta, RemoteShell, Cleaner, Sync,
///     Manage). Lock: "i want the power user to be read only
///     access to navbar and buttonboard and WIDGETS etc.. they
///     should ONLY have readwrite access to messageboard,
///     kanban." The seed `sas` account is a power user, so sas
///     can post and move kanban cards but sees no navbar
///     pencils and cannot edit widgets.
///   * none: read-only EVERYWHERE (least privilege). The seed
///     `none`/`none` account shows exactly this. Note domain
///     (Windows auto-login) users resolve to none, so they too
///     are read-only until an admin ticks a box for none in
///     Manage → Role access (e.g. Message Board).
///   * admin: read/write everywhere, always (not stored).
/// v0.0.73 shipped wider defaults (power wrote almost
/// everything, none wrote board/kanban/CopyPasta/RemoteShell);
/// those live on in `access_default_v36` below ONLY so the
/// v36 -> v37 migration can tell an untouched v0.0.73 matrix
/// from one an admin customised (see schema.rs).
pub fn access_default(group: Group, app: &str) -> bool {
    match group {
        Group::Admin => true,
        Group::Power => matches!(app, "board" | "kanban"),
        Group::None => false,
    }
}

/// The v0.0.73 (schema v36) shipped defaults, frozen. NOT used
/// for enforcement any more — the v36 -> v37 migration compares
/// a stored matrix column against these values: a column that
/// still equals them exactly was never customised, so it is
/// replaced with the v0.0.74 defaults above; a column that
/// differs anywhere is an admin's deliberate choice and is
/// left exactly as it is. Keep this function forever (like
/// every migration step): a dataset can sit at v36 for years
/// and still upgrade straight to the then-current version.
pub fn access_default_v36(group: Group, app: &str) -> bool {
    match group {
        Group::Admin => true,
        Group::Power => !matches!(app, "sync" | "manage"),
        Group::None => matches!(app, "board" | "kanban" | "copypasta" | "remoteshell"),
    }
}

/// The `access` section: per-group read/write booleans. A missing
/// app key means "the shipped default for that group", so a
/// hand-trimmed file and a future new webapp row both behave
/// sensibly instead of defaulting to locked or open.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AccessFile {
    #[serde(default)]
    pub power: BTreeMap<String, bool>,
    #[serde(default)]
    pub none: BTreeMap<String, bool>,
}

impl Default for AccessFile {
    fn default() -> Self {
        let fill = |g: Group| {
            ACCESS_APPS
                .iter()
                .map(|(id, _)| (id.to_string(), access_default(g, id)))
                .collect()
        };
        AccessFile { power: fill(Group::Power), none: fill(Group::None) }
    }
}

impl AccessFile {
    /// May this group write to this webapp? Admins always may.
    pub fn can_write(&self, group: Group, app: &str) -> bool {
        match group {
            Group::Admin => true,
            Group::Power => self
                .power
                .get(app)
                .copied()
                .unwrap_or_else(|| access_default(group, app)),
            Group::None => self
                .none
                .get(app)
                .copied()
                .unwrap_or_else(|| access_default(group, app)),
        }
    }
    /// Record one matrix cell (the Manage save writes them all).
    pub fn set(&mut self, group: Group, app: &str, read_write: bool) {
        match group {
            Group::Admin => {}
            Group::Power => {
                self.power.insert(app.to_string(), read_write);
            }
            Group::None => {
                self.none.insert(app.to_string(), read_write);
            }
        }
    }
}



/// The RemoteShell run timeout's historical (and default)
/// value: 15 seconds — see `RemoteShellFile::timeout_sec`.
fn default_timeout_sec() -> u64 {
    15
}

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

/// v0.0.55 (item 5): the same predicate for other modules
/// (bookmarks.rs `UserBookmarkList::expand_by_default`).
pub fn yes_pub() -> bool { true }
pub fn is_true_pub(b: &bool) -> bool { *b }
pub fn is_false_pub(b: &bool) -> bool {
    !*b
}

/// v0.0.63 (item 2): the mirror predicate — a flag that
/// defaults ON serialises only when it is OFF, so the stored
/// file stays clean and an explicit `false` (a hidden tree)
/// is always visible in the JSON.
fn is_true(b: &bool) -> bool {
    *b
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

/// A tree node (one navbar / ButtonBoard / My Bookmarks item).
///
/// HAND-EDITING GUIDE (v0.0.49 — which field a human edits in
/// `admindash4.json`): the shape stays FLAT, no nesting was
/// added. A FOLDER is a `"kind": "link"` node with NO `url`
/// key and `"icon": "folder"`. A plain URL item is a
/// `"kind": "link"` node WITH a `url` string and NO `icon`
/// key (omit it, or set it to a Lucide name for a deliberate
/// custom icon). To change an item by hand, edit its `title`,
/// `url` (URLs only) and `icon` fields in place — see
/// notes/V049-NODE-FIELDS.md. v0.0.52 adds one more flat
/// field: `"open_in_iframe": true` on a URL node makes clicks
/// load it in the in-app frame view; omit it (or false) for
/// an ordinary new-tab link.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Node {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub kind: NodeKind,
    // v0.0.64 (item 6 audit): defaulted like every sibling field —
    // a hand-edited node missing its title loads as a blank row
    // the editor can fix, instead of failing the whole boot.
    #[serde(default)]
    pub title: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default = "yes")]
    pub new_window: bool,
    /// v0.0.52 (item 6, schema v30) — "Open in iframe": when true
    /// on a URL item, clicking it loads the URL in an iframe
    /// filling the main content area (the navbar stays in
    /// place) via the `/open/{id}` frame view instead of a new
    /// tab. Only meaningful on a link-kind node WITH a URL;
    /// folders, dividers and JS items never carry it (the
    /// kind/icon invariant clears it, and the v30 migration
    /// strips it from non-URL nodes in stored files). It takes
    /// precedence over `new_window` at render time; the stored
    /// `new_window` value is kept, so unticking iframe mode
    /// restores the previous tab behaviour. Absent/false =
    /// ordinary link. Hand-editing: add `"open_in_iframe":
    /// true` to a URL node (see notes/V049-NODE-FIELDS.md).
    #[serde(default, skip_serializing_if = "is_false")]
    pub open_in_iframe: bool,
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
            // v0.0.52 (item 6): iframe mode is opt-in per item.
            open_in_iframe: false,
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

    /// v0.0.52 (item 6): does this node open in the iframe frame
    /// view? Only a link-kind node WITH a URL can — the flag on
    /// anything else is inert (and cleared by the invariant on
    /// the next save). A widget-launch node never frames: the
    /// widget wins on click, exactly as it wins over the URL.
    pub fn is_iframe(&self) -> bool {
        self.kind == NodeKind::Link
            && self.open_in_iframe
            && self.widget_id.is_none()
            && self.href().is_some()
    }

    /// The address a click on this node navigates to: the
    /// `/open/{id}` frame view for iframe-mode nodes (addressed
    /// by node id, never by a `?url=` parameter — the frame
    /// route resolves the stored URL server-side, so it can
    /// never become an open redirector), else the stored URL.
    /// None for folders/dividers/widget/JS items (they render
    /// as buttons, not anchors).
    pub fn nav_href(&self) -> Option<String> {
        if self.is_iframe() {
            Some(format!("/open/{}", self.id))
        } else {
            self.href().map(|u| u.to_string())
        }
    }

    /// v0.0.78 (item 6): the stored URL when it is
    /// non-standard (see `is_nonstandard_url`), for the
    /// data-nonstandard-url stamp the click toast reads.
    /// Iframe-mode nodes return None: their click goes to
    /// the /open/{id} frame view, not the stored URL.
    pub fn nonstandard_url(&self) -> Option<&str> {
        if self.is_iframe() {
            None
        } else {
            self.href().filter(|u| is_nonstandard_url(u))
        }
    }

    /// v0.0.49 (item 7) — the ONE server-side kind/icon invariant,
    /// called by every shared node-save path (admin.rs
    /// `NodeForm::apply` for the site trees / ButtonBoard /
    /// Manage, bookmarks.rs `MyNodeForm::apply` for My
    /// Bookmarks) AFTER the form's fields are applied:
    ///
    ///   * A FOLDER (the form's Type choice was Folder) never
    ///     carries a URL: `url` is cleared here, unconditionally.
    ///   * Icon defaulting applies ONLY when the save carries
    ///     no manual-pick signal (`manual_icon == false` — see
    ///     the `icon_manual` hidden field the shared icon picker
    ///     renders, layout.rs `icon_picker_kind`): a folder
    ///     defaults to the `"folder"` icon, a URL item defaults
    ///     to NO icon (both the Lucide `icon` and any
    ///     `custom_icon` are cleared, so an untouched picker can
    ///     never leak the other kind's default across a save).
    ///   * A deliberate manual pick (`manual_icon == true`)
    ///     always wins, for folders and URLs alike — the
    ///     submitted icon fields are left exactly as submitted.
    ///
    /// Divider / JS items are not folder/URL kinds: only the
    /// folder URL clearing applies to them when the form said
    /// Folder (impossible in practice — the Type select is one
    /// field), and their icons are never defaulted here.
    ///
    /// v0.0.52 (item 6): iframe mode is a URL-item property, so
    /// the same invariant clears `open_in_iframe` on anything
    /// that is not a link-kind node carrying a URL — a folder
    /// can never frame, whatever a stale form submitted. This
    /// runs regardless of the icon manual-pick signal.
    pub fn apply_kind_icon_invariant(&mut self, folder_choice: bool, manual_icon: bool) {
        if folder_choice {
            self.url = None;
        }
        if self.kind != NodeKind::Link || self.url.is_none() {
            self.open_in_iframe = false;
        }
        if manual_icon || self.kind != NodeKind::Link {
            return;
        }
        if self.url.is_none() {
            // Folder (a link-kind node with no URL): the folder
            // icon is the default.
            self.icon = Some("folder".to_string());
            self.custom_icon = None;
        } else {
            // URL item: no icon is the default.
            self.icon = None;
            self.custom_icon = None;
        }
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
    /// v0.0.55 (item 5) — "Expanded by default in left-navbar
    /// mode": the initial open/closed state of this tree's
    /// sidebar section on page load, before the user toggles
    /// anything (their own toggles are still remembered per
    /// browser in `eu_sidebar_open` and win after first paint
    /// — this is only the DEFAULT). Defaults: Bookmarks true,
    /// Administrative false, clones false (the v30 -> v31
    /// migration writes true onto the Bookmarks entry; old
    /// entries load as false). Top-nav mode never reads it:
    /// the top bar renders dropdowns, not <details> sections.
    #[serde(default, skip_serializing_if = "is_false")]
    pub expand_by_default: bool,
    /// v0.0.63 (item 2) — "Show in navbar": whether this tree
    /// appears in the navbar at all (top dropdown and left
    /// sidebar alike). This is a DISPLAY switch, not access
    /// control: `admin_only` still decides who may see the
    /// tree's items, Manage > Trees still edits a hidden
    /// tree, and search still finds its items for viewers who
    /// could see them before. Defaults (the v32 -> v33
    /// migration writes them explicitly): Bookmarks true,
    /// Administrative false, a custom/cloned tree true — a
    /// clone inherits its source tree's two switches, so
    /// cloning Administrative gives a hidden clone the admin
    /// can tick on in Manage. Absent (a pre-v33 entry that
    /// skipped migration) reads as true, the old behaviour:
    /// every tree showed in the navbar.
    #[serde(default = "yes", skip_serializing_if = "is_true")]
    pub show_in_navbar: bool,
    /// v0.0.63 (item 2) — "Show in buttonboard": the same
    /// display switch for the ButtonBoard page and the
    /// home-page ButtonBoard panel. Same defaults and same
    /// absent-reads-true rule as `show_in_navbar` above.
    #[serde(default = "yes", skip_serializing_if = "is_true")]
    pub show_in_buttonboard: bool,
    /// v0.0.67 (item 3) — per-tree "Autosort ON": while on (AND
    /// the place's master switch in Manage > Site settings is
    /// on), this tree DISPLAYS sorted — URLs first, then
    /// folders, each by title, at every level (`autosort_nodes`)
    /// — in the navbar and on the ButtonBoard. Display only:
    /// the stored (manual) order is never rewritten, so turning
    /// autosort off brings the manual order straight back.
    /// Absent reads as true (the v33 -> v34 migration writes it
    /// explicitly; a clone inherits its source tree's switch).
    #[serde(default = "yes", skip_serializing_if = "is_true")]
    pub autosort: bool,
    /// v0.0.56 (item 2/5) — the Lucide icon name for this
    /// tree's sidebar section, picked by the user when the tree
    /// is created ("+ New Tree" REQUIRES one). Absent on old
    /// data: the sidebar falls back to the old hardcoded
    /// mapping (bookmark for Bookmarks and its clones, shield
    /// for Administrative), and the v31 -> v32 migration writes
    /// those values in. Empty string means "no icon chosen" —
    /// only reachable by hand-editing the JSON.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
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
            // v0.0.55 (item 5): only Bookmarks starts expanded.
            expand_by_default: id == TREE_BOOKMARKS_ID,
            // v0.0.63 (item 2): only Bookmarks shows in the
            // navbar / ButtonBoard by default; Administrative
            // starts hidden in both (the admin ticks it on in
            // Manage > Trees). This is also what a repaired
            // registry entry gets (ensure_tree_registry).
            show_in_navbar: id == TREE_BOOKMARKS_ID,
            show_in_buttonboard: id == TREE_BOOKMARKS_ID,
            autosort: true,
            // v0.0.56 (item 2/5): the hardcoded sidebar icon the
            // migration writes onto old entries.
            icon: Some(if id == TREE_ADMIN_ID { "shield" } else { "bookmark" }.to_string()),
        }
    }

    /// v0.0.56 (item 2/5): the sidebar / topnav icon for this
    /// tree — the stored pick, or the old hardcoded mapping
    /// when the entry predates the field (None) or carries an
    /// empty value (only reachable by hand-editing the JSON).
    pub fn icon_name(&self) -> &str {
        self.icon
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| if self.id == TREE_ADMIN_ID { "shield" } else { "bookmark" })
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

/// v0.0.55 (items 2–3) — the shared "Mark as new!" maths, one
/// place for every type that carries the flag (Node has its own
/// identical methods from v0.0.27 and keeps them; Post and Widget
/// delegate here so the three can never drift apart).
///
/// The model is the navbar one: `is_new` is a manual toggle,
/// `new_set_at` is the RFC 3339 timestamp it was (re-)set, and
/// `new_duration_hours` is one of 72 / 168 / 336 (72 hours /
/// 1 week / 2 weeks). Expiry is COMPUTED, never stored:
/// `new_set_at + duration` against now, so a flag whose time
/// has run out simply stops rendering — including after a
/// backup is restored two weeks later, because the stored
/// timestamp does not move on restore.
pub const NEW_DURATIONS: [(u64, &'static str); 3] =
    [(72, "72 hours"), (168, "1 week"), (336, "2 weeks")];

/// The stored duration, or 72 hours when the stored value is
/// not one of the three offered durations (a hand-edited file).
pub fn new_duration_valid(hours: u64) -> u64 {
    if NEW_DURATIONS.iter().any(|(h, _)| *h == hours) {
        hours
    } else {
        72
    }
}

/// When the flag runs out, or None when it is off / the
/// timestamp does not parse.
pub fn new_flag_expiry(
    is_new: bool,
    set_at: &str,
    duration_hours: u64,
) -> Option<chrono::DateTime<chrono::Utc>> {
    if !is_new {
        return None;
    }
    let set = chrono::DateTime::parse_from_rfc3339(set_at)
        .ok()?
        .with_timezone(&chrono::Utc);
    Some(set + chrono::Duration::hours(new_duration_valid(duration_hours) as i64))
}

/// Is the "new" badge live RIGHT NOW (at `now`)? False when
/// the flag is off, when the timestamp is missing/unparsable,
/// and when the expiry has passed.
pub fn new_flag_active_at(
    is_new: bool,
    set_at: &str,
    duration_hours: u64,
    now: chrono::DateTime<chrono::Utc>,
) -> bool {
    match new_flag_expiry(is_new, set_at, duration_hours) {
        Some(exp) => now < exp,
        None => false,
    }
}

/// Apply one edit-form submission of the flag (the Node
/// `NodeForm::apply` rule, shared): ticking sets (or keeps)
/// the flag — a tick on an expired flag re-flags from now, a
/// tick on a live flag keeps its original set-time and only
/// changes the duration; unticking clears it outright. The
/// duration comes from the form select; anything else reads
/// as 72. Returns the new (is_new, set_at, duration) triple.
pub fn apply_new_flag_form(
    is_new: bool,
    set_at: &str,
    duration_hours: u64,
    ticked: bool,
    duration_raw: &str,
) -> (bool, String, u64) {
    if !ticked {
        return (false, String::new(), 0);
    }
    let dur = duration_raw
        .trim()
        .parse::<u64>()
        .unwrap_or(72);
    if new_flag_active_at(is_new, set_at, duration_hours, chrono::Utc::now()) {
        (true, set_at.to_string(), new_duration_valid(dur))
    } else {
        (true, now_iso(), new_duration_valid(dur))
    }
}

/// v0.0.56 (item 1) — duplicate-title normalisation, ONE rule
/// for every area that forbids duplicates (widgets, board posts,
/// tree names, tree nodes, saved RemoteShell commands, kanban
/// boards): surrounding whitespace is ignored and the
/// comparison is case-insensitive, so "Links", " links " and
/// "LINKS" are the same title. (Unicode lowercase: "É" matches
/// "é". An empty candidate is never a duplicate — the required
/// checks elsewhere still refuse it.)
pub fn dup_norm(s: &str) -> String {
    s.trim().to_lowercase()
}

/// True when `candidate` duplicates any name in `existing`
/// under the rule above. Callers editing a record filter that
/// record OUT of `existing` first (by id), so saving an
/// unchanged title always passes.
pub fn dup_found(existing: &[String], candidate: &str) -> bool {
    let want = dup_norm(candidate);
    if want.is_empty() {
        return false;
    }
    existing.iter().any(|e| dup_norm(e) == want)
}

/// v0.0.56 (item 1) — which sibling a node title / URL clashes
/// with, if any. The scope is the SIBLINGS (the same parent;
/// None = the tree's top level) for both the title and the URL
/// value: two folders called "Docs" under the same parent are
/// one too many, and so are two links to the same address under
/// the same parent — but the seed itself keeps the same example
/// URL in two different folders (`button1` vs `BUtton2` in the
/// Administrative tree), so a tree-wide URL rule would make the
/// seed's own data uneditable. `exclude_id` is the node being
/// edited (its own title / URL never counts against it).
/// v0.0.56 (item 1) — the id of the parent of the node with
/// `id`, or None for a top-level node (or an unknown id).
pub fn parent_of(nodes: &[Node], id: &str) -> Option<String> {
    for n in nodes {
        if n.children.iter().any(|c| c.id == id) {
            return Some(n.id.clone());
        }
        if let Some(p) = parent_of(&n.children, id) {
            return Some(p);
        }
    }
    None
}

/// v0.0.56 (item 1) — the sibling titles / URLs the live
/// duplicate check compares against, as JSON arrays for the
/// node form's `data-dup-titles` / `data-dup-urls` attributes.
/// `parent` is the sibling scope (None = top level);
/// `exclude_id` is the node being edited.
pub fn sibling_titles_json(nodes: &[Node], parent: Option<&str>, exclude_id: Option<&str>) -> String {
    let siblings: &[Node] = match parent {
        None => nodes,
        Some(pid) => find(nodes, pid).map(|n| n.children.as_slice()).unwrap_or(&[]),
    };
    let titles: Vec<&str> = siblings
        .iter()
        // v0.0.71 (item 4): a divider's title is a label on a
        // line, not an item name — ten dividers all called
        // "Divider" is normal, so divider titles never count
        // as duplicates (find_node_dup is the server twin).
        .filter(|s| s.kind != NodeKind::Divider)
        .filter(|s| exclude_id.map(|x| s.id != x).unwrap_or(true))
        .map(|s| s.title.as_str())
        .collect();
    serde_json::to_string(&titles).unwrap_or_else(|_| "[]".to_string())
}

pub fn sibling_urls_json(nodes: &[Node], parent: Option<&str>, exclude_id: Option<&str>) -> String {
    let siblings: &[Node] = match parent {
        None => nodes,
        Some(pid) => find(nodes, pid).map(|n| n.children.as_slice()).unwrap_or(&[]),
    };
    let urls: Vec<&str> = siblings
        .iter()
        .filter(|s| exclude_id.map(|x| s.id != x).unwrap_or(true))
        .filter_map(|s| s.url.as_deref().filter(|u| !u.trim().is_empty()))
        .collect();
    serde_json::to_string(&urls).unwrap_or_else(|_| "[]".to_string())
}

pub enum NodeDup {
    Title(String),
    Url(String),
}

pub fn find_node_dup(
    nodes: &[Node],
    parent: Option<&str>,
    title: &str,
    url: Option<&str>,
    exclude_id: Option<&str>,
    // v0.0.71 (item 4): the node being saved IS a divider —
    // its title is a line label, exempt from the duplicate
    // rule entirely (see sibling_titles_json).
    is_divider: bool,
) -> Option<NodeDup> {
    let siblings: &[Node] = match parent {
        None => nodes,
        Some(pid) => find(nodes, pid).map(|n| n.children.as_slice()).unwrap_or(&[]),
    };
    let want_title = dup_norm(title);
    if !is_divider && !want_title.is_empty() {
        for s in siblings {
            if s.kind == NodeKind::Divider {
                continue;
            }
            if Some(s.id.as_str()) == exclude_id {
                continue;
            }
            if dup_norm(&s.title) == want_title {
                return Some(NodeDup::Title(s.title.clone()));
            }
        }
    }
    if let Some(u) = url.map(str::trim).filter(|u| !u.is_empty()) {
        let want_url = dup_norm(u);
        for s in siblings {
            if Some(s.id.as_str()) == exclude_id {
                continue;
            }
            if let Some(su) = s.url.as_deref() {
                if !su.trim().is_empty() && dup_norm(su) == want_url {
                    return Some(NodeDup::Url(su.to_string()));
                }
            }
        }
    }
    None
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Post {
    // v0.0.64 (item 6 audit): id/author/html/created defaulted —
    // a missing id is repaired at load (store::dedupe_ids), and a
    // missing text field loads blank instead of failing the boot.
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub author: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub html: String,
    #[serde(default)]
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
    /// v0.0.76 (item 1): show this post FULLY EXPANDED by
    /// default — in the single-line list its <details> renders
    /// with `open`, so the full body shows without a click
    /// (Lock: "fully expanded (to basically be the same as
    /// your <details post single-line with open> in it)").
    /// Default false = the classic one-line row, click to
    /// expand. Set only by the checkbox in the composer /
    /// edit form (board read/write, the v0.0.75 two modes);
    /// a clone copies it (true-clone); Undo stashes the whole
    /// post, so it covers the flag too. Schema v37 -> v38
    /// writes `false` onto existing posts that lack the key;
    /// `skip_serializing_if` keeps the file tidy afterwards
    /// (absent reads as false, like `is_new` below).
    #[serde(default, skip_serializing_if = "is_false")]
    pub expanded: bool,
    /// v0.0.27 §16: hashtags, so the seed welcome post can carry
    /// `#example` like the tree nodes do. Old posts load with none.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    /// v0.0.55 (item 2) — the MANUAL "Mark as new!" flag, the
    /// navbar Node model (see `Node::is_new`): ticked only in the
    /// post editor, never as a side effect of editing. Same
    /// three fields, same expiry maths (`new_flag_active_at`),
    /// same durations. Old posts load flag-free.
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_new: bool,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub new_set_at: String,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub new_duration_hours: u64,
}

impl Post {
    /// The stored duration, or 72 hours when it is not one of
    /// the three offered durations.
    pub fn new_duration_valid(&self) -> u64 {
        new_duration_valid(self.new_duration_hours)
    }

    /// When the flag runs out, or None when it is off / the
    /// timestamp does not parse.
    pub fn new_expiry(&self) -> Option<chrono::DateTime<chrono::Utc>> {
        new_flag_expiry(self.is_new, &self.new_set_at, self.new_duration_hours)
    }

    /// Is the "new" badge live RIGHT NOW?
    pub fn is_new_active(&self) -> bool {
        new_flag_active_at(
            self.is_new,
            &self.new_set_at,
            self.new_duration_hours,
            chrono::Utc::now(),
        )
    }

    /// The same check at a given moment (tests drive the clock
    /// through here; production passes `Utc::now()`).
    pub fn is_new_active_at(&self, now: chrono::DateTime<chrono::Utc>) -> bool {
        new_flag_active_at(
            self.is_new,
            &self.new_set_at,
            self.new_duration_hours,
            now,
        )
    }

    /// "New until <date>" for the editor, or None when the flag
    /// is not live.
    pub fn new_until_label(&self) -> Option<String> {
        self.new_expiry()
            .filter(|_| self.is_new_active())
            .map(|exp| short_time(&exp.to_rfc3339_opts(chrono::SecondsFormat::Secs, true)))
    }

    /// Clear a flag whose time has run out. Returns true when
    /// it cleared something.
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

    /// (Re-)set the flag by hand: now + `duration_hours`
    /// (clamped to one of the three offered durations).
    pub fn set_new_flag(&mut self, duration_hours: u64) {
        self.is_new = true;
        self.new_set_at = now_iso();
        self.new_duration_hours = new_duration_valid(duration_hours);
    }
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
    // v0.0.64 (item 6 audit): defaulted, like Post above.
    #[serde(default)]
    pub id: String,
    #[serde(default)]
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
    /// v0.0.55 (item 3) — the MANUAL "Mark as new!" flag, the
    /// navbar Node model (see `Node::is_new`, and the shared
    /// maths above): ticked only in the widget editor, never
    /// as a side effect of editing. Same three fields, same
    /// expiry from the stored timestamp, same durations. Old
    /// widgets load flag-free.
    #[serde(default, skip_serializing_if = "is_false")]
    pub is_new: bool,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub new_set_at: String,
    #[serde(default, skip_serializing_if = "is_zero")]
    pub new_duration_hours: u64,
    /// v0.0.67 (item 5) — hide the one-line JavaScript preview
    /// on this widget's /widgets list row (and the home panel
    /// row, same list). The widget still runs exactly as
    /// before; only the preview line is not shown. Absent =
    /// false, so every widget that existed before v0.0.67 keeps
    /// showing its preview; the NEW-widget form ticks the box
    /// by default, so new cards start hidden.
    #[serde(default, skip_serializing_if = "is_false")]
    pub hide_js_preview: bool,
}

impl Widget {
    /// The stored duration, or 72 hours when it is not one of
    /// the three offered durations.
    pub fn new_duration_valid(&self) -> u64 {
        new_duration_valid(self.new_duration_hours)
    }

    /// When the flag runs out, or None when it is off / the
    /// timestamp does not parse.
    pub fn new_expiry(&self) -> Option<chrono::DateTime<chrono::Utc>> {
        new_flag_expiry(self.is_new, &self.new_set_at, self.new_duration_hours)
    }

    /// Is the "new" badge live RIGHT NOW?
    pub fn is_new_active(&self) -> bool {
        new_flag_active_at(
            self.is_new,
            &self.new_set_at,
            self.new_duration_hours,
            chrono::Utc::now(),
        )
    }

    /// The same check at a given moment (tests drive the clock
    /// through here; production passes `Utc::now()`).
    pub fn is_new_active_at(&self, now: chrono::DateTime<chrono::Utc>) -> bool {
        new_flag_active_at(
            self.is_new,
            &self.new_set_at,
            self.new_duration_hours,
            now,
        )
    }

    /// "New until <date>" for the editor, or None when the flag
    /// is not live.
    pub fn new_until_label(&self) -> Option<String> {
        self.new_expiry()
            .filter(|_| self.is_new_active())
            .map(|exp| short_time(&exp.to_rfc3339_opts(chrono::SecondsFormat::Secs, true)))
    }

    /// Clear a flag whose time has run out. Returns true when
    /// it cleared something.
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

    /// (Re-)set the flag by hand: now + `duration_hours`
    /// (clamped to one of the three offered durations).
    pub fn set_new_flag(&mut self, duration_hours: u64) {
        self.is_new = true;
        self.new_set_at = now_iso();
        self.new_duration_hours = new_duration_valid(duration_hours);
    }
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

/// One stashed delete in the undo trash (trash.rs). `payload` is
/// the deleted item itself (or a list of them, for delete-all),
/// serialised whole; `context` is the small placement note the
/// restore needs — the original index and, where one exists, the
/// parent/column/tree it lived in. `files` names stashed file
/// bytes (see trash.rs). v0.0.42: these entries live in
/// `admindash4.json`'s `trash` section (they were a separate
/// `data/trash.json` until this version — see the schema
/// v25 -> v26 step and `JsonFileStore::import_legacy_trash`).
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TrashEntry {
    pub token: String,
    pub kind: String,
    pub label: String,
    pub payload: Value,
    #[serde(default)]
    pub context: Value,
    pub created_unix: u64,
    #[serde(default)]
    pub files: Vec<TrashFile>,
}

/// One stashed file: `name` is the file's name inside the trash
/// dir for this token, `stored` is the path (relative to
/// `data/trash/`) the bytes live at until the restore copies
/// them back.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TrashFile {
    pub name: String,
    pub stored: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct KanbanFile {
    #[serde(default)]
    pub schema_version: u32,
    /// v0.0.37: multiple boards. Each board is fully independent
    /// (own columns/cards). The pre-v0.0.37 shape stored a single
    /// board's columns directly in `columns`; the v22 -> v23
    /// schema step wraps those columns into `boards[0]`
    /// (id "main", title "Main Board") and removes `columns`.
    #[serde(default)]
    pub boards: Vec<KanbanBoard>,
    /// Legacy single-board columns (pre-v0.0.37). Kept only so an
    /// un-migrated / hand-edited file still deserialises; the
    /// kanban module's `effective_boards` folds it into boards[0]
    /// on read and handlers write `boards` (clearing this).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub columns: Vec<KanbanColumn>,
}

/// One kanban board (v0.0.37): a title plus its own columns.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct KanbanBoard {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub columns: Vec<KanbanColumn>,
}

impl KanbanFile {
    /// The boards to use: `boards` when present, otherwise one
    /// synthetic board wrapping the legacy `columns`.
    pub fn effective_boards(&self) -> Vec<KanbanBoard> {
        if !self.boards.is_empty() {
            return self.boards.clone();
        }
        // v0.0.41: legacy columns fold into a Main Board ONLY
        // when there ARE legacy columns. A file with neither
        // boards nor legacy columns is a file whose boards were
        // all deleted on purpose (deleting the last board is
        // allowed since v0.0.41) — it must render the empty
        // state, not resurrect a phantom Main Board. Before
        // this, the fold fired on ANY empty `boards`, which
        // made a zero-board state impossible.
        if self.columns.is_empty() {
            return Vec::new();
        }
        vec![KanbanBoard {
            id: "main".to_string(),
            title: "Main Board".to_string(),
            columns: self.columns.clone(),
        }]
    }
    /// Fold any legacy `columns` into `boards` in place.
    /// v0.0.41: when both are empty the file stays empty (see
    /// `effective_boards`) — normalising must not resurrect a
    /// board the user deleted.
    pub fn normalise_boards(&mut self) {
        if self.boards.is_empty() {
            if !self.columns.is_empty() {
                self.boards = vec![KanbanBoard {
                    id: "main".to_string(),
                    title: "Main Board".to_string(),
                    columns: std::mem::take(&mut self.columns),
                }];
            }
        } else {
            self.columns.clear();
        }
    }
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
    // v0.0.42: NO reordering here any more. Until now this ended
    // with a stable sort forcing Bookmarks, then Administrative,
    // then the clones — which made the registry's Vec order
    // meaningless and vetoed the navbar tree drag outright (the
    // endpoint wrote the new order; every render repaired it
    // away). The Vec order IS the nav order now: repair means
    // dedupe + filling in missing built-ins (inserted at the
    // front, above, which is where a legacy file with no
    // registry at all gets the historical arrangement).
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

/// v0.0.69 (item 2), made EXCLUSIVE in v0.0.70: the
/// DEFAULT_SITE_BOARD resolution — the ONE place the
/// environment override is matched against the tree
/// registry. Every surface that needs "this site's default
/// tree" (left-navbar expanded state in layout.rs, the
/// home-page ButtonBoard panel in apps/buttonboard, the
/// Manage section in admin.rs, the boot log in main.rs)
/// goes through `AppState::default_site_board`, which
/// calls this; nobody re-implements the matching.
///
/// The model, in plain language (v0.0.70 — Lock asked for
/// exclusive, not v0.0.69's additive): when the variable
/// names an existing tree (say OR), OR is the ONLY tree
/// that starts open in the left navbar — Bookmarks,
/// Administrative, My Bookmarks and every custom tree
/// start closed — and the home-page ButtonBoard panel
/// shows ONLY the OR board. When the variable is unset,
/// empty, or names no existing tree, the left navbar keeps
/// the Manage per-tree "Expanded by default" settings
/// exactly as before, and the home-page panel shows ONLY
/// the Bookmarks board (Lock's explicit ask — it used to
/// show every board). The /buttonboard PAGE always shows
/// every board; the restriction is the main-page panel
/// only. There is still no single Manage "default tree"
/// setting — Manage has per-tree switches ("Expanded by
/// default", "Show in navbar", "Show in buttonboard" in
/// Manage > Trees) — and the two visibility switches
/// still win over the candidate: a tree hidden from the
/// navbar/ButtonBoard stays hidden there (the override
/// changes the default, it does not resurrect a tree an
/// admin deliberately hid; Manage warns when that is the
/// case). Access rules also still win: the Administrative
/// tree and admin-only clones stay logged-in-only for
/// anonymous viewers, env or no env. How a filtered-out
/// candidate degrades is decided at each surface and
/// documented there (layout.rs / apps/buttonboard).
///
/// Matching: the env value is trimmed (config.rs) and matched
/// against SITE tree names (the registry — Bookmarks,
/// Administrative, clones) case-insensitively, because tree
/// names are already unique case-insensitively (rename/clone
/// refuse duplicates that way), so "or", "OR" and " Or " all
/// name the OR tree unambiguously. An exact-case match wins
/// first if a hand-edited file somehow holds two. Per-user
/// My Bookmarks lists are NOT matched: they differ per user,
/// so a site-wide default cannot name one — an env value of
/// "My Bookmarks" only matches a site tree literally called
/// that, otherwise it falls back with a warning in Manage.
/// A renamed/deleted tree simply stops matching: resolution
/// falls back to the Manage settings, never an error page.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DefaultSiteBoard {
    /// The env value as set (trimmed), None when unset/empty.
    pub env_name: Option<String>,
    /// The matched registry entry (id + its real name), when
    /// the env value names an existing site tree.
    pub matched: Option<(String, String)>,
}

impl DefaultSiteBoard {
    /// Is `tree_id` this deployment's env-chosen default?
    pub fn is(&self, tree_id: &str) -> bool {
        self.matched.as_ref().is_some_and(|(id, _)| id == tree_id)
    }

    /// v0.0.70: the ONE tree whose board the home-page
    /// ButtonBoard panel may show — the env-matched tree,
    /// or Bookmarks when the variable is unset/empty/
    /// unmatched. Visibility/access filtering is applied
    /// AFTER this choice by the caller, so a hidden or
    /// logged-in-only candidate means the panel shows no
    /// board at all (never a substitute board).
    pub fn home_board_id(&self) -> &str {
        self.matched
            .as_ref()
            .map(|(id, _)| id.as_str())
            .unwrap_or(TREE_BOOKMARKS_ID)
    }
}

pub fn resolve_default_site_board(env_name: Option<&str>, reg: &[TreeEntry]) -> DefaultSiteBoard {
    let env_name = env_name.map(str::trim).filter(|s| !s.is_empty()).map(str::to_string);
    let matched = env_name.as_ref().and_then(|want| {
        reg.iter()
            .find(|e| e.name == *want)
            .or_else(|| reg.iter().find(|e| e.name.trim().eq_ignore_ascii_case(want)))
            .map(|e| (e.id.clone(), e.name.clone()))
    });
    DefaultSiteBoard { env_name, matched }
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

/// v0.0.67 (item 3) — THE autosort display sort, shared by the
/// navbar (layout.rs) and the ButtonBoard (buttonboard/mod.rs)
/// so the two places can never sort differently. At EVERY level:
/// leaf items first (URLs, plus JS/widget leaves), then
/// folders, each group sorted by title, case-insensitive, stable
/// for equal titles (their manual order decides). A "folder" is
/// a node with children, or a link-kind node with no URL and no
/// widget — the same folder test the menus render with. This is
/// a DISPLAY sort on a cloned Vec: the stored manual order is
/// never touched, so switching autosort off restores it exactly.
///
/// v0.0.71 (item 4): DIVIDERS ARE SECTION BOUNDARIES, not
/// sortable leaves. Until now a divider sorted by its title
/// among the URLs — empty/"Divider" titles clustered together
/// wherever the alphabet put them, so several dividers stacked
/// into one block of lines with a gap (Lock's photo) and the
/// grouping the user placed them for was destroyed. Now each
/// run of items BETWEEN dividers sorts on its own and every
/// divider stays exactly where it was placed (first, last and
/// consecutive dividers included — an empty run sorts to
/// itself). The stored order is still untouched.
pub fn node_is_folder(n: &Node) -> bool {
    !n.children.is_empty()
        || (n.kind == NodeKind::Link && n.href().is_none() && n.widget_id.is_none())
}

/// Sort one divider-free run the autosort way (leaves, then
/// folders, each by title). Shared by `autosort_nodes` and the
/// My Bookmarks twin in bookmarks.rs, which adds its pin rule.
pub fn autosort_run(nodes: &mut [Node]) {
    nodes.sort_by(|a, b| {
        node_is_folder(a)
            .cmp(&node_is_folder(b))
            .then_with(|| a.title.to_lowercase().cmp(&b.title.to_lowercase()))
    });
}

pub fn autosort_nodes(nodes: &mut [Node]) {
    // Split into runs at dividers and sort each run in place;
    // the dividers themselves never move.
    let mut start = 0;
    for i in 0..=nodes.len() {
        if i == nodes.len() || nodes[i].kind == NodeKind::Divider {
            autosort_run(&mut nodes[start..i]);
            start = i + 1;
        }
    }
    for n in nodes.iter_mut() {
        autosort_nodes(&mut n.children);
    }
}

/// v0.0.71 (item 4): the label a divider shows on its line, or
/// None for a plain line. Placeholder titles (empty, "DIVIDER…",
/// a bare dash rule) are the names people give a divider when
/// the form demands a title — they are not labels. Anything
/// else ("Servers", "Docs") renders as a small section label,
/// the rule the Links panel has always used (links/mod.rs now
/// calls this, so the two can never drift).
pub fn divider_label(title: &str) -> Option<&str> {
    let t = title.trim();
    if t.is_empty()
        || t.to_uppercase().starts_with("DIVIDER")
        || t.chars().all(|c| matches!(c, '-' | '—' | '–' | '─' | '='))
    {
        None
    } else {
        Some(t)
    }
}

/// v0.0.72 (item 1): is this title one of the auto-generated
/// hidden divider names — `DIVIDER` + digits (`DIVIDER01`,
/// `DIVIDER07`, `DIVIDER100`; case-insensitive, so a
/// hand-typed `divider07` counts too)? Such a name renders as
/// a plain line everywhere (it matches the `divider_label`
/// placeholder rule above) and the node editor shows it in
/// grey, signalling "this name is hidden — type over it to
/// show a section label instead". Deliberately typing
/// `DIVIDER07` therefore also hides the label; that is the
/// documented way to ask for a plain line by hand. Legacy
/// placeholder titles ("Divider", "Divider 2", a bare rule)
/// keep rendering as plain lines via `divider_label`, but
/// they are not this pattern, so they do not get the grey
/// treatment or the numbering.
pub fn is_divider_placeholder(title: &str) -> bool {
    divider_placeholder_number(title).is_some()
}

/// The number in a `DIVIDERnn` title, or None when the title
/// is not exactly that pattern.
pub fn divider_placeholder_number(title: &str) -> Option<u64> {
    let t = title.trim().to_uppercase();
    let digits = t.strip_prefix("DIVIDER")?;
    if digits.is_empty() || !digits.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    digits.parse().ok()
}

/// v0.0.72 (item 1): the next free hidden divider name for a
/// tree/list — one past the largest `DIVIDERnn` number used
/// ANYWHERE in it (every level, any kind: a URL item titled
/// `DIVIDER07` also reserves 07, so a new divider can never
/// collide with it if either is later converted). The scope
/// is the whole tree/list, not just the sibling level: the
/// duplicate-title rule is sibling-scoped and dividers are
/// exempt from it anyway (v0.0.71), but Lock asked for unique
/// numbers, and tree-wide numbering is the version a human
/// reading the JSON can verify at a glance. Numbers are
/// zero-padded to two digits (`DIVIDER01` first) and grow
/// naturally past 99 (`DIVIDER100`). A different tree/list
/// may reuse the same numbers — uniqueness is per tree/list,
/// exactly like the sibling duplicate rule's scope.
pub fn next_divider_title(nodes: &[Node]) -> String {
    fn walk(nodes: &[Node], max: &mut u64) {
        for n in nodes {
            if let Some(num) = divider_placeholder_number(&n.title) {
                *max = (*max).max(num);
            }
            walk(&n.children, max);
        }
    }
    let mut max = 0;
    walk(nodes, &mut max);
    format!("DIVIDER{:02}", max + 1)
}

/// v0.0.72 (item 1): does any node in this tree/list (except
/// `exclude_id`) already carry exactly this `DIVIDERnn`
/// title? The create/edit handlers renumber a colliding
/// placeholder to `next_divider_title` instead of refusing
/// the save — two add forms open at once both prefill the
/// same next number, and the second save must still land as
/// a plain line with its own number, not an error.
pub fn divider_placeholder_taken(nodes: &[Node], title: &str, exclude_id: Option<&str>) -> bool {
    let want = title.trim().to_uppercase();
    fn walk(nodes: &[Node], want: &str, exclude_id: Option<&str>) -> bool {
        nodes.iter().any(|n| {
            (Some(n.id.as_str()) != exclude_id
                && is_divider_placeholder(&n.title)
                && n.title.trim().to_uppercase() == want)
                || walk(&n.children, want, exclude_id)
        })
    }
    is_divider_placeholder(title) && walk(nodes, &want, exclude_id)
}

/// v0.0.72 (item 2): the editor's Type word for a stored
/// node — the value the node form's kind select speaks
/// (`folder` / `link` / `divider` / `js`). A folder is a
/// link-kind node with no URL (v0.0.44), so the stored kind
/// alone does not say it. The edit forms stamp this on the
/// form (`data-edit-kind`) so app.ts can warn when Save
/// would change the type.
pub fn node_form_kind(n: &Node) -> &'static str {
    match n.kind {
        NodeKind::Divider => "divider",
        NodeKind::Js => "js",
        NodeKind::Link if n.url.is_none() => "folder",
        NodeKind::Link => "link",
    }
}

/// v0.0.71 (item 3): merge a submitted PARTIAL order into the
/// current full order. The navbar tree drag can only submit
/// the trees it renders — a tree hidden from the navbar
/// (Administrative by default!) is in the registry but never
/// on screen — so the submitted list is the visible trees in
/// their new relative order, not the whole registry. The old
/// endpoint demanded the two sets match exactly, which made
/// EVERY tree drag fail with "that tree order is out of date"
/// as soon as a second visible tree existed (Lock cloned
/// Bookmarks to Tree1/Tree2 and could not move Tree2).
///
/// The merge: the slots the submitted ids currently occupy
/// are refilled in the submitted order; every unsubmitted id
/// keeps its exact slot. A full-order submission (Manage, an
/// old page) is the degenerate case and works unchanged.
/// Returns None — the stale-order error — only when the
/// submission is genuinely unusable: empty, a duplicate id,
/// or an id that no longer exists (a tree deleted since the
/// page loaded). A tree ADDED since the page loaded is simply
/// unsubmitted: it keeps its slot and the drag still lands.
pub fn merge_partial_order(current: &[String], submitted: &[String]) -> Option<Vec<String>> {
    if submitted.is_empty() {
        return None;
    }
    let mut seen = std::collections::HashSet::new();
    for id in submitted {
        if !seen.insert(id.as_str()) || !current.iter().any(|c| c == id) {
            return None;
        }
    }
    let mut next = submitted.iter();
    Some(
        current
            .iter()
            .map(|id| {
                if seen.contains(id.as_str()) {
                    next.next().expect("one submitted id per slot").clone()
                } else {
                    id.clone()
                }
            })
            .collect(),
    )
}

/// v0.0.68 (item 4) — the webapp navbar order Lock asked for,
/// exactly: Button Board, CopyPasta, Message Board, Widgets,
/// Kanban, RemoteShell, Links, DNS/DHCP Cleaner, Sync, then
/// Manage (Manage is not a registry app; the nav renders it
/// after the apps). The v34 -> v35 migration renumbers the
/// stored `order` fields to this sequence (unknown apps keep
/// their relative order after Sync), and `default_apps` ships
/// it. The order stays user-configurable afterwards (Manage
/// drag / navbar drag) — this is the new default, not a lock.
/// (v0.0.67 had Sync before the Cleaner; Lock moved the
/// Cleaner ahead of Sync in v0.0.68.)
pub const NAV_APP_ORDER: [&str; 9] = [
    "buttonboard",
    "copypasta",
    "board",
    "widgets",
    "kanban",
    "remoteshell",
    "links",
    "dns-dhcp-cleaner",
    "sync",
];

/// v0.0.67 (item 1) — normalise a main-hostname setting into a
/// home URL, or None when it is empty/invalid. Accepts
/// "admindash4", "admindash4:8080", "http://admindash4",
/// "https://dash.example/" — a bare host gets http:// (the
/// homelab scheme). Anything with spaces, a path, credentials
/// or a non-numeric port is refused (None), so a typo can never
/// turn the brand link into somewhere unexpected.
pub fn canonical_home_url(raw: &str) -> Option<String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return None;
    }
    let (scheme, rest) = if let Some(r) = raw.strip_prefix("http://") {
        ("http", r)
    } else if let Some(r) = raw.strip_prefix("https://") {
        ("https", r)
    } else {
        ("http", raw)
    };
    let host = rest.strip_suffix('/').unwrap_or(rest);
    if host.is_empty()
        || host.contains(['/', '@', ' ', '?', '#'])
        || !host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | ':'))
    {
        return None;
    }
    if let Some((name, port)) = host.rsplit_once(':') {
        if name.is_empty() || port.is_empty() || !port.chars().all(|c| c.is_ascii_digit()) {
            return None;
        }
    }
    Some(format!("{scheme}://{host}/"))
}

/// v0.0.78 (item 6): is a stored node URL "non-standard" —
/// malformed enough that clicking it probably will not land
/// where the saver meant, so the click also raises the
/// copyable toast (app.ts `showNonStandardUrlToast`)? Saving
/// such a URL has always been allowed (the JSON is the
/// admin's own notes); this only CLASSIFIES, it never blocks
/// saving or clicking. The TypeScript twin in app.ts
/// (`isNonStandardUrl`) must agree case for case — the
/// v078-items harness clicks the same shapes through both.
///
/// Standard (no toast): http/https (and ftp/ssh/rdp/… — the
/// known schemes below) with a real host, mailto:/tel:,
/// protocol-relative //host, site-relative /path (./ ../ #
/// ?), and the homelab short-hostname forms with no scheme
/// at all (`cp/`, `wiki`, `ubuntu.com`, `host:8080/path`) —
/// those resolve relative to the dashboard today and are
/// deliberate, so they are never flagged.
/// Non-standard (toast): whitespace/control/backslash or
/// <>" anywhere, an unknown or typo'd scheme (`htp://…`),
/// a known scheme missing its `//` or its host
/// (`http:example.com`, `http://`), a bad port
/// (`example.com:abc`), an email with no mailto:, or a
/// first segment that is not host-shaped at all.
pub fn is_nonstandard_url(raw: &str) -> bool {
    let s = raw.trim();
    if s.is_empty() {
        return false;
    }
    if s.chars().any(|c| c.is_whitespace() || c.is_control() || matches!(c, '\\' | '<' | '>' | '"')) {
        return true;
    }
    // A scheme is `alpha (alnum|+|-|.)* :` before any / ? #.
    let scheme_end = s.find(':').filter(|&i| {
        i > 0
            && s[..i].chars().next().is_some_and(|c| c.is_ascii_alphabetic())
            && s[..i]
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.'))
    });
    if let Some(i) = scheme_end {
        let scheme = s[..i].to_ascii_lowercase();
        let rest = &s[i + 1..];
        const SLASH_SCHEMES: &[&str] = &[
            "http", "https", "ftp", "ftps", "ws", "wss", "ssh", "sftp", "rdp", "smb", "vnc",
            "telnet", "ldap", "ldaps",
        ];
        if SLASH_SCHEMES.contains(&scheme.as_str()) {
            return match rest.strip_prefix("//") {
                Some(after) => !valid_authority(after.split(['/', '?', '#']).next().unwrap_or("")),
                None => true,
            };
        }
        // host:port with no scheme (`host:8080/path`,
        // `localhost:9999`) looks like a scheme named
        // "host" — an unknown scheme whose rest is just a
        // port number is really the short-hostname form.
        let port_only = {
            let head = rest.split(['/', '?', '#']).next().unwrap_or("");
            !head.is_empty() && head.chars().all(|c| c.is_ascii_digit())
        };
        if port_only
            && !matches!(
                scheme.as_str(),
                "mailto" | "tel" | "callto" | "sms" | "sip" | "sips" | "geo"
            )
        {
            let first = s.split(['/', '?', '#']).next().unwrap_or("");
            return first.contains('@') || !valid_authority(first);
        }
        return match scheme.as_str() {
            "mailto" => !rest.contains('@') || rest.starts_with('@') || rest.ends_with('@'),
            "tel" | "callto" | "sms" => {
                rest.chars().filter(|c| c.is_ascii_digit()).count() < 3
                    || !rest
                        .chars()
                        .all(|c| c.is_ascii_digit() || matches!(c, '+' | '(' | ')' | '-' | '.'))
            }
            "sip" | "sips" | "geo" => rest.is_empty(),
            _ => true,
        };
    }
    if let Some(after) = s.strip_prefix("//") {
        return !valid_authority(after.split(['/', '?', '#']).next().unwrap_or(""));
    }
    if s.starts_with(['/', '#', '?']) || s.starts_with("./") || s.starts_with("../") {
        return false;
    }
    // No scheme: the first segment must be host[:port] — the
    // short-hostname forms. An '@' here is an email address
    // saved without mailto:, which the browser treats as a
    // relative path: flag it so the toast shows the text.
    let first = s.split(['/', '?', '#']).next().unwrap_or("");
    first.contains('@') || !valid_authority(first)
}

/// Host[:port] shape shared by `is_nonstandard_url`: optional
/// userinfo@, a bracketed IPv6 literal or dot-separated
/// labels (underscores allowed — homelab names use them),
/// and a numeric in-range port when one is present.
fn valid_authority(authority: &str) -> bool {
    let host_port = authority.rsplit('@').next().unwrap_or("");
    if host_port.is_empty() {
        return false;
    }
    let (host, port) = if let Some(rest) = host_port.strip_prefix('[') {
        match rest.split_once(']') {
            Some((ip, tail)) => (
                ip,
                if tail.is_empty() {
                    None
                } else {
                    match tail.strip_prefix(':') {
                        Some(p) => Some(p),
                        None => return false,
                    }
                },
            ),
            None => return false,
        }
    } else {
        match host_port.rsplit_once(':') {
            Some((h, p)) => (h, Some(p)),
            None => (host_port, None),
        }
    };
    if let Some(p) = port {
        if p.is_empty()
            || !p.chars().all(|c| c.is_ascii_digit())
            || p.parse::<u32>().map_or(true, |n| n == 0 || n > 65535)
        {
            return false;
        }
    }
    if host.contains(':') {
        // Bracketed IPv6 literal (the only way a ':' reaches
        // here): hex digits, colons and dots only.
        return !host.is_empty()
            && host
                .chars()
                .all(|c| c.is_ascii_hexdigit() || matches!(c, ':' | '.'));
    }
    !host.is_empty()
        && host.split('.').all(|label| {
            !label.is_empty()
                && label
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        })
}

/// Create a brand-new, EMPTY top-level tree (v0.0.56, items
/// 2/5: the "+ New Tree" button in Manage > Trees — v0.0.57 item 2
/// removed the copy v0.0.56 had also put on the Message Board
/// page). `icon` is REQUIRED — the modal form refuses
/// an empty one client-side, and this bails too, so a
/// hand-rolled POST can never create an icon-less tree. The name
/// must be unique across the registry (trimmed,
/// case-insensitive — the same rule as rename_tree_entry) and
/// 1–80 characters. A new tree is public (`admin_only` false)
/// and starts collapsed (`expand_by_default` false). Returns
/// the new tree's id. Undo = delete the tree (see
/// `delete_tree_entry`).
pub fn add_tree_entry(reg: &mut Vec<TreeEntry>, name: &str, icon: &str) -> Result<String> {
    let name = name.trim();
    if name.is_empty() {
        bail!("The tree name is required.");
    }
    if name.chars().count() > 80 {
        bail!("The tree name is too long (80 characters max).");
    }
    if icon.trim().is_empty() {
        bail!("Pick an icon for the new tree.");
    }
    if reg.iter().any(|e| e.name.eq_ignore_ascii_case(name)) {
        bail!("There is already a tree called “{name}”.");
    }
    let id = new_id();
    reg.push(TreeEntry {
        id: id.clone(),
        name: name.to_string(),
        builtin: false,
        nodes_key: String::new(),
        nodes: vec![],
        admin_only: false,
        expand_by_default: false,
        // v0.0.63 (item 2): a brand-new tree is visible in
        // both places — the admin just created it on purpose.
        show_in_navbar: true,
        show_in_buttonboard: true,
        autosort: true,
        icon: Some(icon.trim().to_string()),
    });
    Ok(id)
}

/// Clone a whole tree into a new registry entry. `src_nodes` is
/// the source tree's nodes (the caller reads them from `tree`,
/// `admin_tree`, or another registry entry); every node in the
/// copy gets a fresh id throughout (`clone_detached`), so the
/// clone shares nothing with the original — not ids (search
/// results and pencils address nodes by id), not timestamps.
/// `admin_only` is the clone's nav visibility, copied from the
/// source tree by the caller (Administrative's clones are
/// logged-in-only, Bookmarks' are public). `src_icon` is the
/// same idea for the sidebar icon (v0.0.56, item 2/5): a clone
/// keeps the source tree's icon; None (or an old caller) falls
/// back to the hardcoded "bookmark".
/// Returns the new tree's id. The name defaults to
/// `unique_tree_name` ("Bookmarks2"); an explicit name must be
/// unique like a rename. Undo = delete the clone (see
/// `delete_tree_entry`).
pub fn clone_tree_entry(
    reg: &mut Vec<TreeEntry>,
    src_nodes: &[Node],
    src_name: &str,
    admin_only: bool,
    src_icon: Option<&str>,
    name: Option<&str>,
    // v0.0.63 (item 2): the source tree's two display
    // switches (v0.0.67 item 3: plus its autosort switch),
    // inherited like `admin_only` and the icon —
    // cloning the hidden Administrative tree must not
    // suddenly publish its copy in the navbar.
    src_show: (bool, bool, bool),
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
        // v0.0.55 (item 5): a fresh clone starts collapsed,
        // whatever the source tree's default was — the admin
        // ticks it open in Manage > Trees when they want it open.
        expand_by_default: false,
        show_in_navbar: src_show.0,
        show_in_buttonboard: src_show.1,
        autosort: src_show.2,
        // v0.0.56 (item 2/5): a clone keeps the source tree's
        // sidebar icon.
        icon: Some(src_icon.unwrap_or("bookmark").to_string()),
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
    normalize_nodes(&mut t.nodes)
}

/// v0.0.64 (item 6 audit): the same unique-id repair for a bare
/// node list — cloned trees (`tree.trees[].nodes`) and per-user
/// My Bookmarks lists carry their nodes outside a `TreeFile`, and
/// until now only the Bookmarks tree was normalised at load, so a
/// duplicate/empty id in Administrative, a clone, or a My
/// Bookmarks list survived and made edit/delete/drag address the
/// wrong node (first match wins everywhere). Ids only need to be
/// unique WITHIN one tree (every handler also knows which tree it
/// is addressing), so each list gets its own seen-set. A repaired
/// id is a fresh `new_id()`; the load path snapshots before
/// writing the repair back, like a migration.
pub fn normalize_nodes(nodes: &mut [Node]) -> bool {
    fn rec(nodes: &mut [Node], seen: &mut HashSet<String>) -> bool {
        let mut changed = false;
        for n in nodes.iter_mut() {
            if n.id.is_empty() || !seen.insert(n.id.clone()) {
                // Loop: an 8-hex-char id can in principle collide
                // with one already seen in this tree.
                loop {
                    n.id = new_id();
                    if seen.insert(n.id.clone()) {
                        break;
                    }
                }
                changed = true;
            }
            changed |= rec(&mut n.children, seen);
        }
        changed
    }
    rec(nodes, &mut HashSet::new())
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
            SearchScope::Bookmarks => "the public trees",
            SearchScope::Administrative => "Administrative",
            SearchScope::Both => "Bookmarks + Administrative + My Bookmarks",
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
    /// v0.0.67 (item 3): the NAVBAR autosort master switch.
    /// `autosort` above is the ButtonBoard master (its old
    /// meaning, kept so the ButtonBoard page checkbox and old
    /// files keep working); this is its navbar twin. A tree
    /// displays sorted in a place only when BOTH this master
    /// and the tree's own `TreeEntry::autosort` are on. Absent
    /// reads as true; the v33 -> v34 migration turns both
    /// masters ON explicitly (Lock's default), and turning a
    /// master off restores every tree's manual order there.
    #[serde(default = "yes")]
    pub autosort_navbar: bool,
    /// v0.0.67 (item 1): the main hostname of this dashboard
    /// (e.g. "admindash4" or "admindash4:8080"), used for the
    /// home/brand link when the page was reached through a
    /// short hostname (cp / remoteshell via nginx), where a
    /// relative "/" would bounce straight back to that app.
    /// Empty = not set: the home link then falls back to
    /// /buttonboard on a short hostname, and is plain "/" 
    /// everywhere else (dev.sh included). The AD4_MAIN_HOST
    /// environment variable overrides this per deployment
    /// (config.rs), because this field syncs with the dataset
    /// and copies on different hosts may need different names.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub canonical_host: String,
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
    /// v0.0.40: show the "Searching: …" scope label UNDER the
    /// search box. HIDDEN by default (Figa: the pill sat on the
    /// same line as the box and cluttered it) — an admin turns it
    /// on from Manage → Site settings when they want it. Plain
    /// serde default: files written before v0.0.40 load as false.
    #[serde(default)]
    pub show_search_scope_label: bool,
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
            show_search_scope_label: false,
            search_scope_anon: default_scope_anon(),
            search_scope_user: default_scope_user(),
            autosort: true,
            autosort_navbar: true,
            canonical_host: String::new(),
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


/// v0.0.73 (item 4): renumber every placeholder divider
/// (`DIVIDERnn`) in `copy` whose name is already used in the
/// destination tree `dst` — or was just assigned to an earlier
/// node in this same copy — to the next free number. This is the
/// ONE renumber pass every clone path must run: the row clone /
/// clone modal (`clone_node` below, since v0.0.72), Alt-drag
/// clone same-tree and cross-tree, and a cross-tree MOVE carrying
/// a `DIVIDERnn` into a tree that already uses that number
/// (admin.rs `drag`). A deliberately typed free `DIVIDERnn` and
/// every labelled divider keep their title. `dst` must be the
/// destination list BEFORE the copy is inserted (for a same-tree
/// clone that includes the originals, which is exactly what
/// forces the copy to a fresh number).
pub fn renumber_placeholder_dividers(copy: &mut Node, dst: &[Node]) {
    let taken = placeholder_divider_titles(dst);
    let next_num = divider_placeholder_number(&next_divider_title(dst)).unwrap_or(1);
    renumber_placeholder_dividers_taken(copy, taken, next_num);
}

/// The renumber pass with the destination's taken-set already
/// gathered (see `placeholder_divider_titles`).
pub fn renumber_placeholder_dividers_taken(
    copy: &mut Node,
    mut taken: HashSet<String>,
    mut next_num: u64,
) {
    fn renumber(n: &mut Node, taken: &mut HashSet<String>, next_num: &mut u64) {
        if n.kind == NodeKind::Divider && is_divider_placeholder(&n.title) {
            let want = n.title.trim().to_uppercase();
            if taken.contains(&want) {
                loop {
                    let cand = format!("DIVIDER{:02}", *next_num);
                    *next_num += 1;
                    if !taken.contains(&cand) {
                        n.title = cand.clone();
                        taken.insert(cand);
                        break;
                    }
                }
            } else {
                taken.insert(want);
            }
        }
        for c in n.children.iter_mut() {
            renumber(c, taken, next_num);
        }
    }
    renumber(copy, &mut taken, &mut next_num);
}

/// The placeholder-divider names used anywhere in a tree/list —
/// the `taken` set `renumber_placeholder_dividers` starts from,
/// exposed for `clone_node`, which must gather it before taking
/// the mutable borrow of the sibling list.
pub fn placeholder_divider_titles(nodes: &[Node]) -> HashSet<String> {
    fn collect(nodes: &[Node], out: &mut HashSet<String>) {
        for n in nodes {
            if n.kind == NodeKind::Divider && is_divider_placeholder(&n.title) {
                out.insert(n.title.trim().to_uppercase());
            }
            collect(&n.children, out);
        }
    }
    let mut taken = HashSet::new();
    collect(nodes, &mut taken);
    taken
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
    // v0.0.72 (item 1): the hidden divider names already used
    // in this tree/list, gathered before the mutable borrow —
    // a cloned placeholder divider (the copy itself, or one
    // nested inside a cloned folder) gets a FRESH number
    // below instead of duplicating the original's, so the
    // tree-wide uniqueness next_divider_title promises holds
    // after a clone too. A labelled divider keeps its label
    // path ("Servers (copy)") exactly as before.
    let taken_placeholders = placeholder_divider_titles(root);
    let next_placeholder_num =
        divider_placeholder_number(&next_divider_title(root)).unwrap_or(1);
    let p = locate(root, id).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let (last, parent) = p.split_last().unwrap();
    let siblings = vec_at_mut(root, parent).ok_or_else(|| anyhow::anyhow!("node not found"))?;
    let base = siblings[*last].title.clone();
    let mut copy = siblings[*last].clone();
    reid(&mut copy);
    let divider_copy = copy.kind == NodeKind::Divider;
    copy.title = match title.map(str::trim).filter(|t| !t.is_empty()) {
        // v0.0.72 (item 1): a divider copy's typed name is
        // exempt from the duplicate rule, like every divider
        // title since v0.0.71 — two "Servers" lines may sit
        // side by side. A typed DIVIDERnn that is already
        // used is renumbered fresh below, never refused.
        Some(t) if divider_copy => t.to_string(),
        // v0.0.57 (item 1): a typed clone name must be unique among
        // the siblings — the same rule as the node create/update
        // forms (find_node_dup). The modal's live check flags it
        // first; this is the backstop, so a hand-rolled POST can
        // never create the duplicate either. An empty name still
        // falls through to unique_copy_title below.
        // v0.0.72: divider siblings do not count as taken
        // titles here either (the find_node_dup exemption).
        Some(t) => {
            let existing: Vec<String> = siblings
                .iter()
                .filter(|n| n.kind != NodeKind::Divider)
                .map(|n| n.title.clone())
                .collect();
            if dup_found(&existing, t) {
                anyhow::bail!(
                    "There is already an item called “{t}” at this level — pick a different name."
                );
            }
            t.to_string()
        }
        // v0.0.72 (item 1): cloning a plain-line divider keeps
        // it a plain line — the copy starts from the original
        // name and the renumber pass below gives it the next
        // free number ("DIVIDER03" cloned beside DIVIDER01..03
        // becomes DIVIDER04, never "DIVIDER03 (copy)").
        None if divider_copy && is_divider_placeholder(&base) => base.clone(),
        None => unique_copy_title(siblings, &base),
    };
    // v0.0.72 (item 1), shared since v0.0.73: renumber every
    // placeholder divider in the copy whose name is already used
    // in the tree (the originals) or was just assigned inside
    // this same copy. A deliberately typed free DIVIDERnn is
    // kept as typed.
    renumber_placeholder_dividers_taken(&mut copy, taken_placeholders, next_placeholder_num);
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

/// One app's visibility (v0.0.5, redesigned v0.0.45): a clean
/// 2x2 — PLACE (Homepage / Navbar) x AUDIENCE (logged out /
/// logged in). This is the ONE home for visibility:
/// `apps[].visibility` in the single JSON file, next to the app
/// it describes — the Manage "Pages & sections" table and the
/// navbar eye modal edit it through ONE shared grid control
/// (admin.rs `visibility_grid`), and the nav, the home page, the
/// per-page route checks and the search index all read it through
/// `AppEntry::visibility` below, so they can never disagree.
///
///   * `homepage_anon` / `homepage_user` — the app's home-page
///     section shows on home for logged-out / logged-in viewers.
///     (Before v0.0.45 there was ONE `homepage` box bundling both
///     audiences — Figa found that incoherent, so the v26 -> v27
///     schema step splits it: both new flags take the old value.
///     Deserialization also still accepts the old `homepage` key
///     — see `AppVisibilityWire` — so an undo stash or a backup
///     written by an older binary can never misread it.)
///   * `navbar_anon` — the app's nav link shows to visitors who
///     are NOT logged in.
///   * `navbar_logged_in` — the nav link shows to logged-in users.
///
/// ROUTE RULE (the same everywhere): a route serves a viewer when
/// it is reachable FOR THAT VIEWER — `homepage_visible(viewer) ||
/// navbar_visible(viewer)`: each flag serves only its own place
/// and login state. So RemoteShell's default (homepage off for
/// both, anon false, logged_in true) 404s for anonymous visitors
/// by URL too, not just in the nav — "hidden when logged out"
/// means hidden, not just unlinked. All four off is OFF for
/// everyone: the route 404s, and the app contributes nothing to
/// search. (The search rule is the same formula — see
/// `search_visible` — so search never finds a page its viewer
/// could not open.)
///
/// GRAYING RULE (v0.0.49, Figa's spec — supersedes the v0.0.45
/// all-four-off rule): for a viewer who can manage apps (an
/// admin), an app's navbar row is GRAYED only when BOTH
/// logged-out boxes are unchecked (`homepage_anon` AND
/// `navbar_anon` off). The logged-in boxes no longer affect
/// graying at all: an app shown only to logged-in users is
/// grayed, and an app with either logged-out box on is not.
/// The ONE helper is `AppVisibility::grayed` below — the nav
/// rendering, the navbar eye modal and the Manage visibility
/// grid all use it, so they can never disagree. (Whether a
/// given audience sees the row at all still follows their own
/// navbar slot; admins additionally see an all-off app's row,
/// grayed, so it can be found and switched back on — see
/// layout.rs `nav_apps`.)
///
/// A missing `visibility` object (a hand-edited v6 file, or an app
/// entry predating the field) loads as all-true — fully visible,
/// the same "missing = enabled" rule the old `enabled` flag had.
/// A missing app entry entirely loads as `default_visibility(id)`.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(from = "AppVisibilityWire")]
pub struct AppVisibility {
    pub homepage_anon: bool,
    pub homepage_user: bool,
    pub navbar_anon: bool,
    pub navbar_logged_in: bool,
}

/// The wire shape of `AppVisibility`: the four v0.0.45 flags, plus
/// the pre-v0.0.45 single `homepage` key, accepted on read so any
/// JSON written before the split (an old backup, an undo stash)
/// still deserializes with the meaning it was written with: the
/// old box covered both audiences, so it fills both new flags.
/// Missing flags default to true (the "missing = enabled" rule).
#[derive(Deserialize)]
pub struct AppVisibilityWire {
    #[serde(default)]
    homepage: Option<bool>,
    #[serde(default)]
    homepage_anon: Option<bool>,
    #[serde(default)]
    homepage_user: Option<bool>,
    #[serde(default = "yes")]
    navbar_anon: bool,
    #[serde(default = "yes")]
    navbar_logged_in: bool,
}

impl From<AppVisibilityWire> for AppVisibility {
    fn from(w: AppVisibilityWire) -> Self {
        AppVisibility {
            homepage_anon: w.homepage_anon.or(w.homepage).unwrap_or(true),
            homepage_user: w.homepage_user.or(w.homepage).unwrap_or(true),
            navbar_anon: w.navbar_anon,
            navbar_logged_in: w.navbar_logged_in,
        }
    }
}

impl Default for AppVisibility {
    fn default() -> Self {
        AppVisibility {
            homepage_anon: true,
            homepage_user: true,
            navbar_anon: true,
            navbar_logged_in: true,
        }
    }
}

impl AppVisibility {
    /// True when at least one box is on — the app exists for
    /// somebody. All four off is OFF (see the route rule above).
    pub fn any_on(self) -> bool {
        self.homepage_anon || self.homepage_user || self.navbar_anon || self.navbar_logged_in
    }

    /// True when every box is off — the route 404s for everyone.
    pub fn is_off(self) -> bool {
        !self.any_on()
    }

    /// v0.0.49 GRAYING RULE (the ONE shared helper): an app's
    /// nav row renders GRAYED for admins exactly when BOTH
    /// logged-out boxes are unchecked — `!homepage_anon &&
    /// !navbar_anon`. The logged-in boxes play no part: an app
    /// visible only to logged-in users IS grayed; an app with
    /// either logged-out box on is NOT. Used by layout.rs
    /// `app_grayed` (sidebar + topbar), layout.rs `vis_eye`
    /// (the eye modal's displayed state) and admin.rs (the
    /// Manage "Pages & sections" row state).
    pub fn grayed(self) -> bool {
        !self.homepage_anon && !self.navbar_anon
    }

    /// Whether this viewer sees the app's home-page section:
    /// logged-out viewers get `homepage_anon`, logged-in users
    /// get `homepage_user`.
    pub fn homepage_visible(self, logged_in: bool) -> bool {
        if logged_in {
            self.homepage_user
        } else {
            self.homepage_anon
        }
    }

    /// Whether this viewer sees the app in the nav: anonymous
    /// visitors get `navbar_anon`, logged-in users get
    /// `navbar_logged_in`.
    pub fn navbar_visible(self, logged_in: bool) -> bool {
        if logged_in {
            self.navbar_logged_in
        } else {
            self.navbar_anon
        }
    }

    /// The route rule for this viewer: the page serves when its
    /// home section is on FOR THEM or its nav link is on for
    /// their login state.
    pub fn reachable_for(self, logged_in: bool) -> bool {
        self.homepage_visible(logged_in) || self.navbar_visible(logged_in)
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
                homepage_anon: false,
                homepage_user: false,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            "remoteshell" => AppVisibility {
                homepage_anon: false,
                homepage_user: false,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            "board" => AppVisibility {
                homepage_anon: true,
                homepage_user: true,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            "widgets" => AppVisibility {
                homepage_anon: true,
                homepage_user: true,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            "kanban" => AppVisibility {
                homepage_anon: false,
                homepage_user: false,
                navbar_anon: true,
                navbar_logged_in: true,
            },
            // v0.0.14: Links is OFF the homepage by default (Lock:
            // a fresh home shows only Message Board + Widgets).
            "links" => AppVisibility {
                homepage_anon: false,
                homepage_user: false,
                navbar_anon: false,
                navbar_logged_in: true,
            },
            // v0.0.20: Button Board — visual grid over the bookmark
            // trees (Bookmarks + Administrative). Navbar for both
            // visitors and logged-in users; not a home panel.
            "buttonboard" => AppVisibility {
                homepage_anon: false,
                homepage_user: false,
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
                homepage_anon: false,
                homepage_user: false,
                navbar_anon: false,
                navbar_logged_in: false,
            },
            // v0.0.67 (item 2): Sync joins the registry with
            // ALL FOUR boxes off (Lock's default, like the
            // DNS/DHCP Cleaner). The boxes only control the
            // navbar entry's display — /sync itself stays
            // admin-only whatever they say, because the page
            // shows the shared sync token. An admin still sees
            // the all-off row greyed in the nav (nav_apps), so
            // it can be found and ticked on from its eye modal.
            "sync" => AppVisibility {
                homepage_anon: false,
                homepage_user: false,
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

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RemoteShellFile {
    #[serde(default)]
    pub groups: Vec<RemoteGroup>,
    #[serde(default)]
    pub jobs: Vec<RemoteJob>,
    /// v0.0.47 (schema v28): the per-command run timeout, in
    /// seconds, for the RemoteShell page's OWN runs — before
    /// this it was the hard-coded `TIMEOUT_SEC` = 15 in
    /// remoteshell.rs, so a script with `sleep 600` could never
    /// finish. The serde default (15, the historical value)
    /// covers files written before the field existed; the v28
    /// schema step writes it explicitly. Readers clamp to
    /// 1..=3600 (`remoteshell::run_timeout_sec`) so a hand-edited
    /// file can never wedge a run forever or kill it instantly.
    #[serde(default = "default_timeout_sec")]
    pub timeout_sec: u64,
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
    /// v0.0.50 (item 1): the saved-command list became
    /// drag-reorderable, and the stored array order IS the
    /// display order (a new save inserts at the top; a drag
    /// writes the new array order — no parallel sort field).
    /// Before this, display order was computed at render time
    /// (saved_at descending), so existing files hold the array
    /// in save order (oldest first). This flag marks the
    /// one-time normalization that rewrites the array into
    /// display order (newest first, legacy unstamped records
    /// last, stable); once true, the array is never re-sorted
    /// behind the user's back. Serde-defaulted, no schema bump:
    /// pre-v0.0.50 files load with false and normalize on first
    /// RemoteShell page/API load.
    #[serde(default)]
    pub commands_ordered: bool,
}

/// Hand-written (not derived) so a `RemoteShellFile::default()`
/// carries the same 15 s run timeout as a deserialised pre-v28
/// file — a derived Default would leave `timeout_sec` at 0 and
/// rely on every reader remembering to clamp.
impl Default for RemoteShellFile {
    fn default() -> Self {
        Self {
            groups: Vec::new(),
            jobs: Vec::new(),
            timeout_sec: default_timeout_sec(),
            ssh_key_path: None,
            hosts: Vec::new(),
            host_groups: Vec::new(),
            saved_commands: Vec::new(),
            // A fresh file's (empty) list is trivially in display
            // order; new saves insert at the top from here on.
            commands_ordered: true,
        }
    }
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
    /// v0.0.49 (item 2c): when this command/script was saved, as an
    /// RFC 3339 stamp (`now_iso`). An explicit Option with a serde
    /// default of None — NOT a schema/migrator field: v28 files
    /// (whose records predate it) load with None, the list renders
    /// "—" for a missing stamp and sorts those records last, and
    /// only NEW saves stamp it. Distinct from `created_at` above
    /// (kept for backwards compat): `saved_at` is the field the
    /// list orders by and displays. Skipped when None so a legacy
    /// record round-trips byte-clean.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub saved_at: Option<String>,
    /// v0.0.49 (item 2d): the connection the command was saved
    /// FROM, so Load restores EVERY run-form field — before this,
    /// Load restored only method/text/target-host-or-group and
    /// silently dropped the typed target, the username and the
    /// password. `target` is the typed one-off host/IP, used when
    /// neither `target_host` nor `target_group` is set (the run
    /// form has no separate port field — a port rides inside the
    /// target text as `host:port`, exactly as a run sends it).
    /// `password` follows this file's existing convention for
    /// saved records: credentials the user chose to save live in
    /// admindash4.json in plain text (homelab rule, same as the
    /// DNS/DHCP cleaner credential) — it is never logged and never
    /// rendered into the page HTML (Load reads it from the list
    /// API, like the command text).
    #[serde(default)]
    pub target: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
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

    /// v0.0.52 (item 6): `open_in_iframe` defaults off, loads
    /// from a v29 file without the key, round-trips when true,
    /// and is skip-serialized when false (stored files stay
    /// clean). `is_iframe`/`nav_href`: only a link-kind URL
    /// node without a widget frames; the frame address is
    /// `/open/{id}`, never the raw URL. The kind invariant
    /// clears the flag on folders and non-link kinds.
    #[test]
    fn open_in_iframe_defaults_and_nav_href() {
        assert!(!Node::new("x").open_in_iframe, "iframe mode is opt-in");
        let legacy: Node =
            serde_json::from_str(r#"{"title":"x","url":"https://example.com"}"#).unwrap();
        assert!(!legacy.open_in_iframe, "a v29 node without the key loads as false");
        assert!(!legacy.is_iframe());
        assert_eq!(legacy.nav_href().as_deref(), Some("https://example.com"));

        let mut framed = legacy.clone();
        framed.open_in_iframe = true;
        assert!(framed.is_iframe());
        assert_eq!(framed.nav_href(), Some(format!("/open/{}", framed.id)));
        let json = serde_json::to_string(&framed).unwrap();
        assert!(json.contains("\"open_in_iframe\":true"), "true is stored: {json}");
        let json_off = serde_json::to_string(&legacy).unwrap();
        assert!(!json_off.contains("open_in_iframe"), "false is not stored: {json_off}");

        // A widget-launch node never frames (the widget wins).
        let mut widget = framed.clone();
        widget.widget_id = Some("w1".into());
        assert!(!widget.is_iframe(), "widget launch wins over iframe mode");

        // The invariant clears the flag on a folder save…
        let mut folder = framed.clone();
        folder.apply_kind_icon_invariant(true, true);
        assert!(!folder.open_in_iframe, "a folder never carries iframe mode");
        assert!(folder.url.is_none());
        // …and on a divider, but a URL save keeps it.
        let mut divider = framed.clone();
        divider.kind = NodeKind::Divider;
        divider.apply_kind_icon_invariant(false, true);
        assert!(!divider.open_in_iframe, "a divider never carries iframe mode");
        let mut kept = framed.clone();
        kept.apply_kind_icon_invariant(false, true);
        assert!(kept.open_in_iframe, "a URL save keeps iframe mode");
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
        // v0.0.57 (item 1): a typed clone name that collides with a
        // sibling is refused — trim + case-insensitive, the same
        // rule as the node create/update forms. The modal's live
        // check flags it first; this is the backstop.
        let err = clone_node(&mut t, "Storage", Some("my copy")).unwrap_err();
        assert!(
            err.to_string().contains("already an item called"),
            "duplicate clone name refused: {err}"
        );
        let err = clone_node(&mut t, "Storage", Some("  Storage (copy) ")).unwrap_err();
        assert!(
            err.to_string().contains("already an item called"),
            "duplicate clone name refused (trimmed): {err}"
        );
        assert_eq!(
            titles_of(&t).len(),
            5,
            "refused clones insert nothing: {:?}",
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
                homepage_anon: false, homepage_user: false,
                navbar_anon: true,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("remoteshell"),
            V {
                homepage_anon: false, homepage_user: false,
                navbar_anon: false,
                navbar_logged_in: true
            },
            "RemoteShell hides from the nav when logged out, by default"
        );
        assert_eq!(
            AppEntry::default_visibility("board"),
            V {
                homepage_anon: true, homepage_user: true,
                navbar_anon: true,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("widgets"),
            V {
                homepage_anon: true, homepage_user: true,
                navbar_anon: false,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("kanban"),
            V {
                homepage_anon: false, homepage_user: false,
                navbar_anon: true,
                navbar_logged_in: true
            }
        );
        assert_eq!(
            AppEntry::default_visibility("links"),
            V {
                homepage_anon: false, homepage_user: false,
                navbar_anon: false,
                navbar_logged_in: true
            },
            "v0.0.14: Links off the homepage by default"
        );
        assert_eq!(
            AppEntry::default_visibility("something-new"),
            V {
                homepage_anon: true, homepage_user: true,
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
                homepage_anon: false, homepage_user: false,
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
                homepage_anon: false, homepage_user: false,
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
            homepage_anon: false, homepage_user: false,
            navbar_anon: false,
            navbar_logged_in: false,
        };
        assert!(off.is_off());
        assert!(!off.any_on());
        // v0.0.49 graying truth table (grayed ⟺ BOTH logged-out
        // boxes off; the logged-in boxes never matter):
        let g = |ha, hu, na, nu| V { homepage_anon: ha, homepage_user: hu, navbar_anon: na, navbar_logged_in: nu }.grayed();
        assert!(g(false, false, false, false), "all off: grayed");
        assert!(g(false, false, false, true), "only navbar logged-in on: grayed (v0.0.49 rule change)");
        assert!(g(false, true, false, true), "only logged-in slots on: grayed — logged-in flags no longer affect graying");
        assert!(!g(true, false, false, false), "homepage-anon on alone: NOT grayed");
        assert!(!g(false, false, true, false), "navbar-anon on alone: NOT grayed");
        assert!(!g(true, true, true, true), "all on: not grayed");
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
                homepage_anon: true, homepage_user: true,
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

    /// v0.0.55 (items 2–3) — the "Mark as new!" flag on posts
    /// and widgets: the same expiry rule as the Node flag
    /// above (set-time + duration; a flag restored two weeks
    /// later is dead, never re-animated by the restore), and
    /// the form rule: ticking re-flags an expired flag from
    /// now, keeps a live flag's set-time, unticking clears.
    /// (The Post half of this lives in board/mod.rs — Post is
    /// defined in the bin crate, so this lib test can only
    /// reach the Widget half.)
    #[test]
    fn widget_new_flag_expiry_and_form() {
        // A fresh widget is never new.
        let mut w = Widget {
            id: "w1".into(),
            title: "w".into(),
            html: String::new(),
            css: String::new(),
            js: String::new(),
            owner: String::new(),
            height: 180,
            commands: vec![],
            login_only: false,
            enabled: true,
            pinned: false,
            protected: false,
            tags: vec![],
            is_new: false,
            new_set_at: String::new(),
            new_duration_hours: 0,
            hide_js_preview: false,
        };
        assert!(!w.is_new_active());
        // 72h flag set now: live at +71h, dead at +73h — and
        // dead after a restore two weeks later (the stored
        // timestamp is what matters, never the restore time).
        w.set_new_flag(72);
        let set = chrono::DateTime::parse_from_rfc3339(&w.new_set_at)
            .unwrap()
            .with_timezone(&chrono::Utc);
        assert!(w.is_new_active_at(set + chrono::Duration::hours(71)));
        assert!(!w.is_new_active_at(set + chrono::Duration::hours(73)));
        assert!(!w.is_new_active_at(set + chrono::Duration::days(14)));
        // A 1-week flag set 10 days ago is expired even though
        // its data file was restored yesterday.
        w.set_new_flag(168);
        w.new_set_at = (set - chrono::Duration::days(10))
            .to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
        assert!(!w.is_new_active());
        assert!(w.clear_expired_new(), "the stale flag clears");
        assert!(!w.is_new);
        // The form rule: tick on expired re-flags from now;
        // tick on live keeps the set-time and changes only the
        // duration; untick clears.
        let (f, at, d) = apply_new_flag_form(false, "", 0, true, "336");
        assert!(f && d == 336 && !at.is_empty());
        let (f, at2, d) = apply_new_flag_form(true, &at, 336, true, "168");
        assert!(f && d == 168 && at2 == at, "a live flag keeps its set-time");
        let (f, at3, d) = apply_new_flag_form(true, &at, 168, false, "168");
        assert!(!f && at3.is_empty() && d == 0);
        // An unparsable stored timestamp never renders.
        w.is_new = true;
        w.new_set_at = "not-a-date".into();
        w.new_duration_hours = 72;
        assert!(!w.is_new_active());
        // A 2-week flag is live at +13 days, dead at +15.
        w.set_new_flag(336);
        let wset = chrono::DateTime::parse_from_rfc3339(&w.new_set_at)
            .unwrap()
            .with_timezone(&chrono::Utc);
        assert!(w.is_new_active_at(wset + chrono::Duration::days(13)));
        assert!(!w.is_new_active_at(wset + chrono::Duration::days(15)));
    }

    /// v0.0.69 (item 2), exclusive home board v0.0.70:
    /// DEFAULT_SITE_BOARD resolution — unset/empty/unmatched
    /// fall back (matched None; the Manage navbar settings
    /// apply and the home panel's one board is Bookmarks), a
    /// site tree matches trimmed + case-insensitively and
    /// becomes the home panel's one board, built-ins match
    /// too, and a renamed tree stops matching (clean
    /// fallback, never an error).
    #[test]
    fn default_site_board_resolution() {
        let mut reg = default_tree_registry();
        let or_id = clone_tree_entry(&mut reg, &[], "Bookmarks", false, Some("star"), Some("OR"), (true, true, true)).unwrap();
        // Unset and empty/whitespace: no override at all.
        for env in [None, Some(""), Some("   ")] {
            let r = resolve_default_site_board(env, &reg);
            assert_eq!(r.env_name, None);
            assert_eq!(r.matched, None);
            assert!(!r.is(&or_id));
            // v0.0.70: no match = the home panel shows only
            // the Bookmarks board.
            assert_eq!(r.home_board_id(), TREE_BOOKMARKS_ID);
        }
        // Exact, case-insensitive, and padded spellings match.
        for env in ["OR", "or", " Or "] {
            let r = resolve_default_site_board(Some(env), &reg);
            assert_eq!(r.matched, Some((or_id.clone(), "OR".to_string())), "{env:?}");
            assert!(r.is(&or_id));
            // v0.0.70: matched = the home panel shows only OR.
            assert_eq!(r.home_board_id(), or_id);
        }
        // Built-ins are site trees too.
        let r = resolve_default_site_board(Some("bookmarks"), &reg);
        assert_eq!(r.matched, Some((TREE_BOOKMARKS_ID.to_string(), "Bookmarks".to_string())));
        // No such tree (incl. the per-user My Bookmarks name):
        // env recorded for the Manage warning, nothing matched.
        for env in ["SW", "My Bookmarks"] {
            let r = resolve_default_site_board(Some(env), &reg);
            assert_eq!(r.env_name.as_deref(), Some(env));
            assert_eq!(r.matched, None);
            assert_eq!(r.home_board_id(), TREE_BOOKMARKS_ID);
        }
        // Renamed away: falls back; renamed back: matches again
        // (resolution is live, no restart).
        rename_tree_entry(&mut reg, &or_id, "ORX").unwrap();
        assert_eq!(resolve_default_site_board(Some("OR"), &reg).matched, None);
        rename_tree_entry(&mut reg, &or_id, "OR").unwrap();
        assert!(resolve_default_site_board(Some("OR"), &reg).is(&or_id));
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
        let id = clone_tree_entry(&mut reg, &src, "Links", false, Some("star"), None, (true, false, false)).unwrap();
        assert_eq!(reg.len(), 3);
        let entry = reg.iter().find(|e| e.id == id).unwrap();
        assert_eq!(entry.name, "Links2");
        assert!(!entry.builtin);
        // v0.0.56 (item 2/5): the clone keeps the source icon.
        assert_eq!(entry.icon.as_deref(), Some("star"));
        // v0.0.63 (item 2): the clone inherits the source
        // tree's display switches (navbar on, buttonboard off).
        assert!(entry.show_in_navbar && !entry.show_in_buttonboard);
        assert_eq!(entry.nodes.len(), 1);
        assert_ne!(entry.nodes[0].id, "Docs", "the copy gets fresh ids");
        assert_ne!(entry.nodes[0].children[0].id, "Sub", "children too");
        assert_eq!(entry.nodes[0].title, "Docs", "titles survive the clone");
        // A second clone is "Links3"; an explicit name wins.
        let id2 = clone_tree_entry(&mut reg, &src, "Links", false, None, None, (true, true, true)).unwrap();
        assert_eq!(reg.iter().find(|e| e.id == id2).unwrap().name, "Links3");
        let id3 = clone_tree_entry(&mut reg, &src, "Links", false, None, Some("My copy"), (true, true, true)).unwrap();
        assert_eq!(reg.iter().find(|e| e.id == id3).unwrap().name, "My copy");
        assert!(clone_tree_entry(&mut reg, &src, "Links", false, None, Some("My copy"), (true, true, true)).is_err(), "an explicit duplicate name is refused");
        // Delete: clones go, built-ins do not.
        delete_tree_entry(&mut reg, &id).unwrap();
        assert_eq!(reg.len(), 4);
        assert!(delete_tree_entry(&mut reg, "bookmarks").is_err(), "a built-in cannot be deleted");
        assert!(delete_tree_entry(&mut reg, "nope").is_err(), "an unknown tree cannot be deleted");
        // ensure: a registry that lost a built-in gets it back.
        let mut broken = vec![TreeEntry { id: "bookmarks".into(), name: "".into(), builtin: false, nodes_key: "".into(), nodes: vec![], admin_only: false, expand_by_default: false, show_in_navbar: true, show_in_buttonboard: true, autosort: true, icon: None }];
        ensure_tree_registry(&mut broken);
        assert_eq!(broken.len(), 2, "the missing Administrative entry comes back");
        assert_eq!(broken[0].name, "Bookmarks", "an empty built-in name is restored");
        assert!(broken[0].builtin && broken[0].nodes_key == "tree");
    }

    /// v0.0.56 (items 2/5): a new tree needs a name that is
    /// unique across the registry AND an icon — both are
    /// refused, and the icon rides along on the entry.
    #[test]
    fn add_tree_entry_needs_name_and_icon() {
        let mut reg = default_tree_registry();
        assert!(add_tree_entry(&mut reg, "  ", "star").is_err(), "a blank name is refused");
        assert!(add_tree_entry(&mut reg, "Tools", "").is_err(), "no icon, no tree");
        assert!(add_tree_entry(&mut reg, "Tools", "  ").is_err(), "a blank icon is refused");
        assert!(add_tree_entry(&mut reg, "bookmarks", "star").is_err(), "a duplicate name is refused (case-insensitive)");
        let id = add_tree_entry(&mut reg, " Tools ", "star").unwrap();
        let e = reg.iter().find(|e| e.id == id).unwrap();
        assert_eq!(e.name, "Tools", "the name is trimmed");
        assert_eq!(e.icon.as_deref(), Some("star"));
        assert!(!e.builtin && !e.admin_only && !e.expand_by_default, "a new tree is public and starts collapsed");
        assert!(e.show_in_navbar && e.show_in_buttonboard, "a new tree shows in both places (v0.0.63 item 2)");
        assert_eq!(e.icon_name(), "star");
        let builtin = reg.iter().find(|e| e.id == "admin").unwrap();
        assert_eq!(builtin.icon_name(), "shield", "the fallback mapping still holds for built-ins");
    }

    /// v0.0.56 (item 1): the duplicate rule is trim +
    /// case-insensitive everywhere, and the sibling scope for
    /// tree nodes (same parent only, for both title and URL).
    #[test]
    fn dup_norm_and_sibling_scope() {
        assert_eq!(dup_norm("  Links "), "links");
        assert_eq!(dup_norm("ÉCLAIR"), "éclair");
        let names = vec!["Server time".to_string(), "Plain JavaScript button".to_string()];
        assert!(dup_found(&names, "server TIME"));
        assert!(dup_found(&names, "  server time  "));
        assert!(!dup_found(&names, "Server clock"));
        assert!(!dup_found(&names, "  "), "an empty candidate is never a duplicate");
        // Sibling scope: same title in a DIFFERENT folder is fine.
        // (The `n` helper ids by title, so give every node a
        // distinct id by hand — real trees never share ids.)
        let mut folder_a = n("Folder A", vec![n("Docs", vec![])]);
        folder_a.id = "fa".to_string();
        folder_a.children[0].id = "fa-docs".to_string();
        let mut folder_b = n("Folder B", vec![]);
        folder_b.id = "fb".to_string();
        let mut docs_url = n("Docs", vec![]);
        docs_url.id = "top-docs".to_string();
        docs_url.url = Some("https://docs.example/".to_string());
        folder_a.children[0].url = Some("https://docs.example/".to_string());
        let nodes = vec![folder_a, folder_b, docs_url];
        let fa = nodes.iter().find(|x| x.title == "Folder A").unwrap().id.clone();
        let fb = nodes.iter().find(|x| x.title == "Folder B").unwrap().id.clone();
        // Top level: "Docs" already exists there (docs_url).
        assert!(matches!(find_node_dup(&nodes, None, "docs", None, None, false), Some(NodeDup::Title(_))));
        // Inside Folder B (empty): no clash at all — same title
        // and same URL as Folder A's child are both fine there.
        assert!(find_node_dup(&nodes, Some(&fb), "Docs", Some("https://docs.example/"), None, false).is_none());
        // Inside Folder A: the title AND the URL both clash.
        assert!(matches!(find_node_dup(&nodes, Some(&fa), "DOCS", None, None, false), Some(NodeDup::Title(_))));
        assert!(matches!(find_node_dup(&nodes, Some(&fa), "Other", Some("https://DOCS.example/"), None, false), Some(NodeDup::Url(_))));
        // …but the node itself is excluded when editing it.
        let self_id = nodes[0].children[0].id.clone();
        assert!(find_node_dup(&nodes, Some(&fa), "Docs", Some("https://docs.example/"), Some(&self_id), false).is_none());
        assert_eq!(parent_of(&nodes, &self_id).as_deref(), Some(fa.as_str()));
        assert_eq!(parent_of(&nodes, &nodes[0].id), None, "a top-level node has no parent");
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

    /// v0.0.67 (item 3): autosort — URLs first, then folders,
    /// each by title case-insensitively, at every level.
    #[test]
    fn autosort_urls_first_then_folders() {
        let mut folder_b = Node::new("beta folder");
        folder_b.children = vec![
            {
                let mut n = Node::new("zebra");
                n.url = Some("https://example.invalid/z".into());
                n
            },
            Node::new("Alpha folder"),
            {
                let mut n = Node::new("apple");
                n.url = Some("https://example.invalid/a".into());
                n
            },
        ];
        let mut nodes = vec![
            folder_b,
            {
                let mut n = Node::new("Middle");
                n.url = Some("https://example.invalid/m".into());
                n
            },
            Node::new("aardvark folder"),
            {
                let mut n = Node::new("banana");
                n.url = Some("https://example.invalid/b".into());
                n
            },
        ];
        autosort_nodes(&mut nodes);
        let titles: Vec<&str> = nodes.iter().map(|n| n.title.as_str()).collect();
        assert_eq!(titles, ["banana", "Middle", "aardvark folder", "beta folder"]);
        let kids: Vec<&str> = nodes[3].children.iter().map(|n| n.title.as_str()).collect();
        assert_eq!(kids, ["apple", "zebra", "Alpha folder"], "every level sorts the same way");
    }

    /// v0.0.71 (item 4): dividers are autosort section
    /// boundaries — they stay where placed (first, last,
    /// consecutive) and each run between them sorts alone.
    /// Before this they sorted by title among the URLs and
    /// stacked into one block of lines (Lock's photo).
    #[test]
    fn autosort_dividers_are_boundaries() {
        let link = |title: &str| {
            let mut n = Node::new(title);
            n.url = Some(format!("https://example.invalid/{title}"));
            n
        };
        let divider = |title: &str| {
            let mut n = Node::new(title);
            n.kind = NodeKind::Divider;
            n
        };
        let mut nodes = vec![
            divider("Divider"),
            link("zebra"),
            link("apple"),
            divider("Divider"),
            divider("Servers"),
            link("mango"),
            Node::new("beta folder"),
            link("banana"),
            divider(""),
        ];
        autosort_nodes(&mut nodes);
        let titles: Vec<&str> = nodes.iter().map(|n| n.title.as_str()).collect();
        assert_eq!(
            titles,
            ["Divider", "apple", "zebra", "Divider", "Servers", "banana", "mango", "beta folder", ""],
            "dividers unmoved; each run sorted leaves-then-folders"
        );
        // The label rule: placeholders are plain lines.
        assert_eq!(divider_label(""), None);
        assert_eq!(divider_label("Divider 2"), None);
        assert_eq!(divider_label("──"), None);
        assert_eq!(divider_label(" Servers "), Some("Servers"));
    }

    /// v0.0.72 (item 1): DIVIDERnn hidden names — the pattern,
    /// the tree-wide next number, the taken check, and clone
    /// renumbering (the copy and nested placeholder dividers
    /// get fresh numbers; a labelled divider keeps the
    /// "(copy)" path; a typed free number is kept).
    #[test]
    fn divider_placeholder_numbering() {
        assert!(is_divider_placeholder("DIVIDER01"));
        assert!(is_divider_placeholder(" divider07 "));
        assert!(is_divider_placeholder("DIVIDER100"));
        assert!(!is_divider_placeholder("DIVIDER"));
        assert!(!is_divider_placeholder("Divider 2"));
        assert!(!is_divider_placeholder("DIVIDER07x"));
        assert!(!is_divider_placeholder("Servers"));
        assert_eq!(divider_label("DIVIDER07"), None, "plain line");

        let divider = |title: &str| {
            let mut n = Node::new(title);
            n.kind = NodeKind::Divider;
            n
        };
        // Empty tree starts at 01; numbering is tree-wide
        // (nested counts) and one past the largest, so a
        // deleted middle number is not reused while a larger
        // one exists.
        assert_eq!(next_divider_title(&[]), "DIVIDER01");
        let mut folder = Node::new("Docs");
        folder.children = vec![divider("DIVIDER03"), divider("Servers")];
        let mut url_named = Node::new("DIVIDER09");
        url_named.url = Some("https://example.invalid/x".into());
        let tree = vec![divider("DIVIDER01"), folder, url_named];
        assert_eq!(next_divider_title(&tree), "DIVIDER10");
        assert!(divider_placeholder_taken(&tree, "divider03", None));
        assert!(!divider_placeholder_taken(&tree, "DIVIDER04", None));
        assert!(!divider_placeholder_taken(&tree, "Servers", None));
        let own_id = tree[0].id.clone();
        assert!(!divider_placeholder_taken(&tree, "DIVIDER01", Some(&own_id)));

        // Clone a plain divider: fresh number, still plain.
        let mut tree = vec![divider("DIVIDER01"), divider("DIVIDER02")];
        let orig = tree[1].id.clone();
        let copy_id = clone_node(&mut tree, &orig, None).unwrap();
        let copy = tree.iter().find(|n| n.id == copy_id).unwrap();
        assert_eq!(copy.title, "DIVIDER03");
        assert_eq!(divider_label(&copy.title), None);

        // Clone a folder holding placeholder dividers: the
        // nested copies are renumbered too, labels untouched.
        let mut folder = Node::new("Docs");
        folder.children = vec![divider("DIVIDER01"), divider("Servers")];
        let folder_id = folder.id.clone();
        let mut tree = vec![folder];
        let copy_id = clone_node(&mut tree, &folder_id, None).unwrap();
        let copy = tree.iter().find(|n| n.id == copy_id).unwrap();
        assert_eq!(copy.children[0].title, "DIVIDER02");
        assert_eq!(copy.children[1].title, "Servers");

        // A typed free DIVIDERnn on clone is kept; a typed
        // taken one is renumbered, never refused.
        let mut tree = vec![divider("DIVIDER01")];
        let orig = tree[0].id.clone();
        let copy_id = clone_node(&mut tree, &orig, Some("DIVIDER50")).unwrap();
        assert_eq!(tree.iter().find(|n| n.id == copy_id).unwrap().title, "DIVIDER50");
        let copy_id = clone_node(&mut tree, &orig, Some("DIVIDER01")).unwrap();
        assert_eq!(tree.iter().find(|n| n.id == copy_id).unwrap().title, "DIVIDER51");

        // The form-kind word the edit form stamps (item 2).
        assert_eq!(node_form_kind(&Node::new("F")), "folder");
        let mut link = Node::new("L");
        link.url = Some("https://example.invalid/".into());
        assert_eq!(node_form_kind(&link), "link");
        assert_eq!(node_form_kind(&divider("DIVIDER01")), "divider");
        let mut js = Node::new("J");
        js.kind = NodeKind::Js;
        assert_eq!(node_form_kind(&js), "js");
    }

    /// v0.0.71 (item 3): the navbar tree drag submits only the
    /// VISIBLE trees (Administrative is hidden by default), so
    /// the reorder merge refills the submitted slots and keeps
    /// hidden trees in place. Lock's exact case: registry
    /// [bookmarks, admin(hidden), tree1, tree2], drag tree2
    /// above tree1.
    #[test]
    fn merge_partial_order_keeps_hidden_slots() {
        let cur: Vec<String> = ["bookmarks", "admin", "tree1", "tree2"]
            .iter().map(|s| s.to_string()).collect();
        let sub: Vec<String> = ["bookmarks", "tree2", "tree1"]
            .iter().map(|s| s.to_string()).collect();
        assert_eq!(
            merge_partial_order(&cur, &sub).unwrap(),
            ["bookmarks", "admin", "tree2", "tree1"],
            "hidden admin keeps slot 1; visible order applied"
        );
        // A full order still works (Manage / old pages).
        let full: Vec<String> = ["tree2", "tree1", "admin", "bookmarks"]
            .iter().map(|s| s.to_string()).collect();
        assert_eq!(merge_partial_order(&cur, &full).unwrap(), full);
        // Genuinely stale submissions are still refused.
        assert!(merge_partial_order(&cur, &[]).is_none(), "empty");
        let dup: Vec<String> = ["tree1", "tree1"].iter().map(|s| s.to_string()).collect();
        assert!(merge_partial_order(&cur, &dup).is_none(), "duplicate");
        let gone: Vec<String> = ["tree1", "deleted"].iter().map(|s| s.to_string()).collect();
        assert!(merge_partial_order(&cur, &gone).is_none(), "unknown id");
    }

    /// v0.0.67 (item 1): main-hostname normalisation.
    #[test]
    fn canonical_home_url_cases() {
        assert_eq!(canonical_home_url("admindash4").as_deref(), Some("http://admindash4/"));
        assert_eq!(canonical_home_url(" admindash4:8080 ").as_deref(), Some("http://admindash4:8080/"));
        assert_eq!(canonical_home_url("https://dash.example/").as_deref(), Some("https://dash.example/"));
        assert_eq!(canonical_home_url(""), None);
        assert_eq!(canonical_home_url("  "), None);
        assert_eq!(canonical_home_url("host/path"), None);
        assert_eq!(canonical_home_url("user@host"), None);
        assert_eq!(canonical_home_url("host:notaport"), None);
        assert_eq!(canonical_home_url("two words"), None);
    }

    #[test]
    fn nonstandard_url_cases() {
        // Standard: never flagged.
        for ok in [
            "https://example.com/path?q=1",
            "http://cp/",
            "http://wiki/",
            "https://node01.lab.local:8006",
            "http://user:pass@host:8080/x",
            "https://[::1]:8080/x",
            "cp/",
            "remoteshell/",
            "wiki",
            "ubuntu.com",
            "but3rowurl01",
            "host:8080/path",
            "example.com:8080",
            "//cdn.example.com/lib.js",
            "/buttonboard",
            "./relative",
            "../up",
            "#frag",
            "?q=1",
            "mailto:someone@example.com",
            "tel:+81-90-0000-0000",
            "ssh://host",
            "rdp://host",
            "ftp://host/files",
            "  https://example.com  ",
        ] {
            assert!(!is_nonstandard_url(ok), "{ok:?} is standard");
        }
        // Non-standard: flagged for the copyable toast.
        for bad in [
            "htp://example.com",
            "htps://example.com",
            "http:example.com",
            "http://",
            "https:///path-only",
            "http://exa mple.com",
            "my server notes",
            "example.com:abc/path",
            "example.com:99999",
            "someone@example.com",
            "javascript:alert(1)",
            "data:text/html,hi",
            "file:///etc/passwd",
            "C:\\Users\\lock",
            "http:\\\\host\\path",
            "://example.com",
            "foo_bar!",
            "mailto:not-an-address",
            "tel:abc",
        ] {
            assert!(is_nonstandard_url(bad), "{bad:?} is non-standard");
        }
        assert!(!is_nonstandard_url(""));
        assert!(!is_nonstandard_url("   "));
    }

    /// v0.0.67 (item 2): Sync's shipped visibility is all-off,
    /// like the DNS/DHCP Cleaner — deleting its row must never
    /// make it public.
    #[test]
    fn sync_default_visibility_all_off() {
        let v = AppEntry::default_visibility("sync");
        assert!(v.is_off());
        assert!(!AppEntry::visibility("sync", &[]).navbar_visible(true));
    }
    /// v0.0.73 (item 4): the shared renumber pass — a detached
    /// copy (Alt-drag clone / cross-tree move) carrying DIVIDERnn
    /// names the destination already uses gets fresh numbers;
    /// labelled dividers and free numbers keep their titles.
    #[test]
    fn renumber_placeholder_dividers_for_drag() {
        let div = |title: &str| {
            let mut n = Node::new(title);
            n.kind = NodeKind::Divider;
            n
        };
        let dst = vec![div("DIVIDER01"), div("DIVIDER02")];
        let mut copy = Node::new("Folder");
        copy.children = vec![div("DIVIDER01"), div("Servers"), div("DIVIDER09")];
        renumber_placeholder_dividers(&mut copy, &dst);
        assert_eq!(copy.children[0].title, "DIVIDER03", "taken number renumbers fresh");
        assert_eq!(copy.children[1].title, "Servers", "a label is kept");
        assert_eq!(copy.children[2].title, "DIVIDER09", "a free number is kept");
        // A lone plain divider copy renumbers, never "(copy)".
        let mut lone = div("DIVIDER02");
        renumber_placeholder_dividers(&mut lone, &dst);
        assert_eq!(lone.title, "DIVIDER03");
    }

    /// v0.0.74 (item 1): Lock's tightened defaults — power
    /// writes ONLY Message Board + Kanban, none writes nothing,
    /// admin writes everything. The frozen v36 defaults keep
    /// their v0.0.73 shape for the migration comparison.
    #[test]
    fn access_defaults_power_board_kanban_only() {
        let access = AccessFile::default();
        for (app, _) in ACCESS_APPS {
            assert!(access.can_write(Group::Admin, app), "admin writes {app}");
            assert_eq!(
                access.can_write(Group::Power, app),
                matches!(*app, "board" | "kanban"),
                "power default for {app}"
            );
            assert!(!access.can_write(Group::None, app), "none read-only {app}");
        }
        // The frozen v0.0.73 defaults (migration comparison only).
        assert!(access_default_v36(Group::Power, "navbar"));
        assert!(!access_default_v36(Group::Power, "manage"));
        assert!(access_default_v36(Group::None, "board"));
        assert!(!access_default_v36(Group::None, "navbar"));
        assert_eq!(Group::from_role(Role::Editor), Group::Power);
        assert_eq!(Group::None.role(), Role::User);
    }

}
