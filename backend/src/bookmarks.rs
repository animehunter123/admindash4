
//! My Bookmarks (SPEC §5; "Admin Bookmarks" before v0.0.14) —
//! the signed-in user's OWN bookmark trees in the sidebar.
//!
//! v0.0.39 — My Bookmarks are REAL TREES, the same model as the
//! site trees: each per-user list in `admin_bookmarks.lists`
//! carries `nodes: Vec<Node>` (the very `model::Node` the
//! Bookmarks / Administrative trees use), so folders nest, and
//! the add/edit UI is the same node editor shape (same fields,
//! same validation, same modal) as the site trees' editor — the
//! old flat `{title, url, …}` bookmark record and its bespoke
//! form (which made you type a full http:// URL) are gone.
//! Schema v24 -> v25 (schema.rs `ad4_v24_to_v25`) converted the
//! flat records into root-level link nodes, preserving title /
//! url / comments / tags / icon / new_window / order / list
//! membership; `pinned` survives as `"pinned": true` in the
//! node's flattened extra map (Node has no pinned field), and
//! the renderer still sorts pinned items first at each level.
//!
//! The `bookmarks` field below stays on the file struct ONLY so
//! pre-v25 payloads (old data files mid-migration, old trash
//! entries) still parse; the schema step empties it and no
//! v0.0.39 code writes it.
//!
//! Owner-only: every handler checks the list's `username`
//! against the logged-in user (case-insensitive); anything else
//! is 403. Anonymous users get 403 on every endpoint, and the
//! sidebar section renders nothing for them.
//!
//! My Bookmarks nodes are plain links / folders / dividers —
//! users CANNOT create navitemjs items (only sysadmins create
//! those, in the system trees). The editor form therefore offers
//! Link / Folder / Divider, exactly like the node editor with
//! the JS/widget fields left out.
//!
//! Undo: every mutation stashes (trash.rs kinds `my-node`,
//! `my-node-added`, `my-node-edited`, `my-node-moved`,
//! `my-list`, `my-list-added`, `my-list-renamed`), so the Undo
//! toast + confirm modal covers My Bookmarks exactly like the
//! site trees (v0.0.39 undo sweep).
use axum::{
    Form, Json, Router,
    extract::{Path, Query, State},
    http::{HeaderMap, header},
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
};
use maud::{Markup, html};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::{
    AppState,
    auth::Viewer,
    error::AppError,
    layout,
    model::{self, Node, NodeKind, new_id, now_iso},
};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UserBookmarksFile {
    #[serde(default)]
    pub schema_version: u32,
    /// LEGACY (pre-v0.0.39): the flat bookmark records. The
    /// v24 -> v25 schema step converts them into list nodes and
    /// empties this vec; it is never written again.
    #[serde(default)]
    pub bookmarks: Vec<UserBookmark>,
    /// Per-user bookmark LISTS (v0.0.38), each a real Node tree
    /// since v0.0.39. The default list's entry (id "default")
    /// exists for every user who has any data (the migration
    /// creates it; `ensure_list_mut` creates it lazily for new
    /// users) and may carry a renamed display name.
    #[serde(default)]
    pub lists: Vec<UserBookmarkList>,
}

/// One named per-user bookmark list — a tree of Nodes since
/// v0.0.39 (`nodes`), cloned / renamed / deleted as a whole from
/// its navbar header, mirroring the site trees.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UserBookmarkList {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub name: String,
    /// v0.0.39: the list's bookmark tree (was: flat records in
    /// the file-level `bookmarks` vec carrying this list's id).
    #[serde(default)]
    pub nodes: Vec<Node>,
    /// v0.0.55 (item 5) — "Expanded by default in left-navbar
    /// mode", the same setting as `TreeEntry::expand_by_default`:
    /// the initial open/closed state of this list's sidebar
    /// section on page load. Default false (closed, matching
    /// current behaviour); old lists load as false.
    #[serde(default, skip_serializing_if = "crate::model::is_false_pub")]
    pub expand_by_default: bool,
    /// v0.0.63 (item 2) — "Show in navbar" / "Show in
    /// buttonboard" for My Bookmarks, the same display
    /// switches the site trees carry (model.rs
    /// `TreeEntry::show_in_navbar`). The switches live on
    /// the DEFAULT list's entry and govern ALL of the
    /// owner's lists (the Manage > Trees table has one
    /// "My Bookmarks" row, so one switch pair is the whole
    /// story — a cloned list shows exactly when the default
    /// list does). Default FALSE for both: My Bookmarks
    /// starts hidden in the navbar and the ButtonBoard
    /// until the owner ticks it on in Manage. Absent reads
    /// as false, which is also the v32 -> v33 migration's
    /// written default. A cloned list copies the source
    /// list's values so the stored file stays truthful if
    /// the switches ever become per-list.
    #[serde(default, skip_serializing_if = "crate::model::is_false_pub")]
    pub show_in_navbar: bool,
    #[serde(default, skip_serializing_if = "crate::model::is_false_pub")]
    pub show_in_buttonboard: bool,
    /// v0.0.67 (item 3) — per-list "Autosort ON", the My
    /// Bookmarks twin of `TreeEntry::autosort`. Like the show
    /// switches it lives on the DEFAULT list and governs all
    /// the owner's lists. Absent reads as true (the v33 -> v34
    /// migration writes it on default lists).
    #[serde(default = "crate::model::yes_pub", skip_serializing_if = "crate::model::is_true_pub")]
    pub autosort: bool,
}

/// The id of the built-in per-user list.
pub const DEFAULT_LIST_ID: &str = "default";

/// LEGACY pre-v0.0.39 flat bookmark record — kept so old
/// payloads (trash entries stashed by older versions, the
/// migrator's fixtures) still deserialise. Converted to a Node
/// by `node_from_bookmark` wherever one is revived.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UserBookmark {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub url: String,
    #[serde(default, alias = "desc")]
    pub comments: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default = "new_window_default")]
    pub new_window: bool,
    #[serde(default)]
    pub updated_at: String,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub custom_icon: Option<String>,
    #[serde(default)]
    pub list_id: String,
}

fn new_window_default() -> bool {
    true
}

/// A legacy flat bookmark as the Node it becomes (the exact
/// mapping the v24 -> v25 schema step performs at the JSON
/// level; shared by the trash restore for pre-v0.0.39 stashes
/// and by tests).
pub fn node_from_bookmark(b: &UserBookmark) -> Node {
    let mut n = Node::new(b.title.clone());
    n.id = if b.id.is_empty() { new_id() } else { b.id.clone() };
    n.kind = NodeKind::Link;
    n.url = if b.url.is_empty() { None } else { Some(b.url.clone()) };
    n.new_window = b.new_window;
    n.tags = b.tags.clone();
    n.comments = b.comments.clone();
    n.icon = b.icon.clone();
    n.custom_icon = b.custom_icon.clone();
    n.updated_at = b.updated_at.clone();
    if b.pinned {
        set_node_pinned(&mut n, true);
    }
    n
}

/// Is this node pinned? (The flag lives in the flattened extra
/// map — see the module docs.)
pub fn node_pinned(n: &Node) -> bool {
    n.extra
        .get("pinned")
        .and_then(Value::as_bool)
        .unwrap_or(false)
}

pub fn set_node_pinned(n: &mut Node, pinned: bool) {
    if pinned {
        n.extra.insert("pinned".to_string(), Value::Bool(true));
    } else {
        n.extra.remove("pinned");
    }
}

/// Append a node at the root of a user's list (creating the
/// default list's entry on first use) — the landing spot for
/// admin.rs's "move into My Bookmarks". Returns false when the
/// named extra list does not exist for this user.
pub fn push_node_pub(file: &mut UserBookmarksFile, username: &str, list_id: &str, node: Node) -> bool {
    match ensure_list_mut(file, username, list_id) {
        Some(list) => {
            list.nodes.push(node);
            true
        }
        None => false,
    }
}

/// Total My Bookmarks nodes across every user's lists (boot
/// log / Manage counts).
pub fn total_node_count(file: &UserBookmarksFile) -> usize {
    fn count(nodes: &[Node]) -> usize {
        nodes.iter().map(|n| 1 + count(&n.children)).sum()
    }
    file.lists.iter().map(|l| count(&l.nodes)).sum()
}

/// Remove every node (any depth) matching `pred` from a node
/// list — the Manage cleanup's "my" path (admin.rs).
pub fn remove_matching(nodes: &mut Vec<Node>, pred: &dyn Fn(&Node) -> bool) {
    nodes.retain(|n| !pred(n));
    for n in nodes.iter_mut() {
        remove_matching(&mut n.children, pred);
    }
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/bookmarks", post(create))
        .route("/bookmarks/new", get(new_form))
        .route("/bookmarks/{id}/edit", get(edit_form))
        .route("/bookmarks/{id}", post(update).delete(remove))
        .route("/bookmarks/{id}/pin", post(toggle_pin))
        .route("/bookmarks/{id}/clone", post(clone))
        .route("/bookmarks/{id}/drag", post(drag))
        // Per-user lists (clone / rename / delete a whole list,
        // mirroring the site trees' header actions).
        .route("/bookmarks/lists/{id}/rename", get(list_rename_form).post(list_rename))
        .route("/bookmarks/lists/{id}/clone", get(list_clone_form).post(list_clone))
        .route("/bookmarks/lists/{id}/delete", post(list_delete))
}

/// Logged-in username, or 403 for anonymous visitors.
fn me(v: &Viewer) -> Result<String, AppError> {
    v.name()
        .map(|n| n.to_string())
        .ok_or_else(AppError::forbidden)
}

// ---------------------------------------------------------------------------
// list lookup helpers
// ---------------------------------------------------------------------------

/// The canonical list id a request addresses: "" and "default"
/// both mean the built-in list.
fn canon_list(list: &str) -> &str {
    if list.is_empty() {
        DEFAULT_LIST_ID
    } else {
        list
    }
}

/// One of the owner's lists by id (read view). The default list
/// reads as present (with the stored name / nodes) only when an
/// entry exists; callers that render treat a missing default
/// entry as an empty "My Bookmarks" list.
fn find_list<'a>(file: &'a UserBookmarksFile, username: &str, list_id: &str) -> Option<&'a UserBookmarkList> {
    let id = canon_list(list_id);
    file.lists
        .iter()
        .find(|l| l.username.eq_ignore_ascii_case(username) && l.id == id)
}

/// The owner's list for WRITING: the default list's entry is
/// created on first use (a fresh user has no entry until they
/// add something); an unknown extra list is None (refused).
fn ensure_list_mut<'a>(
    file: &'a mut UserBookmarksFile,
    username: &str,
    list_id: &str,
) -> Option<&'a mut UserBookmarkList> {
    let id = canon_list(list_id).to_string();
    if id == DEFAULT_LIST_ID
        && !file
            .lists
            .iter()
            .any(|l| l.username.eq_ignore_ascii_case(username) && l.id == DEFAULT_LIST_ID)
    {
        file.lists.push(UserBookmarkList {
            id: DEFAULT_LIST_ID.to_string(),
            username: username.to_string(),
            name: "My Bookmarks".to_string(),
            nodes: vec![],
            expand_by_default: false,
            // v0.0.63 (item 2): a fresh My Bookmarks list
            // starts hidden in both places.
            show_in_navbar: false,
            show_in_buttonboard: false,
            autosort: true,
        });
    }
    file.lists
        .iter_mut()
        .find(|l| l.username.eq_ignore_ascii_case(username) && l.id == id)
}

/// The viewer's cloned lists (never the default entry), in file order.
fn extra_lists(file: &UserBookmarksFile, me: &str) -> Vec<UserBookmarkList> {
    file.lists
        .iter()
        .filter(|l| l.username.eq_ignore_ascii_case(me) && l.id != DEFAULT_LIST_ID)
        .cloned()
        .collect()
}

/// The display name of the viewer's DEFAULT list: the stored
/// rename when one exists, else "My Bookmarks".
/// Whether the viewer's own default ("My Bookmarks") list
/// should start expanded in the left navbar (v0.0.55 item 5).
/// A user with no stored list yet reads as closed — the same
/// default as the registry's Administrative tree.
pub fn default_list_expand(file: &UserBookmarksFile, me: &str) -> bool {
    file.lists
        .iter()
        .find(|l| l.username.eq_ignore_ascii_case(me) && l.id == DEFAULT_LIST_ID)
        .map(|l| l.expand_by_default)
        .unwrap_or(false)
}

/// Set the viewer's default list's `expand_by_default` (v0.0.55
/// item 5 — the Manage > Trees table's My Bookmarks row). The
/// default list's entry is created on first use (a fresh user
/// has no entry until they add something), so this goes through
/// ensure_list_mut, the same write path every other default-list
/// mutation uses — a missing entry is created, never refused.
pub fn set_default_list_expand(file: &mut UserBookmarksFile, username: &str, expand: bool) {
    if let Some(l) = ensure_list_mut(file, username, DEFAULT_LIST_ID) {
        l.expand_by_default = expand;
    }
}

/// v0.0.63 (item 2): whether the viewer's My Bookmarks
/// shows in the navbar / ButtonBoard — read from the
/// DEFAULT list's entry, governing every list the viewer
/// owns. No stored entry yet = hidden (the new default).
pub fn default_list_show(file: &UserBookmarksFile, me: &str) -> (bool, bool) {
    file.lists
        .iter()
        .find(|l| l.username.eq_ignore_ascii_case(me) && l.id == DEFAULT_LIST_ID)
        .map(|l| (l.show_in_navbar, l.show_in_buttonboard))
        .unwrap_or((false, false))
}

/// v0.0.63 (item 2): set the viewer's My Bookmarks display
/// switches (Manage > Trees table's My Bookmarks row),
/// creating the default entry on first use like
/// `set_default_list_expand`.
pub fn set_default_list_show(
    file: &mut UserBookmarksFile,
    username: &str,
    show_in_navbar: bool,
    show_in_buttonboard: bool,
) {
    if let Some(l) = ensure_list_mut(file, username, DEFAULT_LIST_ID) {
        l.show_in_navbar = show_in_navbar;
        l.show_in_buttonboard = show_in_buttonboard;
    }
}

/// v0.0.67 (item 3): the viewer's My Bookmarks autosort
/// switch — read from the DEFAULT list, governing every list
/// the viewer owns (like the show switches). No stored entry
/// yet = on (the new default).
pub fn default_list_autosort(file: &UserBookmarksFile, me: &str) -> bool {
    file.lists
        .iter()
        .find(|l| l.username.eq_ignore_ascii_case(me) && l.id == DEFAULT_LIST_ID)
        .map(|l| l.autosort)
        .unwrap_or(true)
}

/// v0.0.67 (item 3): set the viewer's My Bookmarks autosort
/// switch (Manage > Trees table's My Bookmarks row).
pub fn set_default_list_autosort(file: &mut UserBookmarksFile, username: &str, on: bool) {
    if let Some(l) = ensure_list_mut(file, username, DEFAULT_LIST_ID) {
        l.autosort = on;
    }
}

pub fn default_list_name(file: &UserBookmarksFile, me: &str) -> String {
    file.lists
        .iter()
        .find(|l| l.username.eq_ignore_ascii_case(me) && l.id == DEFAULT_LIST_ID)
        .map(|l| l.name.clone())
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| "My Bookmarks".to_string())
}

/// The display name of any of the viewer's lists; None when the
/// list is not theirs.
fn list_display_name(file: &UserBookmarksFile, me: &str, list_id: &str) -> Option<String> {
    let id = canon_list(list_id);
    if id == DEFAULT_LIST_ID {
        return Some(default_list_name(file, me));
    }
    file.lists
        .iter()
        .find(|l| l.username.eq_ignore_ascii_case(me) && l.id == id)
        .map(|l| l.name.clone())
}

/// (list_id, name, nodes) for every list the user has —
/// the default list first (always present in this view, empty
/// when they have no entry yet), then their cloned lists.
/// Used by search (pages.rs) so My Bookmarks trees are indexed
/// exactly like the site trees.
pub fn my_trees(file: &UserBookmarksFile, username: &str) -> Vec<(String, String, Vec<Node>)> {
    let mut out = vec![];
    let (name, nodes) = match find_list(file, username, DEFAULT_LIST_ID) {
        Some(l) => (default_list_name(file, username), l.nodes.clone()),
        None => ("My Bookmarks".to_string(), vec![]),
    };
    out.push((DEFAULT_LIST_ID.to_string(), name, nodes));
    for l in extra_lists(file, username) {
        out.push((l.id.clone(), l.name.clone(), l.nodes.clone()));
    }
    out
}

// ---------------------------------------------------------------------------
// trash restore helpers (called by trash.rs)
// ---------------------------------------------------------------------------

fn node_ctx(username: &str, list_id: &str) -> serde_json::Value {
    serde_json::json!({ "username": username, "list": canon_list(list_id) })
}

/// Undo of a My Bookmarks DELETE: put the node back under its
/// original parent at its original slot in the owner's list.
pub fn restore_node(
    st: &AppState,
    username: &str,
    list_id: &str,
    parent_id: Option<&str>,
    index: usize,
    node: Node,
) -> anyhow::Result<()> {
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, username, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_gone")))?;
        if model::find(&list.nodes, &node.id).is_some() {
            anyhow::bail!(crate::i18n::t("trash.item_already_back"));
        }
        model::insert_at(&mut list.nodes, parent_id, index, node)?;
        Ok(())
    })?;
    Ok(())
}

/// Undo of a My Bookmarks ADD / CLONE: take the node out again.
pub fn remove_node_by_id(st: &AppState, username: &str, list_id: &str, node_id: &str) -> anyhow::Result<()> {
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, username, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_gone")))?;
        model::remove(&mut list.nodes, node_id)
            .map(|_| ())
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.item_already_gone")))
    })?;
    Ok(())
}

/// Undo of a My Bookmarks EDIT / PIN: put the pre-edit node back
/// in place of the edited one (same id, same slot).
pub fn replace_node(st: &AppState, username: &str, list_id: &str, node: Node) -> anyhow::Result<()> {
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, username, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_gone")))?;
        let cur = model::find_mut(&mut list.nodes, &node.id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.item_gone")))?;
        *cur = node;
        Ok(())
    })?;
    Ok(())
}

/// Undo of a My Bookmarks DRAG: place the node back at its
/// original parent + slot inside the same list.
pub fn place_node(
    st: &AppState,
    username: &str,
    list_id: &str,
    node_id: &str,
    parent_id: Option<&str>,
    index: usize,
) -> anyhow::Result<()> {
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, username, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_gone")))?;
        model::place(&mut list.nodes, node_id, parent_id, index)?;
        Ok(())
    })?;
    Ok(())
}

/// Undo of a list DELETE: put the whole list back at its slot.
pub fn restore_list(st: &AppState, list: UserBookmarkList, index: usize) -> anyhow::Result<()> {
    st.bookmarks.update(|file| {
        if file
            .lists
            .iter()
            .any(|l| l.username.eq_ignore_ascii_case(&list.username) && l.id == list.id)
        {
            anyhow::bail!(crate::i18n::t("bookmarks.list_already_back"));
        }
        let at = index.min(file.lists.len());
        file.lists.insert(at, list);
        Ok(())
    })?;
    Ok(())
}

/// Undo of a list CLONE: remove the cloned list (and its nodes).
pub fn remove_list_by_id(st: &AppState, username: &str, list_id: &str) -> anyhow::Result<()> {
    if canon_list(list_id) == DEFAULT_LIST_ID {
        anyhow::bail!(crate::i18n::t("bookmarks.default_list_cannot_remove"));
    }
    st.bookmarks.update(|file| {
        let before = file.lists.len();
        file.lists
            .retain(|l| !(l.username.eq_ignore_ascii_case(username) && l.id == list_id));
        if file.lists.len() == before {
            anyhow::bail!(crate::i18n::t("bookmarks.list_already_gone"));
        }
        Ok(())
    })?;
    Ok(())
}

/// Undo of a list RENAME: set the name back.
pub fn rename_list_to(st: &AppState, username: &str, list_id: &str, name: &str) -> anyhow::Result<()> {
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, username, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_gone")))?;
        list.name = name.to_string();
        Ok(())
    })?;
    Ok(())
}

// ---------------------------------------------------------------------------
// sidebar section (called by layout.rs)
// ---------------------------------------------------------------------------

/// The "My Bookmarks" sidebar section: the default list's tree.
/// Renders ONLY when logged in.
pub fn sidebar_section(st: &AppState, v: &Viewer) -> Markup {
    list_section(st, v, "")
}

/// The DOM id of a list's nav section: the default list keeps
/// the historic `#user-bookmarks`; a cloned list gets its own.
fn section_dom_id(list_id: &str) -> String {
    let id = canon_list(list_id);
    if id == DEFAULT_LIST_ID {
        "user-bookmarks".to_string()
    } else {
        format!("user-bookmarks-{id}")
    }
}

/// One list's nav section — its Node tree rendered with the
/// SAME row markup as the site trees (layout.rs `menu_item`):
/// `.tree-node` / `.tree-row`, 16px icon slot, `.tree-label`,
/// hover pencil + plus, flyouts for folders. That shared shape
/// is what makes a root-level link line up exactly with a
/// root-level folder (and with the Bookmarks / Administrative
/// rows) — the v0.0.39 alignment fix.
pub fn list_section(st: &AppState, v: &Viewer, list_id: &str) -> Markup {
    let Some(me) = v.name() else {
        return html! {};
    };
    let file = st.bookmarks.get();
    let nodes: Vec<Node> = find_list(&file, me, list_id)
        .map(|l| l.nodes.clone())
        .unwrap_or_default();
    // v0.0.67 (item 3): navbar autosort for My Bookmarks —
    // master + the default list's switch, like the site trees.
    let autosort = st.site.get().autosort_navbar && default_list_autosort(&file, me);
    html! {
        section.user-bookmarks id=(section_dom_id(list_id)) {
            @if nodes.is_empty() {
                p.muted { (crate::i18n::t("bookmarks.empty")) }
            } @else {
                ul.user-bookmarks-list.side-bookmarks-list {
                    @for n in &sorted_level(&nodes, autosort) {
                        (my_menu_item(n, list_id, None, autosort))
                    }
                }
            }
        }
    }
}

/// Pinned first, stable within each group — the flat list's old
/// display rule, applied per level of the tree at render time
/// (the stored order is never rewritten by a pin toggle's sort).
fn sorted_level(nodes: &[Node], autosort: bool) -> Vec<Node> {
    let mut out = nodes.to_vec();
    if autosort {
        // v0.0.67 (item 3): pinned still first (the pin is an
        // explicit "keep this at the top"), then URLs before
        // folders, each by title — model::autosort_nodes'
        // ordering with the pin honoured ahead of it.
        // v0.0.71 (item 4): dividers are section boundaries
        // here too (model::autosort_nodes) — each run between
        // dividers sorts alone, pinned first within its run,
        // and a divider never moves.
        let mut start = 0;
        for i in 0..=out.len() {
            if i == out.len() || out[i].kind == NodeKind::Divider {
                out[start..i].sort_by(|a, b| {
                    (!node_pinned(a))
                        .cmp(&!node_pinned(b))
                        .then_with(|| model::node_is_folder(a).cmp(&model::node_is_folder(b)))
                        .then_with(|| a.title.to_lowercase().cmp(&b.title.to_lowercase()))
                });
                start = i + 1;
            }
        }
    } else {
        out.sort_by_key(|n| !node_pinned(n));
    }
    out
}

/// One My Bookmarks node row — mirrors layout.rs `menu_item`
/// (same classes, same icon slot, same flyout structure), with
/// the action buttons pointing at the per-user endpoints
/// instead of the admin tree editor. Hover shows pin + pencil +
/// plus + clone (v0.0.41 — row clone, like the site trees);
/// delete still lives in the pencil's editor modal, exactly
/// like the site trees.
fn my_menu_item(n: &Node, list_id: &str, parent_id: Option<&str>, autosort: bool) -> Markup {
    let list = canon_list(list_id);
    let has_sub = !n.children.is_empty();
    if n.kind == NodeKind::Divider {
        // v0.0.71 (item 4): the My Bookmarks twin of the site
        // divider row (layout.rs menu_item) — a real row with
        // the hover pencil / + / clone cluster and the drag
        // stamps, no pin (a divider has nothing to pin). The
        // owner is always the viewer here, so the actions
        // always render.
        return html! {
            li.tree-node.sep-node data-id=(n.id) data-autosort=[autosort.then_some("1")]
                data-nav-tree=(format!("my:{list}"))
                data-node-title=(n.title) data-node-parent=(parent_id.unwrap_or("")) {
                div.tree-row.sep-row tabindex="0" aria-label=(n.title) {
                    span.sep-line aria-hidden="true" {}
                    @if let Some(label) = model::divider_label(&n.title) {
                        span.sep-label { (label) }
                        span.sep-line aria-hidden="true" {}
                    }
                    span.sidenav-actions {
                        button.nav-edit type="button"
                            hx-get=(format!("/bookmarks/{}/edit?list={list}", n.id)) hx-target="#modal-body"
                            title=(crate::i18n::tf("bookmarks.edit_item_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.edit_item_aria", &[("title", &n.title)])) { (layout::icon("pencil")) }
                        button.nav-add type="button"
                            hx-get=(format!("/bookmarks/new?list={list}&parent={}&after={}", parent_id.unwrap_or(""), n.id)) hx-target="#modal-body"
                            title=(crate::i18n::tf("bookmarks.add_after_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.add_after_aria", &[("title", &n.title)])) { (layout::icon("plus")) }
                        button.nav-clone type="button"
                            data-action="clone-item" data-url=(format!("/bookmarks/{}/clone?list={list}", n.id)) data-method="post"
                            title=(crate::i18n::tf("bookmarks.clone_item_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.clone_item_aria", &[("title", &n.title)])) { (layout::icon("copy")) }
                    }
                }
            }
        };
    }
    let pinned = node_pinned(n);
    html! {
        li.tree-node.has-sub[has_sub] data-id=(n.id) data-autosort=[autosort.then_some("1")]
            data-nav-tree=(format!("my:{list}"))
            data-node-title=(n.title) data-node-parent=(parent_id.unwrap_or("")) {
            div.tree-row {
                @if let Some(u) = n.nav_href() {
                    // v0.0.52 (item 6): iframe-mode nodes go
                    // same-tab to /open/{id} (see layout.rs
                    // menu_item); ordinary nodes keep their
                    // new_window behaviour.
                    @let framed = n.is_iframe();
                    a href=(u) target=[(!framed && n.new_window).then_some("_blank")] rel=[(!framed && n.new_window).then_some("noopener")] title=(n.title)
                        data-nonstandard-url=[n.nonstandard_url()]
                        data-nonstandard-comments=[n.nonstandard_url().and_then(|_| (!n.comments.is_empty()).then_some(n.comments.as_str()))] {
                        (layout::icon_or_custom(n.icon.as_deref(), n.custom_icon.as_deref()))
                        span.tree-label { (n.title) } (layout::iframe_badge(n))
                    }
                } @else {
                    button.menu-btn type="button" title=(n.title) {
                        (layout::icon_or_custom(n.icon.as_deref(), n.custom_icon.as_deref()))
                        span.tree-label { (n.title) }
                    }
                }
                @if pinned { span.user-bookmark-pin title=(crate::i18n::t("bookmarks.pinned_title")) { (layout::icon("pin")) } }
                @if n.is_new_active() { span.new-badge { (crate::i18n::t("bookmarks.new_badge")) } }
                // v0.0.52 (item 3): the hover cluster (see
                // layout.rs menu_item) — pin + pencil + plus +
                // clone stack at the row's right edge in left
                // mode; display:contents in top mode.
                span.sidenav-actions {
                button.nav-pin type="button"
                    hx-post=(format!("/bookmarks/{}/pin?list={list}", n.id))
                    hx-target=(format!("#{}", section_dom_id(list))) hx-swap="outerHTML"
                    title=(if pinned { crate::i18n::t("bookmarks.unpin_item") } else { crate::i18n::t("bookmarks.pin_item") })
                    aria-label=(if pinned { crate::i18n::t("bookmarks.unpin") } else { crate::i18n::t("bookmarks.pin") }) { (layout::icon("pin")) }
                button.nav-edit type="button"
                    hx-get=(format!("/bookmarks/{}/edit?list={list}", n.id)) hx-target="#modal-body"
                    title=(crate::i18n::tf("bookmarks.edit_item_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.edit_item_aria", &[("title", &n.title)])) { (layout::icon("pencil")) }
                // "+": a folder adds INSIDE itself; a link adds
                // as its sibling directly after it — the site
                // trees' rule (layout.rs menu_item).
                @if n.url.is_none() && n.kind == NodeKind::Link {
                    button.nav-add type="button"
                        hx-get=(format!("/bookmarks/new?list={list}&parent={}", n.id)) hx-target="#modal-body"
                        title=(crate::i18n::tf("bookmarks.add_inside_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.add_inside_aria", &[("title", &n.title)])) { (layout::icon("plus")) }
                } @else {
                    button.nav-add type="button"
                        hx-get=(format!("/bookmarks/new?list={list}&parent={}&after={}", parent_id.unwrap_or(""), n.id)) hx-target="#modal-body"
                        title=(crate::i18n::tf("bookmarks.add_after_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.add_after_aria", &[("title", &n.title)])) { (layout::icon("plus")) }
                }
                // v0.0.41: row clone, like the site trees — the
                // shared app.ts clone-item handler POSTs the
                // per-user clone endpoint; the Undo toast and the
                // reveal come from its response headers.
                button.nav-clone type="button"
                    data-action="clone-item" data-url=(format!("/bookmarks/{}/clone?list={list}", n.id)) data-method="post"
                    title=(crate::i18n::tf("bookmarks.clone_item_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.clone_item_aria", &[("title", &n.title)])) { (layout::icon("copy")) }
                }
                @if has_sub {
                    button.tree-toggle type="button" aria-expanded="false"
                        aria-label=(crate::i18n::tf("bookmarks.open_submenu", &[("title", &n.title)])) title=(crate::i18n::tf("bookmarks.open_submenu", &[("title", &n.title)])) {
                        (layout::icon("chevron-right"))
                    }
                }
            }
            @if has_sub {
                div.tree-flyout hidden role="menu" aria-label=(crate::i18n::tf("bookmarks.submenu_aria", &[("title", &n.title)])) {
                    // v0.0.54 (item 2): the parent's actions ride
                    // at the TOP of its own flyout — pin, pencil,
                    // plus, clone, the same buttons the row
                    // cluster carries — then the child rows. This
                    // renderer stays MODE-AGNOSTIC (unlike
                    // layout.rs menu_item): a list section is
                    // swapped as a fragment after a mutation
                    // (after_mutation) with no nav-mode info —
                    // the mode lives in localStorage — so the row
                    // cluster span stays in the markup for the
                    // top-mode overlay, and app.ts suppresses it
                    // for parent rows in left mode (clusterRow),
                    // while top mode hides this action row by CSS.
                    div.tree-flyout-actions {
                        button.nav-pin type="button"
                            hx-post=(format!("/bookmarks/{}/pin?list={list}", n.id))
                            hx-target=(format!("#{}", section_dom_id(list))) hx-swap="outerHTML"
                            title=(if pinned { crate::i18n::t("bookmarks.unpin_item") } else { crate::i18n::t("bookmarks.pin_item") })
                            aria-label=(if pinned { crate::i18n::t("bookmarks.unpin") } else { crate::i18n::t("bookmarks.pin") }) { (layout::icon("pin")) }
                        button.nav-edit type="button"
                            hx-get=(format!("/bookmarks/{}/edit?list={list}", n.id)) hx-target="#modal-body"
                            title=(crate::i18n::tf("bookmarks.edit_item_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.edit_item_aria", &[("title", &n.title)])) { (layout::icon("pencil")) }
                        @if n.url.is_none() && n.kind == NodeKind::Link {
                            button.nav-add type="button"
                                hx-get=(format!("/bookmarks/new?list={list}&parent={}", n.id)) hx-target="#modal-body"
                                title=(crate::i18n::tf("bookmarks.add_inside_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.add_inside_aria", &[("title", &n.title)])) { (layout::icon("plus")) }
                        } @else {
                            button.nav-add type="button"
                                hx-get=(format!("/bookmarks/new?list={list}&parent={}&after={}", parent_id.unwrap_or(""), n.id)) hx-target="#modal-body"
                                title=(crate::i18n::tf("bookmarks.add_after_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.add_after_aria", &[("title", &n.title)])) { (layout::icon("plus")) }
                        }
                        button.nav-clone type="button"
                            data-action="clone-item" data-url=(format!("/bookmarks/{}/clone?list={list}", n.id)) data-method="post"
                            title=(crate::i18n::tf("bookmarks.clone_item_title", &[("title", &n.title)])) aria-label=(crate::i18n::tf("bookmarks.clone_item_aria", &[("title", &n.title)])) { (layout::icon("copy")) }
                    }
                    ul.tree-flyout-list {
                        @for c in &sorted_level(&n.children, autosort) {
                            (my_menu_item(c, list, Some(&n.id), autosort))
                        }
                    }
                }
            }
        }
    }
}

/// The header buttons for a bookmark list (rename pencil +
/// clone), mirroring the site trees' header actions.
pub fn list_header_buttons(list_id: &str, name: &str) -> Markup {
    let id = canon_list(list_id);
    html! {
        // v0.0.52 (item 3): the hover cluster span (see
        // layout.rs menu_item) — left mode portals it to the
        // head's right edge; top mode renders it
        // display:contents so the panel head is unchanged.
        span.sidenav-actions {
            button.nav-edit type="button" title=(crate::i18n::tf("bookmarks.rename_list_title", &[("name", name)]))
                aria-label=(crate::i18n::tf("bookmarks.rename_list_aria", &[("name", name)]))
                hx-get=(format!("/bookmarks/lists/{id}/rename")) hx-target="#modal-body" { (layout::icon("pencil")) }
            button.nav-clone type="button" title=(crate::i18n::tf("bookmarks.clone_list_title", &[("name", name)]))
                aria-label=(crate::i18n::tf("bookmarks.clone_list_aria", &[("name", name)]))
                hx-get=(format!("/bookmarks/lists/{id}/clone")) hx-target="#modal-body" { (layout::icon("copy")) }
            button.nav-add type="button" title=(crate::i18n::tf("bookmarks.add_to_list_title", &[("name", name)]))
                aria-label=(crate::i18n::tf("bookmarks.add_to_list_aria", &[("name", name)]))
                hx-get=(format!("/bookmarks/new?list={id}")) hx-target="#modal-body" { (layout::icon("plus")) }
        }
    }
}

/// The viewer's cloned lists as sidebar sections (one
/// collapsible <details> each, same shape as the trees), for
/// layout.rs to place under the default My Bookmarks section in
/// LEFT mode. Cloned lists start CLOSED, like cloned trees.
pub fn extra_lists_sidebar(st: &AppState, v: &Viewer) -> Markup {
    let Some(me) = v.name() else {
        return html! {};
    };
    let file = st.bookmarks.get();
    let lists = extra_lists(&file, me);
    html! {
        @for l in &lists {
            details.side-bookmarks data-tree-id=(format!("my-list-{}", l.id)) {
                summary.side-bookmarks-head {
                    (layout::icon("bookmark")) span.side-label { (l.name) }
                    (list_header_buttons(&l.id, &l.name))
                    span.tree-toggle aria-hidden="true" { (layout::icon("chevron-down")) }
                }
                (list_section(st, v, &l.id))
            }
        }
    }
}

/// The same cloned lists inside the top bar's "Mine" dropdown
/// panel: a head row (name + header buttons) and the section.
pub fn extra_lists_panel(st: &AppState, v: &Viewer) -> Markup {
    let Some(me) = v.name() else {
        return html! {};
    };
    let file = st.bookmarks.get();
    let lists = extra_lists(&file, me);
    html! {
        @for l in &lists {
            div.my-bookmarks-head {
                span.my-bookmarks-title { (l.name) }
                (list_header_buttons(&l.id, &l.name))
            }
            (list_section(st, v, &l.id))
        }
    }
}

/// My Bookmarks on the Manage tree page: every list of the
/// viewer's as a tree with the same row actions as the nav
/// (edit / clone / delete / pin via the shared endpoints,
/// answering with THIS section via `?refresh=manage-tree`).
pub fn manage_tree_section(st: &AppState, v: &Viewer) -> Markup {
    let Some(me) = v.name() else {
        return html! { p.muted { (crate::i18n::t("bookmarks.login_to_see")) } };
    };
    let file = st.bookmarks.get();
    let trees = my_trees(&file, me);
    html! {
        div id="my-bookmarks-tree" {
            @for (list_id, name, nodes) in &trees {
                h3 { (name) }
                div.actions {
                    span.actions-left {
                        button.btn.primary.small type="button"
                            hx-get=(format!("/bookmarks/new?list={list_id}&refresh=manage-tree")) hx-target="#modal-body"
                            title=(crate::i18n::t("bookmarks.add_item_title")) { (layout::icon("plus")) (crate::i18n::t("bookmarks.add_item")) }
                    }
                }
                @if nodes.is_empty() {
                    p.muted { (crate::i18n::t("bookmarks.nothing_here")) }
                } @else {
                    ul.tree {
                        @for n in &sorted_level(nodes, false) {
                            (manage_node_row(n, list_id, 0))
                        }
                    }
                }
            }
            p.muted { (crate::i18n::t("bookmarks.manage_footer")) }
        }
    }
}

fn manage_node_row(n: &Node, list_id: &str, depth: usize) -> Markup {
    let list = canon_list(list_id);
    html! {
        li data-bookmark-id=(n.id) {
            div.row {
                span.title {
                    @if let Some(u) = n.nav_href() {
                        // v0.0.52 (item 6): iframe-mode nodes
                        // navigate same-tab to /open/{id}.
                        @let framed = n.is_iframe();
                        a href=(u) target=[(!framed && n.new_window).then_some("_blank")] rel="noopener"
                            data-nonstandard-url=[n.nonstandard_url()]
                            data-nonstandard-comments=[n.nonstandard_url().and_then(|_| (!n.comments.is_empty()).then_some(n.comments.as_str()))] { (n.title) (layout::iframe_badge(n)) }
                    } @else {
                        (n.title)
                    }
                }
                span.meta {
                    @if let Some(u) = &n.url { code { (u) } }
                    @for t in &n.tags { span.chip { "#" (t) } }
                    @if node_pinned(n) { span.chip { (crate::i18n::t("bookmarks.pinned_chip")) } }
                }
                span.actions {
                    button.mini type="button" title=(crate::i18n::t("bookmarks.pin_unpin_title")) hx-post=(format!("/bookmarks/{}/pin?list={list}&refresh=manage-tree", n.id)) hx-target="#my-bookmarks-tree" hx-swap="outerHTML" { "📌" }
                    button.mini type="button" title=(crate::i18n::t("bookmarks.edit_title")) hx-get=(format!("/bookmarks/{}/edit?list={list}&refresh=manage-tree", n.id)) hx-target="#modal-body" { "✎" }
                    button.mini type="button" title=(crate::i18n::t("bookmarks.clone_title")) hx-post=(format!("/bookmarks/{}/clone?list={list}&refresh=manage-tree", n.id)) hx-target="#my-bookmarks-tree" hx-swap="outerHTML" { "⧉" }
                    button.mini type="button" title=(crate::i18n::t("bookmarks.add_inside_title_attr")) hx-get=(format!("/bookmarks/new?list={list}&parent={}&refresh=manage-tree", n.id)) hx-target="#modal-body" { "＋" }
                    button.mini.danger type="button" title=(crate::i18n::t("bookmarks.delete_title")) hx-delete=(format!("/bookmarks/{}?list={list}&refresh=manage-tree", n.id)) hx-target="#my-bookmarks-tree" hx-swap="outerHTML"
                        hx-on--confirm="event.preventDefault(); var c=window.EUConfirm; if(c){c('Delete item?','Delete this item? The Undo toast afterwards can bring it back.').then(function(ok){if(ok)event.detail.issueRequest();});}else{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}" { "✕" }
                }
            }
            @if !n.children.is_empty() {
                ul.tree style=(format!("margin-left: {}rem", (depth + 1) as f32 * 1.2)) {
                    @for c in &sorted_level(&n.children, false) {
                        (manage_node_row(c, list, depth + 1))
                    }
                }
            }
        }
    }
}

/// The section a mutation handler answers with: the nav section
/// of the mutated list by default, the Manage tree list when the
/// request came from the Manage tab (`?refresh=manage-tree`).
fn after_mutation(st: &AppState, v: &Viewer, refresh: &Option<String>, list_id: &str) -> Markup {
    if refresh.as_deref() == Some("manage-tree") {
        manage_tree_section(st, v)
    } else {
        list_section(st, v, list_id)
    }
}

// ---------------------------------------------------------------------------
// forms — the SAME node editor shape as the site trees
// (admin.rs `node_form`): kind / title / URL / tags / keywords /
// comments / new-window / in-navbar / icon picker, posting to
// the per-user endpoints. JS / widget fields are the only
// deliberate omissions (sysadmin-only, see the module docs).
// ---------------------------------------------------------------------------

#[derive(Deserialize, Default)]
struct NodeQ {
    list: Option<String>,
    parent: Option<String>,
    after: Option<String>,
    refresh: Option<String>,
}

fn node_form(
    action: &str,
    n: Option<&Node>,
    list_id: &str,
    parent: Option<&str>,
    after: Option<&str>,
    refresh: Option<&str>,
    placement: Option<&str>,
    dup_titles: &str,
    dup_urls: &str,
    next_divider: &str,
) -> Markup {
    let blank = Node::new("");
    let x = n.unwrap_or(&blank);
    let editing = n.is_some();
    let list = canon_list(list_id);
    let target = if refresh == Some("manage-tree") {
        "#my-bookmarks-tree".to_string()
    } else {
        format!("#{}", section_dom_id(list))
    };
    let kind = match x.kind {
        NodeKind::Divider => "divider",
        NodeKind::Js => "link",
        NodeKind::Link => {
            // v0.0.44 (Fix 7): same level-based default as the
            // site trees — a CREATE at a list's top level (no
            // parent) starts as a Folder; inside a folder, a URL.
            if x.url.is_none() && (editing || parent.is_none()) {
                "folder"
            } else {
                "link"
            }
        }
    };
    html! {
        // v0.0.50 (item 2): data-node-form — the same mark the
        // site node editor carries; app.ts's one delegated
        // URL-required validation + URL-row kind sync covers
        // both editors.
        // v0.0.72: the same stamps as the site editor
        // (admin.rs node_form) — data-next-divider for the
        // grey DIVIDERnn prefill on a create switched to
        // Divider, and on an EDIT data-edit-kind +
        // data-child-count so app.ts warns before Save
        // changes the type. A JS-kind node moved into My
        // Bookmarks stamps "js" here even though this form
        // has no JavaScript option: saving it converts it,
        // and the warning says so truthfully.
        form.bookmark-form hx-post=(action) hx-target=(target) hx-swap="outerHTML" data-node-form="1"
            data-next-divider=(next_divider)
            data-edit-kind=[editing.then_some(model::node_form_kind(x))]
            data-child-count=[editing.then_some(x.children.len().to_string())]
            data-widget-id=[editing.then_some(x.widget_id.as_deref()).flatten()]
            data-has-js-code=[(editing && !(x.html.is_empty() && x.css.is_empty() && x.js.is_empty())).then_some("1")]
            hx-on--after-request="if(event.detail.successful) document.getElementById('modal').close()" {
            h2.modal-title { @if editing { (crate::i18n::t("bookmarks.form_edit_item")) } @else { (crate::i18n::t("bookmarks.form_add_item")) } }
            @if let Some(p) = placement { p.muted { (p) } }
            @if let Some(r) = refresh { input type="hidden" name="refresh" value=(r); }
            input type="hidden" name="list" value=(list);
            @if let Some(p) = parent { input type="hidden" name="parent" value=(p); }
            @if let Some(a) = after { input type="hidden" name="after" value=(a); }
            label { (crate::i18n::t("bookmarks.type_label"))
                select name="kind" {
                    option value="link" selected[kind == "link"] { (crate::i18n::t("bookmarks.type_url")) }
                    option value="folder" selected[kind == "folder"] { (crate::i18n::t("bookmarks.type_folder")) }
                    option value="divider" selected[kind == "divider"] { (crate::i18n::t("bookmarks.type_divider")) }
                }
            }
            // v0.0.56 (item 1): the title is unique among its
            // siblings, and so is the URL value — the live check
            // (app.ts `data-dup-titles` / `data-dup-urls`) flags a
            // duplicate in red as you type.
            // v0.0.72 (item 1): a DIVIDERnn divider title is a
            // hidden name — grey here, plain line out there
            // (admin.rs node_form has the full note).
            label { (crate::i18n::t("bookmarks.title_label")) input.divider-placeholder[x.kind == NodeKind::Divider && model::is_divider_placeholder(&x.title)] name="title" maxlength="200" required autofocus data-dup-titles=(dup_titles) value=(x.title); }
            p.muted data-divider-hint hidden[x.kind != NodeKind::Divider] { (crate::i18n::t("admin.divider_name_hint")) }
            // v0.0.50 (item 2): the URL row follows the Type —
            // hidden for a Folder (folders never carry a URL),
            // aria-required for a URL item, whose save is refused
            // without one (app.ts validates before the request;
            // MyNodeForm::validate re-checks on the server). The
            // error line is what app.ts unhides on a blocked
            // submit. No native `required` — the browser bubble
            // would replace the app's own message (v0.0.31).
            label data-url-row hidden[kind == "folder"] { (crate::i18n::t("bookmarks.url_label")) input name="url" data-dup-urls=(dup_urls) value=(x.url.clone().unwrap_or_default()) placeholder=(crate::i18n::t("bookmarks.url_placeholder")) aria-required=[if kind == "link" { Some("true") } else { None }]; }
            p.error data-url-error hidden { (crate::i18n::t("bookmarks.url_required")) }
            p.muted data-url-row hidden[kind == "folder"] { (crate::i18n::t("bookmarks.url_help")) }
            // v0.0.52 (item 6): "Open in iframe" — URL items
            // only, the same kind-synced row as the site node
            // editor (app.ts shows it only for Type=URL).
            div.checks data-iframe-row hidden[kind != "link"] {
                label.inline { input type="checkbox" name="open_in_iframe" checked[x.open_in_iframe]; (crate::i18n::t("admin.open_iframe_text")) }
                span.muted { (crate::i18n::t("admin.open_iframe_hint")) }
            }
            label { (crate::i18n::t("bookmarks.hashtags_label")) input name="tags" value=(x.tags.join(", ")) placeholder="#hash1 #hashtag2"; }
            label { (crate::i18n::t("bookmarks.keywords_label")) input name="keywords" value=(x.keywords.join(", ")); }
            label { (crate::i18n::t("bookmarks.comments_label")) input name="comments" maxlength="300" value=(x.comments); }
            label.inline { input type="checkbox" name="new_window" checked[x.new_window]; (crate::i18n::t("bookmarks.open_new_tab")) }
            label.inline { input type="checkbox" name="in_navbar" checked[x.in_navbar]; (crate::i18n::t("bookmarks.show_in_navbar")) }
            // v0.0.45: same kind-linked icon default as the site
            // trees — a folder create starts with the folder icon,
            // a URL create with none; edits keep the stored icon.
            (layout::icon_picker_kind(x.icon.as_deref().or(if !editing && kind == "folder" { Some("folder") } else { None }), x.custom_icon.as_deref(), !editing))
            div.actions {
                span.actions-left {
                    @if let Some(n) = n {
                        button.btn type="button" data-action="clone-item" data-url=(format!("/bookmarks/{}/clone?list={list}", n.id)) data-method="post" title=(crate::i18n::t("bookmarks.clone_item_note")) { (layout::icon("copy")) (crate::i18n::t("bookmarks.clone_button")) }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/bookmarks/{}?list={list}", n.id)) data-method="delete" title=(crate::i18n::t("bookmarks.delete_item_title")) { (layout::icon("trash-2")) (crate::i18n::t("bookmarks.delete_button")) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("bookmarks.save")) }
                    button.btn type="button" data-action="close-dialog" { (crate::i18n::t("bookmarks.cancel")) }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct MyNodeForm {
    title: String,
    kind: Option<String>,
    url: Option<String>,
    comments: Option<String>,
    tags: Option<String>,
    keywords: Option<String>,
    new_window: Option<String>,
    /// v0.0.52 (item 6): the "Open in iframe" checkbox
    /// (present = ticked); stored only on a URL item — the
    /// shared kind invariant clears it otherwise.
    open_in_iframe: Option<String>,
    in_navbar: Option<String>,
    icon: Option<String>,
    custom_icon: Option<String>,
    /// v0.0.49 (item 7): the shared picker's manual-pick signal
    /// (see admin.rs `NodeForm::icon_manual`): "0" = untouched
    /// picker (server applies the kind default), anything else
    /// or absent = the submitted icon is respected.
    icon_manual: Option<String>,
    list: Option<String>,
    parent: Option<String>,
    after: Option<String>,
    refresh: Option<String>,
}

impl MyNodeForm {
    /// The site node editor's validation rules (NodeForm::apply),
    /// minus the sysadmin-only fields: title required; URL kept
    /// verbatim for links (a bare domain is normalised to
    /// https://… — the one courtesy the old bookmark form had,
    /// now applied exactly like the old form did); folders and
    /// dividers carry no URL.
    /// v0.0.50 (item 2): the same validation as the site node
    /// editor (admin.rs `NodeForm::validate`): a title is
    /// always required, and a URL item MUST carry a URL — an
    /// empty URL on a URL item used to store a Link node with
    /// `url: None`, which IS a folder in this model, so the
    /// item silently became a folder. Checked before any
    /// mutation (and before the edit handler's undo stash).
    fn validate(&self) -> anyhow::Result<()> {
        if self.title.trim().is_empty() {
            anyhow::bail!(crate::i18n::t("bookmarks.title_required"));
        }
        let url_type = !matches!(self.kind.as_deref(), Some("folder") | Some("divider"));
        if url_type && self.url.as_deref().unwrap_or("").trim().is_empty() {
            anyhow::bail!(crate::i18n::t("bookmarks.url_required"));
        }
        Ok(())
    }

    fn apply(&self, n: &mut Node) -> anyhow::Result<()> {
        self.validate()?;
        let title = self.title.trim();
        n.title = title.to_string();
        let folder = self.kind.as_deref() == Some("folder");
        n.kind = if self.kind.as_deref() == Some("divider") {
            NodeKind::Divider
        } else {
            NodeKind::Link
        };
        let url = self.url.as_deref().unwrap_or("").trim();
        n.url = if folder || n.kind == NodeKind::Divider || url.is_empty() {
            None
        } else {
            Some(normalize_url(url))
        };
        n.new_window = self.new_window.is_some();
        // v0.0.52 (item 6): iframe mode, URL items only (the
        // invariant below re-checks); new_window keeps its
        // stored value for when iframe mode is unticked.
        n.open_in_iframe = self.open_in_iframe.is_some();
        n.in_navbar = self.in_navbar.is_some();
        n.tags = model::parse_words(self.tags.as_deref().unwrap_or(""));
        n.keywords = model::parse_words(self.keywords.as_deref().unwrap_or(""));
        n.comments = self.comments.as_deref().unwrap_or("").trim().to_string();
        let (icon, custom_icon) = clean_icons(self.icon.as_deref(), self.custom_icon.as_deref());
        n.icon = icon;
        n.custom_icon = custom_icon;
        // v0.0.49 (item 7): the SAME kind/icon invariant as the
        // site-tree editor — folder ⟹ no URL; untouched picker
        // ⟹ folder gets "folder", a URL gets no icon; a manual
        // pick wins. See `Node::apply_kind_icon_invariant`.
        let manual_icon = self.icon_manual.as_deref() != Some("0");
        n.apply_kind_icon_invariant(folder, manual_icon);
        n.updated_at = now_iso();
        Ok(())
    }
}

/// A bare domain ("example.com") becomes "https://example.com";
/// absolute http(s) URLs and site-relative paths pass through.
fn normalize_url(raw: &str) -> String {
    let u = raw.trim().to_string();
    if u.starts_with("http://") || u.starts_with("https://") || u.starts_with('/') {
        u
    } else {
        format!("https://{u}")
    }
}

/// Clean the picker's two hidden fields, exactly like the site
/// node editor: a custom icon is only accepted when it is an
/// image under /uploads/.
fn clean_icons(icon: Option<&str>, custom_icon: Option<&str>) -> (Option<String>, Option<String>) {
    let ic = icon.unwrap_or("").trim();
    let icon = (!ic.is_empty()).then(|| ic.to_string());
    let ci = custom_icon.unwrap_or("").trim();
    let ci_ok = !ci.is_empty()
        && ci.starts_with("/uploads/")
        && !ci.contains("..")
        && matches!(
            ci.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str(),
            "png" | "jpg" | "jpeg" | "gif" | "webp" | "ico"
        );
    (icon, ci_ok.then(|| ci.to_string()))
}

// ---------------------------------------------------------------------------
// handlers
// ---------------------------------------------------------------------------

async fn new_form(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<NodeQ>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let list = q.list.as_deref().unwrap_or("");
    let file = st.bookmarks.get();
    if list_display_name(&file, &owner, list).is_none() {
        return Err(AppError::not_found(crate::i18n::t("bookmarks.list_not_found")));
    }
    let list_name = list_display_name(&file, &owner, list).unwrap_or_default();
    // v0.0.41: `after` wins over `parent` when both are present
    // (a nested link's + carries its parent folder AND the
    // after-anchor): the create handler inserts AFTER the
    // clicked sibling, so the text says so — the site trees'
    // wording for the identical operation. Before, the parent
    // branch won and the text read "inside the folder", which
    // describes the container, not the landing slot.
    let placement = if q.after.as_deref().is_some_and(|s| !s.is_empty()) {
        Some(crate::i18n::tf("bookmarks.placement_after", &[("list", &list_name)]))
    } else if let Some(p) = q.parent.as_deref().filter(|s| !s.is_empty()) {
        let parent_title = find_list(&file, &owner, list)
            .and_then(|l| model::find(&l.nodes, p))
            .map(|n| n.title.clone());
        Some(match parent_title {
            Some(t) => crate::i18n::tf("bookmarks.placement_inside", &[("folder", &t), ("list", &list_name)]),
            None => crate::i18n::tf("bookmarks.placement_in_list", &[("list", &list_name)]),
        })
    } else {
        Some(crate::i18n::tf("bookmarks.placement_top", &[("list", &list_name)]))
    };
    // v0.0.56 (item 1): the sibling lists the live duplicate
    // check compares against (top level when no parent).
    let parent = q.parent.as_deref().filter(|s| !s.is_empty());
    let (dup_titles, dup_urls, next_divider) = find_list(&file, &owner, list)
        .map(|l| (
            crate::model::sibling_titles_json(&l.nodes, parent, None),
            crate::model::sibling_urls_json(&l.nodes, parent, None),
            crate::model::next_divider_title(&l.nodes),
        ))
        .unwrap_or_else(|| ("[]".to_string(), "[]".to_string(), "DIVIDER01".to_string()));
    Ok(node_form(
        "/bookmarks",
        None,
        list,
        q.parent.as_deref(),
        q.after.as_deref(),
        q.refresh.as_deref(),
        placement.as_deref(),
        &dup_titles,
        &dup_urls,
        &next_divider,
    ))
}

/// v0.0.40: the X-EU-Node-Id header the site-tree handlers send
/// (admin.rs `node_id_header`) — app.ts reads it after a save and
/// reveals + flashes the row in the refreshed navbar. Inserted
/// into the undo HeaderMap these handlers already return.
fn with_node_id(mut h: HeaderMap, id: &str) -> HeaderMap {
    if let Ok(v) = header::HeaderValue::from_str(id) {
        h.insert("X-EU-Node-Id", v);
    }
    h
}

async fn create(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<MyNodeForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    let owner = me(&v)?;
    let list_id = f.list.clone().unwrap_or_default();
    let mut node = Node::new("");
    f.apply(&mut node).map_err(|e| AppError::bad(e.to_string()))?;
    node.id = new_id();
    let node_id = node.id.clone();
    let parent = f.parent.as_deref().filter(|s| !s.is_empty());
    let after = f.after.as_deref().filter(|s| !s.is_empty());
    // v0.0.56 (item 1): same sibling-duplicate rule as the
    // registry trees (admin.rs) — same title or same URL under
    // the same parent. Checked BEFORE the undo stash, so a
    // rejected add leaves no orphan trash entry behind. A list
    // that does not exist yet (a fresh user's default list is
    // created on first write by ensure_list_mut below) has no
    // siblings to collide with, so the check is skipped — the
    // write path below still refuses a genuinely unknown list.
    {
        let file = st.bookmarks.get();
        if let Some(list) = find_list(&file, &owner, &list_id) {
            if let Some(dup) = crate::model::find_node_dup(
                &list.nodes,
                parent,
                &node.title,
                node.url.as_deref(),
                None,
                node.kind == NodeKind::Divider,
            ) {
                return Err(match dup {
                    crate::model::NodeDup::Title(t) => AppError::bad(crate::i18n::tf(
                        "admin.err_node_title_duplicate",
                        &[("title", &t)],
                    )),
                    crate::model::NodeDup::Url(u) => AppError::bad(crate::i18n::tf(
                        "admin.err_node_url_duplicate",
                        &[("url", &u)],
                    )),
                });
            }
            // v0.0.72 (item 1): renumber a colliding DIVIDERnn
            // to the list's next free one (admin.rs create has
            // the full note).
            if node.kind == NodeKind::Divider
                && crate::model::divider_placeholder_taken(&list.nodes, &node.title, None)
            {
                node.title = crate::model::next_divider_title(&list.nodes);
            }
        }
    }
    // Stash the new node BEFORE inserting it (kind my-node-added:
    // the undo removes exactly this node again).
    let token = crate::trash::stash(
        &st,
        "my-node-added",
        &node.title,
        serde_json::to_value(&node)?,
        node_ctx(&owner, &list_id),
    )?;
    let title = node.title.clone();
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, &list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        if let Some(a) = after {
            // Sibling directly after `a` (same parent).
            let path = model::locate(&list.nodes, a)
                .ok_or_else(|| anyhow::anyhow!("item not found"))?;
            let (parent_id, idx) = parent_and_index(&list.nodes, &path);
            model::insert_at(&mut list.nodes, parent_id.as_deref(), idx + 1, node)?;
        } else {
            model::insert(&mut list.nodes, parent, node)?;
        }
        Ok(())
    })?;
    Ok((
        with_node_id(crate::trash::undo_headers_with_action(&token, &title, "add"), &node_id),
        after_mutation(&st, &v, &f.refresh, &list_id),
    ))
}

async fn edit_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NodeQ>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let list = q.list.as_deref().unwrap_or("");
    let file = st.bookmarks.get();
    let l = find_list(&file, &owner, list).ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
    let n = model::find(&l.nodes, &id).ok_or_else(|| AppError::not_found("item not found"))?;
    // v0.0.56 (item 1): the sibling lists the live duplicate
    // check compares against — scoped to the node's CURRENT
    // parent, the node itself excluded.
    let parent = crate::model::parent_of(&l.nodes, &id);
    let dup_titles = crate::model::sibling_titles_json(&l.nodes, parent.as_deref(), Some(&id));
    let dup_urls = crate::model::sibling_urls_json(&l.nodes, parent.as_deref(), Some(&id));
    Ok(node_form(
        &format!("/bookmarks/{id}"),
        Some(n),
        list,
        None,
        None,
        q.refresh.as_deref(),
        None,
        &dup_titles,
        &dup_urls,
        &crate::model::next_divider_title(&l.nodes),
    ))
}

async fn update(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<MyNodeForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    let owner = me(&v)?;
    let list_id = f.list.clone().unwrap_or_default();
    // v0.0.50 (item 2): validate BEFORE the undo stash (see
    // MyNodeForm::validate) — a rejected edit leaves no orphan
    // trash entry.
    f.validate()?;
    // v0.0.56 (item 1): same sibling-duplicate rule as create,
    // scoped to the node's CURRENT parent; the node itself is
    // excluded, so saving an unchanged title / URL passes. A
    // list that does not exist yet has no siblings — the `old`
    // lookup right below still 404s for it, as before.
    // v0.0.72 (item 1): a divider edit landing on a DIVIDERnn
    // another node uses is renumbered fresh (admin.rs update).
    let mut renumber_to: Option<String> = None;
    {
        let file = st.bookmarks.get();
        if let Some(list) = find_list(&file, &owner, &list_id) {
            let parent = crate::model::parent_of(&list.nodes, &id);
            if let Some(dup) = crate::model::find_node_dup(
                &list.nodes,
                parent.as_deref(),
                f.title.trim(),
                f.url.as_deref(),
                Some(&id),
                f.kind.as_deref() == Some("divider"),
            ) {
                return Err(match dup {
                    crate::model::NodeDup::Title(t) => AppError::bad(crate::i18n::tf(
                        "admin.err_node_title_duplicate",
                        &[("title", &t)],
                    )),
                    crate::model::NodeDup::Url(u) => AppError::bad(crate::i18n::tf(
                        "admin.err_node_url_duplicate",
                        &[("url", &u)],
                    )),
                });
            }
            if f.kind.as_deref() == Some("divider")
                && crate::model::divider_placeholder_taken(&list.nodes, f.title.trim(), Some(&id))
            {
                renumber_to = Some(crate::model::next_divider_title(&list.nodes));
            }
        }
    }
    // Stash the PRE-edit node (kind my-node-edited: undo puts it
    // back in place of the edited one).
    let old = {
        let file = st.bookmarks.get();
        let l = find_list(&file, &owner, &list_id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
        model::find(&l.nodes, &id)
            .cloned()
            .ok_or_else(|| AppError::not_found("item not found"))?
    };
    let token = crate::trash::stash(
        &st,
        "my-node-edited",
        &old.title,
        serde_json::to_value(&old)?,
        node_ctx(&owner, &list_id),
    )?;
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, &list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        let n = model::find_mut(&mut list.nodes, &id)
            .ok_or_else(|| anyhow::anyhow!("item not found"))?;
        // Children survive an edit (a folder stays a folder's
        // contents) — apply() only rewrites the node's own fields.
        // v0.0.72 (item 2 audit): they now survive EVERY type
        // change, matching the site trees. Before this, the
        // restore below ran only when the save left no URL, so
        // Folder -> URL (or Divider -> URL) in My Bookmarks
        // silently DELETED the children — recoverable only via
        // the Undo toast / history, and inconsistent with the
        // site editor, which always kept them stored. The
        // kind-change warning modal can now truthfully say
        // "children stay stored" on both editors.
        let children = std::mem::take(&mut n.children);
        f.apply(n).map_err(|e| anyhow::anyhow!(e.to_string()))?;
        n.children = children;
        if let Some(t) = &renumber_to {
            n.title = t.clone();
        }
        Ok(())
    })?;
    Ok((
        with_node_id(crate::trash::undo_headers_with_action(&token, &old.title, "edit"), &id),
        after_mutation(&st, &v, &f.refresh, &list_id),
    ))
}

async fn remove(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NodeQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    let owner = me(&v)?;
    let list_id = q.list.as_deref().unwrap_or("");
    let (node, parent_id, index) = {
        let file = st.bookmarks.get();
        let l = find_list(&file, &owner, list_id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
        let path = model::locate(&l.nodes, &id)
            .ok_or_else(|| AppError::not_found("item not found"))?;
        let node = model::find(&l.nodes, &id).unwrap().clone();
        let (parent_id, index) = parent_and_index(&l.nodes, &path);
        (node, parent_id, index)
    };
    let token = crate::trash::stash(
        &st,
        "my-node",
        &node.title,
        serde_json::to_value(&node)?,
        serde_json::json!({
            "username": owner, "list": canon_list(list_id),
            "parent_id": parent_id, "index": index,
        }),
    )?;
    let title = node.title.clone();
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        model::remove(&mut list.nodes, &id)
            .map(|_| ())
            .ok_or_else(|| anyhow::anyhow!("item not found"))
    })?;
    Ok((
        crate::trash::undo_headers(&token, &title),
        after_mutation(&st, &v, &q.refresh, list_id),
    ))
}

/// (parent id, index within the parent level) for a locate() path.
fn parent_and_index(nodes: &[Node], path: &[usize]) -> (Option<String>, usize) {
    let Some((last, parent_path)) = path.split_last() else {
        return (None, 0);
    };
    let mut pid = None;
    let mut cur: &[Node] = nodes;
    for &i in parent_path {
        match cur.get(i) {
            Some(n) => {
                pid = Some(n.id.clone());
                cur = &n.children;
            }
            None => break,
        }
    }
    (pid, *last)
}

async fn toggle_pin(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NodeQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    let owner = me(&v)?;
    let list_id = q.list.as_deref().unwrap_or("");
    let old = {
        let file = st.bookmarks.get();
        let l = find_list(&file, &owner, list_id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
        model::find(&l.nodes, &id)
            .cloned()
            .ok_or_else(|| AppError::not_found("item not found"))?
    };
    // A pin toggle is an edit of the node: stash the pre-toggle
    // node so Undo restores the old pin state (kind my-node-edited).
    let token = crate::trash::stash(
        &st,
        "my-node-edited",
        &old.title,
        serde_json::to_value(&old)?,
        node_ctx(&owner, list_id),
    )?;
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        let n = model::find_mut(&mut list.nodes, &id)
            .ok_or_else(|| anyhow::anyhow!("item not found"))?;
        let now = !node_pinned(n);
        set_node_pinned(n, now);
        n.updated_at = now_iso();
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &old.title, "edit"),
        after_mutation(&st, &v, &q.refresh, list_id),
    ))
}

async fn clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NodeQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    let owner = me(&v)?;
    let list_id = q.list.as_deref().unwrap_or("");
    let new_id = st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        model::clone_node(&mut list.nodes, &id, None)
    })?;
    let copy = {
        let file = st.bookmarks.get();
        let l = find_list(&file, &owner, list_id).unwrap();
        model::find(&l.nodes, &new_id).unwrap().clone()
    };
    let token = crate::trash::stash(
        &st,
        "my-node-added",
        &copy.title,
        serde_json::to_value(&copy)?,
        node_ctx(&owner, list_id),
    )?;
    Ok((
        with_node_id(crate::trash::undo_headers_with_action(&token, &copy.title, "clone"), &new_id),
        after_mutation(&st, &v, &q.refresh, list_id),
    ))
}

#[derive(Deserialize)]
struct DragBody {
    parent: Option<String>,
    before: Option<String>,
    after: Option<bool>,
}

/// POST /bookmarks/{id}/drag?list=… — the navbar drag for My
/// Bookmarks rows (app.ts initNavDrag, tree key `my:<list>`):
/// same body shape and undo contract as the site trees' drag,
/// but the move never leaves the owner's own list.
async fn drag(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NodeQ>,
    Json(body): Json<DragBody>,
) -> Result<Json<Value>, AppError> {
    let owner = me(&v)?;
    let list_id = q.list.as_deref().unwrap_or("");
    // Stash the ORIGINAL location first (kind my-node-moved).
    let (node, parent_id, index) = {
        let file = st.bookmarks.get();
        let l = find_list(&file, &owner, list_id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
        let path = model::locate(&l.nodes, &id)
            .ok_or_else(|| AppError::not_found("item not found"))?;
        let node = model::find(&l.nodes, &id).unwrap().clone();
        let (p, i) = parent_and_index(&l.nodes, &path);
        (node, p, i)
    };
    let token = crate::trash::stash(
        &st,
        "my-node-moved",
        &node.title,
        serde_json::json!({ "node_id": id }),
        serde_json::json!({
            "username": owner, "list": canon_list(list_id),
            "parent_id": parent_id, "index": index,
        }),
    )?;
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, list_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        // Resolve the drop into (parent, index) with the same
        // before-anchor rule as the site trees' navbar drag.
        let parent = body.parent.as_deref().filter(|s| !s.is_empty());
        if let Some(before_id) = body.before.as_deref().filter(|s| !s.is_empty()) {
            let path = model::locate(&list.nodes, before_id)
                .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.drop_target_not_found")))?;
            let (bp, bi) = parent_and_index(&list.nodes, &path);
            let idx = if body.after.unwrap_or(false) { bi + 1 } else { bi };
            model::place(&mut list.nodes, &id, bp.as_deref(), idx)?;
        } else if let Some(p) = parent {
            let len = model::find(&list.nodes, p).map(|n| n.children.len()).unwrap_or(0);
            model::place(&mut list.nodes, &id, Some(p), len)?;
        } else {
            let len = list.nodes.len();
            model::place(&mut list.nodes, &id, None, len)?;
        }
        Ok(())
    })?;
    Ok(Json(serde_json::json!({
        "ok": true, "id": id,
        "undo_token": token, "undo_label": node.title, "undo_action": "drag",
    })))
}

// ---------------------------------------------------------------------------
// per-user lists: rename / clone / delete (the header actions,
// mirroring the site trees). Rename and clone are plain form
// POSTs that redirect back to the page the user was on; delete
// is an hx-post that stashes the WHOLE list as one "my-list"
// trash entry, so the Undo toast restores it complete. The
// DEFAULT list can be renamed and cloned but never deleted.
// ---------------------------------------------------------------------------

/// The path+query of the Referer header ("/" when absent).
fn back_to(headers: &HeaderMap) -> String {
    headers
        .get(header::REFERER)
        .and_then(|v| v.to_str().ok())
        .and_then(|r| {
            let after_scheme = r.split("://").nth(1).unwrap_or(r);
            after_scheme.find('/').map(|i| after_scheme[i..].to_string())
        })
        .filter(|p| p.starts_with('/') && !p.starts_with("//"))
        .unwrap_or_else(|| "/".to_string())
}

/// A list name must be non-empty, ≤ 80 chars, and unique among
/// the owner's lists.
fn clean_list_name(
    file: &UserBookmarksFile,
    me: &str,
    raw: &str,
    exclude_id: &str,
) -> Result<String, AppError> {
    let name = raw.trim().to_string();
    if name.is_empty() {
        return Err(AppError::bad(crate::i18n::t("bookmarks.list_needs_name")));
    }
    if name.chars().count() > 80 {
        return Err(AppError::bad(crate::i18n::t("bookmarks.list_name_too_long")));
    }
    if file.lists.iter().any(|l| {
        l.username.eq_ignore_ascii_case(me)
            && l.id != exclude_id
            && l.name.eq_ignore_ascii_case(&name)
    }) {
        return Err(AppError::bad(crate::i18n::t("bookmarks.list_name_taken")));
    }
    if exclude_id != DEFAULT_LIST_ID
        && name.eq_ignore_ascii_case(&default_list_name(file, me))
        && !file
            .lists
            .iter()
            .any(|l| l.username.eq_ignore_ascii_case(me) && l.id == DEFAULT_LIST_ID)
    {
        return Err(AppError::bad(crate::i18n::t("bookmarks.list_name_taken")));
    }
    Ok(name)
}

#[derive(Deserialize)]
struct ListNameForm {
    name: Option<String>,
}

async fn list_rename_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let file = st.bookmarks.get();
    let name = list_display_name(&file, &owner, &id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
    let is_default = canon_list(&id) == DEFAULT_LIST_ID;
    Ok(html! {
        form.stack method="post" action=(format!("/bookmarks/lists/{id}/rename")) {
            h2 { (crate::i18n::tf("bookmarks.rename_list_heading", &[("name", &name)])) }
            p.muted { (crate::i18n::t("bookmarks.rename_list_note")) }
            label { (crate::i18n::t("bookmarks.list_name_label")) input name="name" maxlength="80" required autofocus data-select-all value=(name); }
            div.actions {
                span.actions-left {
                    // v0.0.51 (item 5): the Tag Editor for THIS
                    // list only (the shared app.ts modal, scoped
                    // to the owner's list).
                    button.btn type="button" data-tag-editor data-tag-scope=(format!("my:{id}")) data-tag-label=(name) { (layout::icon("tag")) (crate::i18n::t("buttonboard.tag_editor")) }
                    @if !is_default {
                        button.btn.danger type="button"
                            hx-post=(format!("/bookmarks/lists/{id}/delete"))
                            hx-on--confirm="event.preventDefault(); var c=window.EUConfirm; if(c){c('Delete list?','Delete this list and everything in it? The Undo toast afterwards can bring it back.').then(function(ok){if(ok)event.detail.issueRequest();});}else{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}"
                            title=(crate::i18n::t("bookmarks.delete_list_title")) { (layout::icon("trash-2")) (crate::i18n::t("bookmarks.delete_list")) }
                    } @else {
                        // v0.0.39 (Figa's polish): the default list
                        // explains why there is no Delete button,
                        // instead of silently lacking one.
                        em.muted { (crate::i18n::tf("bookmarks.default_list_no_delete", &[("name", &name)])) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("bookmarks.rename")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("bookmarks.cancel")) }
                }
            }
        }
    })
}

async fn list_rename(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    headers: HeaderMap,
    Form(f): Form<ListNameForm>,
) -> Result<Response, AppError> {
    let owner = me(&v)?;
    let (old_name, name) = {
        let file = st.bookmarks.get();
        let old = list_display_name(&file, &owner, &id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
        // v0.0.44: a duplicate/empty name is a user error on a
        // plain form post — redirect back with `?error=` (toast)
        // instead of landing on AppError's bare text page.
        let name = match clean_list_name(&file, &owner, f.name.as_deref().unwrap_or(""), canon_list(&id)) {
            Ok(n) => n,
            Err(e) => {
                return Ok(Redirect::to(&crate::trash::error_redirect(
                    &back_to(&headers),
                    &e.1,
                ))
                .into_response());
            }
        };
        (old, name)
    };
    // Undo of a rename puts the old name back (kind my-list-renamed).
    let token = crate::trash::stash(
        &st,
        "my-list-renamed",
        &old_name,
        serde_json::json!({ "old_name": old_name }),
        node_ctx(&owner, &id),
    )?;
    st.bookmarks.update(|file| {
        let list = ensure_list_mut(file, &owner, &id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
        list.name = name.clone();
        Ok(())
    })?;
    // v0.0.40: land with this list's nav section highlighted.
    let section = if canon_list(&id) == DEFAULT_LIST_ID {
        "my-bookmarks".to_string()
    } else {
        format!("my-list-{}", canon_list(&id))
    };
    let target = crate::trash::with_hl(
        &crate::trash::undo_redirect_with_action(&back_to(&headers), &token, &old_name, "rename"),
        &format!("section:{section}"),
    );
    Ok(Redirect::to(&target).into_response())
}

async fn list_clone_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let file = st.bookmarks.get();
    let name = list_display_name(&file, &owner, &id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("bookmarks.list_not_found")))?;
    let count = find_list(&file, &owner, &id).map(|l| count_nodes(&l.nodes)).unwrap_or(0);
    Ok(html! {
        form.stack method="post" action=(format!("/bookmarks/lists/{id}/clone")) {
            h2 { (crate::i18n::tf("bookmarks.clone_list_heading", &[("name", &name)])) }
            p.muted { (crate::i18n::tf("bookmarks.clone_list_note", &[("n", &count.to_string())])) }
            label { (crate::i18n::t("bookmarks.new_list_name_label")) input name="name" maxlength="80" autofocus data-select-all value=(crate::i18n::tf("bookmarks.copy_name", &[("name", &name)])); }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("bookmarks.clone_list")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("bookmarks.cancel")) }
                }
            }
        }
    })
}

fn count_nodes(nodes: &[Node]) -> usize {
    nodes.iter().map(|n| 1 + count_nodes(&n.children)).sum()
}

async fn list_clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    headers: HeaderMap,
    Form(f): Form<ListNameForm>,
) -> Result<Response, AppError> {
    let owner = me(&v)?;
    let name = {
        let file = st.bookmarks.get();
        if list_display_name(&file, &owner, &id).is_none() {
            return Err(AppError::not_found(crate::i18n::t("bookmarks.list_not_found")));
        }
        // v0.0.44: duplicate clone name → `?error=` redirect
        // (toast), as in list_rename above.
        match clean_list_name(&file, &owner, f.name.as_deref().unwrap_or(""), "") {
            Ok(n) => n,
            Err(e) => {
                return Ok(Redirect::to(&crate::trash::error_redirect(
                    &back_to(&headers),
                    &e.1,
                ))
                .into_response());
            }
        }
    };
    let new_list_id = new_id();
    st.bookmarks.update(|file| {
        // v0.0.41 bug fix: the DEFAULT list's entry is created
        // lazily (ensure_list_mut) — a fresh user cloning their
        // (empty) default list has NO stored entry yet, so the
        // old find_list read failed with crate::i18n::t("bookmarks.list_not_found") even
        // though the clone form had just rendered for that same
        // list (list_display_name fabricates the default). Resolve
        // the default through ensure_list_mut (a missing entry
        // clones as an empty list); an unknown EXTRA list still
        // fails. (list_rename already used ensure_list_mut, and
        // list_delete refuses the default outright, so neither
        // had this trap.)
        // v0.0.63 (item 2): the clone copies the source
        // list's display switches too (see the field docs —
        // the default list's switches govern every list, so
        // this keeps the stored file truthful).
        let (src, src_show) = if canon_list(&id) == DEFAULT_LIST_ID {
            let l = ensure_list_mut(file, &owner, &id)
                .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
            (l.nodes.clone(), (l.show_in_navbar, l.show_in_buttonboard, l.autosort))
        } else {
            let l = find_list(file, &owner, &id)
                .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("bookmarks.list_not_found")))?;
            (l.nodes.clone(), (l.show_in_navbar, l.show_in_buttonboard, l.autosort))
        };
        let copies: Vec<Node> = src.iter().map(model::clone_detached).collect();
        file.lists.push(UserBookmarkList {
            id: new_list_id.clone(),
            username: owner.clone(),
            name: name.clone(),
            nodes: copies,
            // v0.0.55 (item 5): a cloned list starts collapsed,
            // like a cloned site tree.
            expand_by_default: false,
            show_in_navbar: src_show.0,
            show_in_buttonboard: src_show.1,
            autosort: src_show.2,
        });
        Ok(())
    })?;
    // Undo of a clone removes the new list (kind my-list-added).
    let token = crate::trash::stash(
        &st,
        "my-list-added",
        &name,
        serde_json::json!({ "list_id": new_list_id }),
        node_ctx(&owner, ""),
    )?;
    // v0.0.40: land with the NEW list's nav section highlighted.
    let target = crate::trash::with_hl(
        &crate::trash::undo_redirect_with_action(&back_to(&headers), &token, &name, "clone"),
        &format!("section:my-list-{new_list_id}"),
    );
    Ok(Redirect::to(&target).into_response())
}

async fn list_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let owner = me(&v)?;
    if canon_list(&id) == DEFAULT_LIST_ID {
        return Err(AppError::bad(crate::i18n::t("bookmarks.default_list_cannot_delete")));
    }
    let (entry, index) = {
        let file = st.bookmarks.get();
        let Some(i) = file
            .lists
            .iter()
            .position(|l| l.username.eq_ignore_ascii_case(&owner) && l.id == id)
        else {
            return Err(AppError::not_found(crate::i18n::t("bookmarks.list_not_found")));
        };
        (file.lists[i].clone(), i)
    };
    // Stash the whole list FIRST (entry + its whole node tree).
    let list_name = entry.name.clone();
    let token = crate::trash::stash(
        &st,
        "my-list",
        &entry.name,
        serde_json::to_value(&entry)?,
        serde_json::json!({ "index": index }),
    )?;
    st.bookmarks.update(|file| {
        file.lists
            .retain(|l| !(l.username.eq_ignore_ascii_case(&owner) && l.id == id));
        Ok(())
    })?;
    let mut h = HeaderMap::new();
    h.insert(
        "HX-Redirect",
        header::HeaderValue::from_str(&crate::trash::undo_redirect(
            &back_to(&headers),
            &token,
            &list_name,
        ))
        .map_err(|_| AppError::bad(crate::i18n::t("bookmarks.bad_redirect")))?,
    );
    Ok((h, "").into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// v0.0.4 legacy: the desc -> comments migration on the OLD
    /// flat record shape (kept parseable for old trash entries
    /// and migrator fixtures).
    #[test]
    fn old_desc_bookmark_still_parses() {
        let old: UserBookmark = serde_json::from_str(
            r#"{"id":"ad3-001","username":"admin","title":"Admindash3","url":"/","desc":"the old note","tags":["docs"],"pinned":false}"#,
        )
        .unwrap();
        assert_eq!(old.comments, "the old note");
        assert!(old.new_window);
    }

    /// v0.0.39: a flat bookmark converts to the Node the schema
    /// step builds — same id/title/url, pinned in the extra map.
    #[test]
    fn flat_bookmark_converts_to_node() {
        let b: UserBookmark = serde_json::from_str(
            r#"{"id":"b1","username":"admin","title":"NAS","url":"https://nas/","comments":"box","tags":["infra"],"pinned":true,"new_window":false,"icon":"server"}"#,
        )
        .unwrap();
        let n = node_from_bookmark(&b);
        assert_eq!(n.id, "b1");
        assert_eq!(n.title, "NAS");
        assert_eq!(n.url.as_deref(), Some("https://nas/"));
        assert!(!n.new_window);
        assert!(node_pinned(&n));
        assert_eq!(n.icon.as_deref(), Some("server"));
        // The Node serialises back with "pinned": true at top
        // level (flattened extra), which is what the schema step
        // writes and what a re-read must preserve.
        let json = serde_json::to_string(&n).unwrap();
        let back: Node = serde_json::from_str(&json).unwrap();
        assert!(node_pinned(&back));
    }

    /// v0.0.39: lists are owner-scoped trees — my_trees returns
    /// the default list first (stored name when renamed) and
    /// never another user's lists.
    #[test]
    fn my_trees_are_owner_scoped() {
        let mut file = UserBookmarksFile::default();
        file.lists.push(UserBookmarkList {
            id: DEFAULT_LIST_ID.to_string(),
            username: "admin".to_string(),
            name: "Mine!".to_string(),
            nodes: vec![Node::new("A")],
            expand_by_default: false,
            show_in_navbar: false,
            show_in_buttonboard: false,
            autosort: true,
        });
        file.lists.push(UserBookmarkList {
            id: "l1".to_string(),
            username: "admin".to_string(),
            name: "Trips".to_string(),
            nodes: vec![],
            expand_by_default: false,
            show_in_navbar: false,
            show_in_buttonboard: false,
            autosort: true,
        });
        file.lists.push(UserBookmarkList {
            id: "l2".to_string(),
            username: "editor".to_string(),
            name: "Ed".to_string(),
            nodes: vec![],
            expand_by_default: false,
            show_in_navbar: false,
            show_in_buttonboard: false,
            autosort: true,
        });
        let mine = my_trees(&file, "admin");
        assert_eq!(mine.len(), 2);
        assert_eq!(mine[0].1, "Mine!");
        assert_eq!(mine[0].2.len(), 1);
        assert_eq!(mine[1].1, "Trips");
        let eds = my_trees(&file, "editor");
        assert_eq!(eds.len(), 2, "default (unnamed) + their own list");
        assert_eq!(eds[0].1, "My Bookmarks");
        assert_eq!(default_list_name(&file, "admin"), "Mine!");
        assert_eq!(list_display_name(&file, "editor", "l1"), None);
    }

    /// v0.0.39: list names are validated — non-empty, and unique
    /// among the owner's lists.
    #[test]
    fn list_names_are_unique_per_user() {
        let mut file = UserBookmarksFile::default();
        file.lists.push(UserBookmarkList {
            id: "l1".to_string(),
            username: "admin".to_string(),
            name: "Trips".to_string(),
            nodes: vec![],
            expand_by_default: false,
            show_in_navbar: false,
            show_in_buttonboard: false,
            autosort: true,
        });
        assert!(clean_list_name(&file, "admin", "  ", "").is_err());
        assert!(clean_list_name(&file, "admin", "trips", "").is_err(), "case-insensitive clash");
        assert!(clean_list_name(&file, "editor", "trips", "").is_ok(), "another user's name is free");
        assert_eq!(clean_list_name(&file, "admin", "Work", "").unwrap(), "Work");
    }
}


