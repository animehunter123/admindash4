//! Admin pages: the Manage admindash4 page and snapshot history.
//!
//! The editor is plain server-rendered HTML + htmx: every button POSTs to an endpoint that
//! mutates the tree and returns a fresh `#tree` fragment, which htmx swaps in.
use anyhow::anyhow;
use axum::{
    Form, Json, Router,
    extract::{Multipart, Path, Query, State},
    http::{HeaderMap, header},
    response::{IntoResponse, Redirect, Response},
    routing::{delete as route_delete, get, post},
};
use maud::{Markup, html};
use serde::Deserialize;
use std::collections::HashMap;

use crate::{
    AppState,
    ad::AdFile,
    auth::{DomainUsersFile, Role, UserRec, UsersFile, Viewer},
    backup,
    error::AppError,
    layout::{self, Shell},
    model::{self, Node, NodeKind, Widget},
    prefs::THEMES,
    store::AdmindashData,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/admin/tree", get(tree_page))
        .route("/admin/nodes", post(create))
        .route("/admin/nodes/new", get(new_form))
        .route("/admin/nodes/{id}", post(update))
        .route("/admin/nodes/{id}/edit", get(edit_form))
        .route("/admin/nodes/{id}/move", get(move_form).post(move_submit))
        .route("/admin/nodes/{id}/delete", post(delete))
        .route("/admin/nodes/{id}/clone", get(clone_form).post(clone))
        .route("/admin/nodes/{id}/up", post(up))
        .route("/admin/nodes/{id}/down", post(down))
        .route("/admin/nodes/{id}/place", post(place))
        // v0.0.23: the Button Board's drag-and-drop (reorder,
        // move/clone between the two trees and into folders).
        .route("/admin/nodes/{id}/drag", post(drag))
        // v0.0.27 §11: rename / clone / delete whole trees.
        .route("/admin/trees/{id}/rename", get(tree_rename_form).post(tree_rename))
        .route("/admin/trees/{id}/clone", get(tree_clone_form).post(tree_clone))
        .route("/admin/trees/{id}/delete", post(tree_delete))
        // v0.0.27 §16: delete the seed (#example) items a filter
        // matched — one item, or all of them at once.
        .route("/admin/nodes/cleanup", post(cleanup_all))
        .route("/admin/nodes/{id}/cleanup-delete", post(cleanup_delete))
        .route("/admin/users/new", get(user_new_form))
        .route("/admin/users", post(user_create))
        .route("/admin/users/{username}/edit", get(user_edit_form))
        .route(
            "/admin/users/{username}/clone",
            get(user_clone_form).post(user_clone),
        )
        .route(
            "/admin/users/{username}",
            post(user_update).delete(user_delete),
        )
        .route("/admin/site", post(update_site))
        // v0.0.6 §1: the combined Theme control's site-default half
        // (see theme_default_save below).
        .route("/admin/theme", post(theme_default_save))
        .route("/admin/apps", post(update_apps))
        // v0.0.4: the editable global shortcut registry — the
        // public JSON the app.ts dispatcher loads on pages without
        // the table, plus the admin-only CRUD the Manage section
        // posts to (see the handlers at the end of this file).
        .route("/api/shortcuts", get(shortcuts_json))
        .route("/admin/shortcuts", post(shortcut_create))
        .route("/admin/shortcuts/reset", post(shortcut_reset))
        .route("/admin/shortcuts/{id}", post(shortcut_update))
        .route("/admin/shortcuts/{id}/delete", post(shortcut_delete))
        .route("/admin/disk", get(disk_fragment))
        .route("/admin/backup/download", get(backup_download))
        .route("/admin/backup/restore", post(backup_restore))
        .route("/admin/backups/now", post(backup_now))
        .route("/admin/backups", get(backups_page))
        .route("/admin/backups/{name}", route_delete(backup_delete))
        .route("/admin/backups/{name}/download", get(backup_download_one))
        .route("/admin/backups/{name}/restore", post(backup_restore_one))
        // v0.0.29 item 6: the two destructive resets (own section
        // on the Manage page, #manage-reset) — each takes a system
        // backup FIRST, then resets through the normal store path.
        .route("/admin/reset/seed", post(reset_to_seed))
        .route("/admin/reset/empty-trees", post(reset_empty_trees))
        .route("/admin/history", get(history_page))
        .route("/admin/history/restore", post(history_restore))
        .route(
            "/admin/history/restore-backup",
            post(history_restore_backup),
        )
}

fn need_edit(v: &Viewer) -> Result<(), AppError> {
    if v.can_edit() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

fn tree_markup(nodes: &[Node], sel: &TreeSel) -> Markup {
    html! {
        div id="tree" {
            // v3.4 §4: the tree is COLLAPSED by default (no `open` on
            // the <details> below). One button expands/collapses every
            // subtree at once; it lives inside #tree so that after any
            // tree swap (which re-renders collapsed) the label is
            // correct again.
            //
            // DIAGNOSIS (v3.3 bug — the button did nothing): the old
            // button carried an inline
            // `hx-on--click="...querySelectorAll('details.subtree')..."`
            // handler. In htmx 2.x the double-dash form is the
            // *htmx-event* shorthand: `hx-on--click` registers for
            // the event `htmx:click` (see htmx's processHxOnWildcard:
            // a leading `-` in the event name is rewritten to
            // `htmx:`), and htmx never fires an `htmx:click` event —
            // so the handler NEVER ran. The other `hx-on--*`
            // attributes in this file (`--confirm`,
            // `--response-error`, `--after-request`) are fine, because
            // `htmx:confirm` / `htmx:response-error` /
            // `htmx:after-request` ARE real htmx events; a plain DOM
            // click is not. The selector itself was innocent: every
            // nested subtree IS `details.subtree` (tree_item renders
            // one per node with children, at every depth), and the
            // button being inside #tree was harmless too — htmx
            // re-processes the fresh button after each swap.
            // The fix is a real delegated handler in app.ts (bound
            // once on `document`, so tree swaps can't lose it) — no
            // inline handler on this button at all.
            div.actions {
                // v3.12 §3: the tree finally has its own New button.
                // The page header (top of /admin/tree) already had
                // "＋ Top-level item", but scrolled down at the tree
                // you could only see Expand all and the per-row ＋
                // (add child) — no way to add a top-level item without
                // scrolling back up. Same modal as the header button
                // and the per-row ＋ (GET /admin/nodes/new into
                // #modal-body); no `parent`, so it lands top-level.
                span.actions-left {
                    button.btn.primary.small type="button" hx-get=(format!("/admin/nodes/new{}", sel.q())) hx-target="#modal-body" title="Add a new top-level nav item" { "＋ New top-level item" }
                }
                span.actions-right {
                    button.btn.small type="button" id="expand-all-trees" title="Expand or collapse every subtree at once" {
                        "Expand all"
                    }
                }
            }
            @if nodes.is_empty() { p.muted { "The tree is empty. Add a top-level item." } }
            @else { ul.tree { @for n in nodes { (tree_item(n, sel)) } } }
        }
    }
}

/// The htmx `confirm`-event handler that asks the shared
/// promise-based modal (window.EUConfirm, built by the shell in
/// app.ts) and only issues the request when it resolves true. Same
/// pattern as the bookmark delete in bookmarks.rs, verified against
/// htmx 2.0.4: the event's detail carries issueRequest(), and
/// preventDefault() cancels the request. There is no native dialog
/// anywhere in the app — see V3-1-NOTES.md §11.
fn ask_then_issue(title: &str, message: &str) -> String {
    // Escape for the single-quoted JS string literals below: a title
    // or message carrying `'` or `\` (e.g. a username) must not break
    // out of the string. Plain text is unchanged by this.
    let esc = |s: &str| s.replace('\\', "\\\\").replace('\'', "\\'");
    let title = esc(title);
    let message = esc(message);
    format!(
        "event.preventDefault(); var c=window.EUConfirm; if(c){{c('{title}','{message}').then(function(ok){{if(ok)event.detail.issueRequest();}});}}else{{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}}"
    )
}

/// Inline handler (htmx `hx-on--response-error`, kebab-case — DOM
/// attribute names do not preserve case) that shows a 4xx/5xx
/// response body as a toast instead of failing silently. Used on the
/// Users modal forms and delete buttons: a validation failure or a
/// delete refusal (400) leaves the modal/table as-is and the server's
/// message is what the user sees. Same toast-construction pattern as
/// the fallback in `ask_then_issue` above.
const ERROR_TOAST: &str = "var t=document.createElement('div');t.className='toast';t.textContent=event.detail.xhr.responseText;(document.getElementById('toasts')||document.body).appendChild(t);";

fn act(
    label: &str,
    title: &str,
    id: &str,
    verb: &str,
    post: bool,
    confirm: Option<&str>,
    sel: &TreeSel,
) -> Markup {
    let url = format!("/admin/nodes/{id}{verb}{}", sel.q());
    if post {
        html! { button.mini type="button" title=(title) hx-post=(url) hx-target="#tree" hx-swap="outerHTML" hx-on--confirm=[confirm.map(|m| ask_then_issue("Delete item?", m))] { (label) } }
    } else {
        html! { button.mini type="button" title=(title) hx-get=(url) hx-target="#modal-body" { (label) } }
    }
}

fn tree_item(n: &Node, sel: &TreeSel) -> Markup {
    let id = n.id.as_str();
    // The `&tree=` suffix the Add-child button carries for a
    // non-Bookmarks tree ("&tree=admin", "&tree=clone:<id>").
    let tree_extra = {
        let q = sel.q();
        if q.is_empty() {
            String::new()
        } else {
            format!("&{}", &q[1..])
        }
    };
    html! {
        // `data-id` is what drag-and-drop (see F6 in the developer guide
        // and app.ts) uses to identify the dragged node.
        li data-id=(id) {
            div.row {
                span.title { @if n.kind == NodeKind::Divider { "── " } (n.title) }
                span.meta {
                    @if let Some(u) = &n.url { code { (u) } }
                    @if n.new_window { span.chip { "new tab" } }
                    @if !n.in_navbar { span.chip.off { "not in navbar" } }
                    @if !n.in_cards { span.chip.off { "not in cards" } }
                    @if n.is_new_active() { span.chip.new-badge title=(n.new_until_label().map(|u| format!("New until {u}")).unwrap_or_default()) { "new" } }
                    @for t in &n.tags { span.chip { "#" (t) } }
                    @if !n.secret.is_empty() { "🔑" }
                    @if let Some(w) = &n.widget_id { span.chip { "⚡ widget: " (w) } }
                    @if n.kind == NodeKind::Js { span.chip { "⚡ navitemjs" } }
                }
                span.actions {
                    (act("↑", "Move up", id, "/up", true, None, sel))
                    (act("↓", "Move down", id, "/down", true, None, sel))
                    button.mini type="button" title="Add child" hx-get=(format!("/admin/nodes/new?parent={id}{tree_extra}")) hx-target="#modal-body" { "＋" }
                    (act("✎", "Edit", id, "/edit", false, None, sel))
                    (act("⇄", "Move to another parent", id, "/move", false, None, sel))
                    (act("⧉", "Clone (with children)", id, "/clone", false, None, sel))
                    (act("✕", "Delete (with children)", id, "/delete", true, Some("Delete this item and all of its children?"), sel))
                }
            }
            @if !n.children.is_empty() {
                // v3.3 §4: collapsed by default — no `open` attribute.
                details.subtree {
                    summary { (n.children.len()) " child item(s)" }
                    ul.tree { @for c in &n.children { (tree_item(c, sel)) } }
                }
            }
        }
    }
}

/// Query flags the tree page shows as inline banners after a backup
/// restore (the restore handler redirects back here — a plain form
/// POST, so the result travels in the URL, not in a page body).
/// `backed_up` is the folder name the "Backup now" button just made.
#[derive(Deserialize, Default)]
struct TreeQuery {
    restored: Option<String>,
    restore_error: Option<String>,
    backed_up: Option<String>,
    renamed: Option<String>,
    /// v0.0.14: which tree the editor shows ("admin" =
    /// Administrative; anything else = Bookmarks).
    tree: Option<String>,
    /// v0.0.27 §16: the cleanup filter — free text matched
    /// against title / comments / URL, and one hashtag (with or
    /// without the leading `#`).
    cq: Option<String>,
    ctag: Option<String>,
    /// How many items the last cleanup delete removed (banner).
    cleaned: Option<String>,
    /// v0.0.29 item 6: which reset just ran ("seed" = reset to
    /// seeded defaults, "empty" = trees emptied) — the banner.
    reset: Option<String>,
}

/// v0.0.14: which of the two tree lists the tree editor is
/// editing — the Bookmarks tree (data key `tree`, the editor's
/// default) or the Administrative tree (data key `admin_tree`).
/// Carried as `?tree=admin` on every editor URL (row buttons,
/// modal forms, mutation posts), so a whole editing session
/// stays on the tree it started on.
///
/// v0.0.27 §11: a third shape — `Clone(id)`, a user-created tree
/// (`?tree=clone:<id>`), whose nodes live in its registry entry
/// (`tree.trees[]`). The editor treats all three shapes the same:
/// `nodes_of` reads the list, `update_nodes` writes it (through
/// the whole-file store, so a cross-tree move is one atomic
/// write with one history snapshot).
#[derive(Clone, PartialEq, Eq)]
enum TreeSel {
    Bookmarks,
    Administrative,
    Clone(String),
}

impl TreeSel {
    fn from_q(q: &Option<String>) -> TreeSel {
        match q.as_deref() {
            Some("admin") => TreeSel::Administrative,
            Some(s) if s.starts_with("clone:") && s.len() > 6 => {
                TreeSel::Clone(s["clone:".len()..].to_string())
            }
            _ => TreeSel::Bookmarks,
        }
    }
    /// The URL suffix every editor URL for this tree carries.
    fn q(&self) -> String {
        match self {
            TreeSel::Administrative => "?tree=admin".to_string(),
            TreeSel::Bookmarks => String::new(),
            TreeSel::Clone(id) => format!("?tree=clone:{id}"),
        }
    }
    /// The registry id of this tree ("bookmarks" / "admin" / the
    /// clone's id) — the value the rename/clone routes and the
    /// registry helpers address it by.
    fn reg_id(&self) -> String {
        match self {
            TreeSel::Bookmarks => model::TREE_BOOKMARKS_ID.to_string(),
            TreeSel::Administrative => model::TREE_ADMIN_ID.to_string(),
            TreeSel::Clone(id) => id.clone(),
        }
    }
    /// The display name of this tree, from the registry (a missing
    /// registry entry falls back to the built-in name).
    fn display_name(&self, st: &AppState) -> String {
        let reg = st.tree.get().trees.clone();
        model::registry_tree_name(&reg, &self.reg_id())
    }
    /// Is this one of the two built-in trees?
    fn is_builtin(&self) -> bool {
        matches!(self, TreeSel::Bookmarks | TreeSel::Administrative)
    }
}

/// The node list of a tree, by value (cloned from the store).
/// Built-ins read their `tree` / `admin_tree` keys; a clone reads
/// its registry entry's nodes (an unknown clone id reads as an
/// empty list — the editor then shows "empty tree", and any
/// mutation on it fails in `update_nodes` below).
fn nodes_of(st: &AppState, sel: &TreeSel) -> Vec<Node> {
    let data = st.data.get();
    match sel {
        TreeSel::Bookmarks => data.tree.nodes.clone(),
        TreeSel::Administrative => data.admin_tree.nodes.clone(),
        TreeSel::Clone(id) => data
            .tree
            .trees
            .iter()
            .find(|e| &e.id == id)
            .map(|e| e.nodes.clone())
            .unwrap_or_default(),
    }
}

/// The node list of a tree, as a mutable borrow into the whole
/// dataset — the one place that knows where each tree's nodes
/// live. Used inside `st.data.update` closures only.
fn nodes_in_data<'a>(
    data: &'a mut crate::store::AdmindashData,
    sel: &TreeSel,
) -> anyhow::Result<&'a mut Vec<Node>> {
    match sel {
        TreeSel::Bookmarks => Ok(&mut data.tree.nodes),
        TreeSel::Administrative => Ok(&mut data.admin_tree.nodes),
        TreeSel::Clone(id) => data
            .tree
            .trees
            .iter_mut()
            .find(|e| &e.id == id)
            .map(|e| &mut e.nodes)
            .ok_or_else(|| anyhow!("tree not found")),
    }
}

/// Mutate one tree's node list through the whole-file store (one
/// atomic write + one history snapshot + one system backup, like
/// every other mutation — see store.rs). The list is normalised
/// afterwards (every node keeps a unique id), exactly as the old
/// per-section `JsonStore::update` did.
fn update_nodes<R>(
    st: &AppState,
    sel: &TreeSel,
    f: impl FnOnce(&mut Vec<Node>) -> anyhow::Result<R>,
) -> anyhow::Result<R> {
    st.data.update(|data| {
        let nodes = nodes_in_data(data, sel)?;
        let out = f(nodes)?;
        // Normalise in place (fresh ids for any node that lost
        // one along the way — the same pass the section store ran).
        let mut tf = model::TreeFile {
            nodes: std::mem::take(nodes),
            trees: vec![],
        };
        model::normalize_tree(&mut tf);
        *nodes = tf.nodes;
        Ok(out)
    })
}

/// The registry (read from the Bookmarks section, repaired in
/// memory — the repair is persisted by the next registry write,
/// and by the v12->v13 migration for old files).
fn registry_of(st: &AppState) -> Vec<model::TreeEntry> {
    let mut reg = st.tree.get().trees.clone();
    model::ensure_tree_registry(&mut reg);
    reg
}

/// Mutate the registry through the whole-file store.
fn update_registry<R>(
    st: &AppState,
    f: impl FnOnce(&mut Vec<model::TreeEntry>) -> anyhow::Result<R>,
) -> anyhow::Result<R> {
    st.data.update(|data| {
        model::ensure_tree_registry(&mut data.tree.trees);
        f(&mut data.tree.trees)
    })
}

// ---------------------------------------------------------------------------
// v0.0.30 §undo-delete — the trash's re-insert half for trees.
// ---------------------------------------------------------------------------

/// The `TreeSel` for a registry id (`"bookmarks"` / `"admin"` / a
/// clone's id) — the inverse of `TreeSel::reg_id`.
fn tree_sel_from_reg_id(reg_id: &str) -> TreeSel {
    match reg_id {
        "bookmarks" => TreeSel::Bookmarks,
        "admin" => TreeSel::Administrative,
        other => TreeSel::Clone(other.to_string()),
    }
}

/// Put a trashed tree node back: same id, same parent, same slot
/// (clamped to the end when the list shrank since). Refuses when a
/// node with that id is already there, or its parent is gone —
///
/// the caller (trash.rs `restore`) puts the entry back on any
/// error, so a refused restore loses nothing.
pub(crate) fn restore_tree_node(
    st: &AppState,
    tree: &str,
    parent_id: Option<&str>,
    index: usize,
    node: Node,
) -> anyhow::Result<()> {
    let sel = tree_sel_from_reg_id(tree);
    update_nodes(st, &sel, |nodes| {
        if model::find(nodes, &node.id).is_some() {
            anyhow::bail!("That item is already back.");
        }
        let siblings: &mut Vec<Node> = match parent_id {
            Some(pid) => {
                let Some(parent) = model::find_mut(nodes, pid) else {
                    anyhow::bail!("The folder this item lived in is gone — restore the folder first (Manage → History).");
                };
                &mut parent.children
            }
            None => nodes,
        };
        let at = index.min(siblings.len());
        siblings.insert(at, node);
        Ok(())
    })
}

/// Put a trashed whole tree (a cloned tree) back in the registry
/// at its old slot. Refuses when a tree with that id is already
/// there.
pub(crate) fn restore_tree_entry(
    st: &AppState,
    index: usize,
    entry: model::TreeEntry,
) -> anyhow::Result<()> {
    update_registry(st, |reg| {
        if reg.iter().any(|e| e.id == entry.id) {
            anyhow::bail!("That tree is already back.");
        }
        let at = index.min(reg.len());
        reg.insert(at, entry);
        Ok(())
    })
}

/// The `?tree=` query every node endpoint accepts.
#[derive(Deserialize, Default)]
struct TreeQ {
    tree: Option<String>,
}

async fn tree_page(State(st): State<AppState>, v: Viewer, Query(q): Query<TreeQuery>) -> Response {
    if !v.can_edit() {
        return Redirect::to("/login?next=/admin/tree").into_response();
    }
    // v0.0.14: which tree the editor below edits (Bookmarks by
    // default, Administrative with ?tree=admin).
    let sel = TreeSel::from_q(&q.tree);
    // v0.0.27 §12: "my" is not a Node tree — it is the viewer's
    // own bookmarks, rendered by bookmarks.rs below. The tab still
    // switches here; the section body branches on it.
    let show_my = q.tree.as_deref() == Some("my");
    let tree: Vec<Node> = if show_my { vec![] } else { nodes_of(&st, &sel) };
    let registry = registry_of(&st);
    let sel_name = if show_my {
        "My Bookmarks".to_string()
    } else {
        sel.display_name(&st)
    };
    // v0.0.27 §16: the cleanup filter (plain GET — a full page
    // reload, so it never fights manage.ts's live section filter).
    let cq = q.cq.clone().unwrap_or_default();
    let ctag = q.ctag.clone().unwrap_or_default();
    let filtering = !cq.trim().is_empty() || !ctag.trim().is_empty();
    let site = st.site.get();
    // v0.0.2: the current browser theme for the Manage theme picker
    // (same rule as layout.rs — no saved theme when saved themes
    // are disallowed, so the picker shows the OS-derived theme).
    let theme_now = if site.allow_saved_theme {
        v.theme.as_deref()
    } else {
        None
    };
    // v0.0.6 §1: what the ONE theme picker shows as selected — the
    // saved browser choice first, else a concrete site default,
    // else nothing (the picker then offers "System", and app.ts
    // syncTheme fills in the OS-derived theme on load, as before).
    let theme_selected: Option<&str> = theme_now.or_else(|| {
        if THEMES.contains(&site.default_theme.as_str()) {
            Some(site.default_theme.as_str())
        } else {
            None
        }
    });
    let theme_is_system = theme_selected.is_none();
    // v0.0.6 §1: "1" when the viewer is an admin (manage.ts saves
    // the site default too), "0" for editors (browser-only pick).
    let theme_admin = if v.is_admin() { "1" } else { "0" };
    let manage_title = format!("Manage {}", site.site_title);
    let err = st.tree.last_error();
    // v0.0.29 item 6: the Reset section shows live counts, so the
    // admin sees what the two resets would destroy before pressing
    // either button. (Hoisted out of the template — no @let inside
    // html!, same rule as the Users reads above.)
    let reset_counts = {
        let d = st.data.get();
        (d.tree_node_count(), d.admin_tree_node_count(), d.admin_bookmarks.bookmarks.len())
    };
    // Users section (§8) reads — hoisted out of the template so the
    // markup stays plain Maud (no @let inside html!).
    let ad = st.ad.get();
    let local_users = st.users.get();
    let domain_users = st.domain.get();
    layout::shell(
        &st,
        &v,
        Shell { title: &manage_title, current: "/admin/tree", search_index: None, async_css: false },
        html! {
            main.wide {
                div.panel-head {
                    h1 { "Manage " (site.site_title) }
                    span.actions {
                        // v0.0.14: the "＋ Top-level item" and
                        // "＋ Add user" shortcut buttons that used to
                        // live here are GONE (Lock: they duplicate
                        // the buttons inside the tree and Users
                        // sections below).
                        a.btn href="/admin/history" { "History" }
                        a.btn href="/" { "← Home" }
                    }
                }
                // In-page navigation (v3.11 §3): this page is long —
                // five sections, and the link tree alone can be hundreds
                // of rows. A sticky "On this page" nav (the docs-site
                // pattern) jumps to each section instead of scrolling,
                // and a scroll-spy (app.ts initManageNav) highlights the
                // section you are in. The sections below are
                // <section id="manage-…"> so the anchors have a target;
                // scroll-margin-top (panels.css) keeps the heading out
                // from under the sticky top bar + nav. Nothing is hidden
                // or collapsed — every section is still fully on the
                // page, so no functionality is lost.
                // v0.0.6 §2: the Manage search lives IN this nav now,
                // as a magnifier at the far right (same expandable
                // pattern as the top-bar search): click it and the
                // input opens, filtering the sections below live
                // (manage.js). It never navigates away and never
                // searches bookmarks.
                nav.manage-nav aria-label="On this page" {
                    span.manage-nav-label { "On this page:" }
                    a href="#manage-site" data-manage-nav="manage-site" { "Site settings" }
                    a href="#manage-pages" data-manage-nav="manage-pages" { "Pages & sections" }
                    a href="#manage-tree" data-manage-nav="manage-tree" { "Trees" }
                    a href="#manage-users" data-manage-nav="manage-users" { "Users" }
                    @if v.is_admin() {
                        a href="#manage-backup" data-manage-nav="manage-backup" { "Backup" }
                        a href="#manage-reset" data-manage-nav="manage-reset" { "Reset" }
                        a href="#manage-disk" data-manage-nav="manage-disk" { "Disk usage" }
                    }
                    a href="#manage-help" data-manage-nav="manage-help" { "Keyboard shortcuts" }
                    span #manage-search-wrap class="manage-search-wrap manage-search-collapsed" {
                        button #manage-search-toggle type="button" class="manage-search-toggle" title="Search Manage settings" aria-label="Search Manage settings" aria-expanded="false" { (layout::icon("search")) }
                        input #manage-search type="search" placeholder="Search Manage settings…" aria-label="Search Manage settings" autocomplete="off" spellcheck="false";
                        span.manage-search-hint { "Esc clears" }
                    }
                }
                @if q.renamed.as_deref() == Some("1") {
                    div.banner { strong { "Site renamed ✓" } " — the new name is used everywhere from the next page load (top bar, tab title, footer)." }
                }
                @if let Some(n) = &q.cleaned {
                    div.banner { strong { "Cleanup ✓" } " — deleted " (n) " matching item(s). The change is in the history + backups like any other edit." }
                }
                @if q.restored.as_deref() == Some("1") {
                    div.banner { strong { "Backup restored ✓" } " — the data files were replaced from the backup. The state before the restore was snapshotted first, so it is on /admin/history if you need it back." }
                }
                @if let Some(name) = &q.backed_up {
                    div.banner { strong { "Backup created ✓" } " — " code { (name) } " is on " a href="/admin/history" { "/admin/history" } "." }
                }
                @if let Some(e) = &q.restore_error {
                    div.banner.error { strong { "Restore failed: " } (e) " — nothing was changed." }
                }
                @if q.reset.as_deref() == Some("seed") {
                    div.banner { strong { "Reset to seeded defaults ✓" } " — the trees, posts, widgets and tags are the #example seed again. A backup of the previous state was taken first — see " a href="/admin/history" { "History" } " to undo it." }
                }
                @if q.reset.as_deref() == Some("empty") {
                    div.banner { strong { "Trees emptied ✓" } " — the Bookmarks tree, the Administrative tree and My Bookmarks are empty. A backup of the previous state was taken first — see " a href="/admin/history" { "History" } " to undo it." }
                }
                @if let Some(e) = err { div.banner.error { strong { "JSON error on disk: " } (e) } }
                p.muted {
                    "Two tree lists feed the navbar and the search: Bookmarks (public) and Administrative (logged-in only, red in the navbar). "
                    "The editor below edits one at a time — switch with the tabs above it. Top-level items with “in navbar” show in the navbar; “in cards” items show on the Links page. "
                    "You can also edit data/admindash4.json by hand (the `tree` and `admin_tree` sections); changes are picked up automatically."
                }
                p.muted {
                    "The navigation — the sidebar lists in left mode, the Bookmarks / Administrative dropdowns in top mode — and the link cards show a ✎ pencil on every item and sub-item to editors/admins — "
                    "hover it and click to edit that item in place, without coming here. There is no Manage mode any more "
                    "(v3.5 §0): the pencils are always visible to editors/admins, no toggle is needed to see them. "
                    "A nav item with a “Launch widget” id opens that widget (sandboxed JavaScript) "
                    "when clicked, instead of navigating."
                }
                section.manage-section id="manage-site" {
                    // Site settings (v3.5 §7): the site name is config,
                    // not a hardcoded string — it lives in
                    // `data/admindash4.json -> site.site_title` (default
                    // "admindash4"), is rendered server-side from there
                    // on every page (top-bar brand, <title>, footer,
                    // Manage heading), and is included in backups like
                    // any other data file, so it survives upgrades. The
                    // form below is a plain POST back here; the next page
                    // load already shows the new name — no restart.
                    // Admin-only: editors see the heading + a note.
                    div.panel-head {
                        h2 { "Site settings" }
                    }
                    @if v.is_admin() {
                        p.muted {
                            "The name shown in the top bar, the browser tab title, the footer and this page's heading. "
                            "Saved to data/admindash4.json — it is included in backups and survives upgrades, and the next page load already uses the new name."
                        }
                        // v0.0.6 §3: this form submits via fetch
                        // (manage.ts), not a plain POST — a validation
                        // failure shows inline in #manage-site-form-error
                        // instead of an error page, and the page never
                        // navigates away on failure. `data-manage-fetch`
                        // marks it for that handler, `data-manage-dirty`
                        // for the floating Save / Revert bar (§4).
                        form.stack id="manage-site-form" method="post" action="/admin/site" data-manage-fetch="1" data-manage-label="Site settings" data-manage-dirty="1" {
                            label { "Site title" input name="site_title" required maxlength="80" value=(site.site_title); }
                            div.site-favicon-setting {
                                label { "Site favicon / brand icon" }
                                input type="hidden" id="site-favicon-url" name="favicon_url" value=(site.favicon_url);
                                div.site-favicon-row {
                                    img #site-favicon-preview src=(site.favicon_url) alt="Current site favicon preview" width="40" height="40";
                                    span #site-favicon-name.muted {
                                        @if site.favicon_url == "/static/favicon.png" { "Default dashboard icon" }
                                        @else if site.favicon_url == "/static/favicon.ico" { "Dashboard icon (ICO)" }
                                        @else if site.favicon_url.starts_with("/uploads/") { "Custom upload" }
                                        @else if let Some(name) = site.favicon_url.rsplit('/').next() { (name.trim_end_matches(".svg")) }
                                        @else { (site.favicon_url.as_str()) }
                                    }
                                    label.btn for="site-favicon-upload" { "Upload image…" }
                                    input #site-favicon-upload type="file" accept=".ico,.png,.jpg,.jpeg,.gif,.webp" hidden;
                                    button.btn type="button" id="site-favicon-reset" title="Restore the built-in favicon" { "Reset default" }
                                }
                                // v0.0.20: visual icon grid (same style as the tree editor
                                // icon picker) instead of a text-only <select>.
                                label { "Pick a built-in icon"
                                    input id="site-favicon-filter" type="search" placeholder="Filter icons…" autocomplete="off";
                                }
                                div.icon-picker-grid id="site-favicon-grid" role="listbox" aria-label="Built-in site icons" {
                                    button.icon-picker-item type="button" data-favicon="/static/favicon.png"
                                        class=(if site.favicon_url == "/static/favicon.png" { "icon-picker-item selected" } else { "icon-picker-item" })
                                        title="Default dashboard icon" {
                                        img src="/static/favicon.png" alt="" width="20" height="20";
                                        span { "default" }
                                    }
                                    // v0.0.34: the ICO stays pickable (same
                                    // drawing, BMP/DIB-encoded) for anyone
                                    // who prefers it — the v21->v22 step
                                    // only rewrites the stored default.
                                    button.icon-picker-item type="button" data-favicon="/static/favicon.ico"
                                        class=(if site.favicon_url == "/static/favicon.ico" { "icon-picker-item selected" } else { "icon-picker-item" })
                                        title="Dashboard icon (ICO)" {
                                        img src="/static/favicon.ico" alt="" width="20" height="20";
                                        span { "ico" }
                                    }
                                    @if let Ok(entries) = std::fs::read_dir(st.cfg.static_dir.join("icons")) {
                                        @for entry in entries.flatten() {
                                            @let file = entry.file_name().to_string_lossy().to_string();
                                            @if file.ends_with(".svg") && file.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.') {
                                                @let url = format!("/static/icons/{file}");
                                                @let name = file.trim_end_matches(".svg").to_string();
                                                button.icon-picker-item type="button" data-favicon=(url.as_str())
                                                    class=(if site.favicon_url == url.as_str() { "icon-picker-item selected" } else { "icon-picker-item" })
                                                    title=(name.as_str()) {
                                                    img src=(url.as_str()) alt="" width="20" height="20";
                                                    span { (name) }
                                                }
                                            }
                                        }
                                    }
                                }
                                p.muted { "Pick a local SVG icon from the grid, or upload ICO/PNG/JPG/GIF/WEBP (max 2 MB). Prefer a square image — the browser scales it for the tab and the brand mark. Uploads are stored as-is (not re-encoded), so keep files small (under ~200 KB is ideal) to avoid slowing page loads for every visitor." }
                                p id="site-favicon-status" class="muted" aria-live="polite" {}
                            }
                            label { "Search placeholder" input name="search_placeholder" required maxlength="120" value=(site.search_placeholder); }
                            label { "Previous searches shown (0 hides them)" input type="number" name="search_history_limit" min="0" max="50" value=(site.search_history_limit); }
                            // v0.0.5 §2: the flyout close grace, in
                            // seconds (the stored value is ms —
                            // `SiteConfig.flyout_close_delay_ms`,
                            // default 600). app.ts reads it from the
                            // served page and uses it for the
                            // hover-close timer in both nav modes.
                            label { "Flyout menus: seconds before a menu closes after the mouse leaves (0–2 seconds)" input type="number" name="flyout_close_delay_secs" min="0" max="2" step="0.1" value=(format!("{:.1}", site.flyout_close_delay_ms as f64 / 1000.0)); }
                            // v0.0.6 §1: the "Allow a saved theme"
                            // checkbox moved into the Theme section
                            // below (it belongs to this form via the
                            // `form` attribute, so it still saves with
                            // this Save button).
                            // v0.0.3 §8a — radio CARDS, not bare
                            // labels. Root cause of the old bug (the
                            // labels rendered at the far right):
                            // panels.css has
                            // `input:not([type=checkbox]) { width:
                            // 100% }`, which stretches EVERY
                            // non-checkbox input to full width — and a
                            // radio is not a checkbox, so the radio
                            // itself filled the whole label row and
                            // pushed its text to the far right. The
                            // fix is a higher-specificity rule in
                            // app.css (`form.stack label
                            // input[type="radio"] { width: auto }`),
                            // not !important. The cards keep the same
                            // POST (/admin/site) and the same radio
                            // names, so no-JS still saves with the
                            // Save button below; with JS, app.ts
                            // applies the choice immediately (body
                            // class + localStorage) and saves the
                            // server default via fetch, no reload
                            // (see app.ts `applyNavPosition`).
                            div.nav-position {
                                span.nav-position-label { "Navigation position" }
                                div.nav-cards role="radiogroup" aria-label="Navigation position" {
                                    label.nav-card {
                                        input type="radio" name="navbar_position" value="top" checked[site.navbar_position != "left"];
                                        span.nav-card-body {
                                            strong { "Top" }
                                            span { "Menus sit across the top of the page (default)." }
                                        }
                                    }
                                    label.nav-card {
                                        input type="radio" name="navbar_position" value="left" checked[site.navbar_position == "left"];
                                        span.nav-card-body {
                                            strong { "Left" }
                                            span { "Sidebar on the left, as before." }
                                        }
                                    }
                                }
                                p.muted { "Picking one applies it right away in this browser and saves it as the site default for everyone else. The top-bar button (layout-dashboard icon) switches just this browser." }
                            }
                            // v0.0.15: the position can differ once a
                            // user logs in (Lock's convenience case:
                            // left for visitors, top when logged in).
                            // "Same as visitors" is the default and
                            // keeps the one-position behaviour.
                            div.nav-position {
                                span.nav-position-label { "Navigation position — when logged in" }
                                div.nav-cards role="radiogroup" aria-label="Navigation position when logged in" {
                                    label.nav-card {
                                        input type="radio" name="navbar_position_user" value="" checked[site.navbar_position_user.is_empty()];
                                        span.nav-card-body {
                                            strong { "Same as visitors" }
                                            span { "One position for everyone (the setting above)." }
                                        }
                                    }
                                    label.nav-card {
                                        input type="radio" name="navbar_position_user" value="top" checked[site.navbar_position_user == "top"];
                                        span.nav-card-body {
                                            strong { "Top" }
                                            span { "Logged-in users get the top navbar." }
                                        }
                                    }
                                    label.nav-card {
                                        input type="radio" name="navbar_position_user" value="left" checked[site.navbar_position_user == "left"];
                                        span.nav-card-body {
                                            strong { "Left" }
                                            span { "Logged-in users get the sidebar." }
                                        }
                                    }
                                }
                                p.muted { "Saved with the Site settings Save button. A per-browser choice made with the nav-toggle button still wins in that browser." }
                            }
                            // v0.0.6 §1: the old "Default theme for new
                            // visitors" fieldset lived here — it is gone:
                            // the ONE theme picker in the Theme section
                            // below saves the default (POST /admin/theme,
                            // manage.ts) at the same time as it applies
                            // the theme to this browser.
                            // v3.16 §3: which fields the search matches.
                            // At least one must stay on — the form will
                            // not let the last box be unchecked (app.ts
                            // guard) and the server forces Label back on
                            // if all three arrive off. Keywords, the
                            // breadcrumb path and comments are always
                            // searched too, as lower-priority matches.
                            fieldset {
                                legend { "What the search matches" }
                                label.inline { input type="checkbox" name="search_match_label" checked[site.search_match_label]; " Label name — the bookmark / nav item title." }
                                label.inline { input type="checkbox" name="search_match_url" checked[site.search_match_url]; " URL — searching also matches saved URLs, and a result whose label did not match shows its URL underneath so you can see why it matched." }
                                label.inline { input type="checkbox" name="search_match_tags" checked[site.search_match_tags]; " Tags — including the #tag syntax in the search box." }
                                p.muted { "At least one must stay on. Turning a field off only stops it matching — it does not hide anything." }
                            }
                            // v0.0.14: which tree list(s) the home
                            // search searches, per login state.
                            // Defaults: visitors search Bookmarks;
                            // logged-in users search Administrative
                            // (and their search box turns red).
                            fieldset {
                                //label.chk { "Show search scope toggle in th search bar"    input type="checkbox" name="search_scope_toggle" value="1" checked[site.search_scope_toggle]; }
                                label.inline { input type="checkbox" name="search_scope_toggle" value="1" checked[site.search_scope_toggle]; "Show search scope toggle in th search bar" }
                                legend { "Which lists the search searches" }
                                label { "Logged-out visitors search"
                                    select name="search_scope_anon" {
                                        option value="bookmarks" selected[site.search_scope_anon == "bookmarks"] { "Bookmarks only" }
                                        option value="administrative" selected[site.search_scope_anon == "administrative"] { "Administrative only" }
                                        option value="both" selected[site.search_scope_anon == "both"] { "Both lists" }
                                    }
                                }
                                label { "Logged-in users search"
                                    select name="search_scope_user" {
                                        option value="bookmarks" selected[site.search_scope_user == "bookmarks"] { "Bookmarks only" }
                                        option value="administrative" selected[site.search_scope_user == "administrative"] { "Administrative only" }
                                        option value="both" selected[site.search_scope_user == "both"] { "Both lists" }
                                    }
                                }
                                p.muted { "The Administrative list is the red, logged-in-only tree (servers, logins, secrets). Searching it while logged out would expose its titles and URLs in the search index — the default keeps visitors on Bookmarks only." }
                            }
                            // v0.0.27 §7: "Open full Board by
                            // default". Site settings, not Pages &
                            // sections: Pages & sections answers
                            // whether the board page exists for a
                            // viewer; this answers how the home-page
                            // section renders (all buttons, or the
                            // first 12 Bookmarks + 6 Administrative
                            // with a "Show all" control). Default on
                            // — an old file without the field loads
                            // as on (model.rs `default_true`).
                            fieldset {
                                legend { "Button Board on the home page" }
                                label.inline { input type="checkbox" name="buttonboard_open_full_default" value="1" checked[site.buttonboard_open_full_default]; "Open full Board by default — the Button Board section on the home page shows every button, in the same order as the navbar, instead of only the first 12 Bookmarks + 6 Administrative ones. Uncheck to go back to the subset view with its “Show all” control." }
                                p.muted { "The full board is always one click away (“Open full board” → /buttonboard), whichever way this is set." }
                            }
                            // v0.0.29 §1: the AD / DNS master switch.
                            // It lives in the `ad` section
                            // (ad.ad_tools_enabled), not in `site`,
                            // but its control lives HERE on Manage —
                            // it cannot live on /admin/ad itself,
                            // because that page is hidden while the
                            // flag is off. Off by default on a fresh
                            // install; turning it on unlocks the AD
                            // settings page and the DNS/DHCP Cleaner
                            // (which still need their own switches).
                            // update_site saves it with a second
                            // store write (see below).
                            fieldset {
                                legend { "Active Directory / DNS tools" }
                                label.inline { input type="checkbox" name="ad_tools_enabled" value="1" checked[st.ad.get().ad_tools_enabled]; "Enable Active Directory / DNS tools" }
                                p.muted { "Turning this on unlocks the Active Directory settings page (/admin/ad) and the DNS/DHCP Cleaner page (/dns-dhcp-cleaner). When it is off, both pages are hidden entirely, even for admins — a visitor who opens either URL is sent home with a toast naming this switch. The cleaner still needs its own switches too (its apps-row visibility and its own “Enable cleaner” switch). Also settable directly in data/admindash4.json as ad.ad_tools_enabled (true / false); restart after a hand edit." }
                            }
                            p class="manage-form-error" id="manage-site-form-error" role="alert" hidden {}
                            div.actions {
                                span.actions-right {
                                    button.btn.primary type="submit" { "Save site settings" }
                                }
                            }
                        }
                    } @else {
                        p.muted { "The site name is managed by an admin." }
                    }
                    // v0.0.6 §1: ONE "Theme" section — the two old
                    // sections ("Default theme for new visitors" in
                    // the site form above, and "Your theme (this
                    // browser)") are merged here. One picker does
                    // both jobs at once: app.ts applies the pick to
                    // THIS browser immediately (POST /prefs/theme,
                    // live swap, no reload) and manage.ts saves the
                    // same pick as the site-wide default for new
                    // visitors (POST /admin/theme) when the viewer
                    // is an admin. Editors get the browser half
                    // only, and the paragraph below says so.
                    //
                    // THE BUG THIS FIXES (v0.0.5): changing the old
                    // Default dropdown light -> dark did nothing
                    // visible, because this browser already had a
                    // SAVED theme — the eu_theme cookie (else
                    // localStorage, else the server-side user pref)
                    // wins over the site default at first paint
                    // (layout.rs head script) and on load (app.ts
                    // syncTheme), so a new default only ever reached
                    // browsers with no saved choice. The combined
                    // picker overwrites the saved choice with the
                    // new pick (app.ts setTheme -> POST /prefs/theme),
                    // so the admin sees the new default immediately
                    // instead of their stale saved theme.
                    // The "Allow a saved theme" checkbox belongs to
                    // the site form above (form="manage-site-form"):
                    // it still saves with "Save site settings".
                    // When it is OFF, a pick only lasts until the
                    // next page load and the OS wins — over the site
                    // default too (v3.9 §1) — so the paragraph says
                    // that as well. "System" in the picker means
                    // "follow the OS" on both sides: it clears the
                    // browser's saved choice and saves "system" as
                    // the default.
                    @if v.can_edit() {
                        div.panel-head {
                            h2 { "Theme" }
                        }
                        @if v.is_admin() {
                            p.muted {
                                "Pick a theme and it applies to this browser right away — and, because you are an admin, it is also saved as the site-wide default theme for new visitors, replacing whatever theme this browser had saved before, so what you pick is what you see. "
                                "“System” means new visitors follow their operating system, and this browser goes back to following its OS too. "
                                "When “Allow a saved theme” (below) is off, a pick only lasts until the next page load and the operating system wins. "
                                "Pressing " code { "T" } " toggles dark / light; the picker has all 10 themes, and scrolling over it cycles them."
                            }
                            label.inline { input type="checkbox" name="allow_saved_theme" form="manage-site-form" checked[site.allow_saved_theme]; " Allow a saved theme — when a user picks a theme it is remembered in this browser (localStorage + cookie) and used on the next visit. When off, the page always follows the operating system's dark/light setting, and a picked theme only lasts until the next page load." }
                        } @else {
                            p.muted {
                                "Pick a theme and it applies to this browser right away. "
                                "Only admins can set the site-wide default theme for new visitors — your pick changes this browser only. "
                                "When “Allow a saved theme” is off, a pick only lasts until the next page load and the operating system wins. "
                                "Pressing " code { "T" } " toggles dark / light; the picker has all 10 themes, and scrolling over it cycles them."
                            }
                        }
                        form #theme-form class="theme-picker" method="post" action="/prefs/theme" data-admin=(theme_admin) data-save-default="/admin/theme" {
                            label for="theme-picker" class="sr-only" { "Theme" }
                            select #theme-picker name="theme" onchange="this.form.submit()" {
                                // v0.0.6 §1: the picker gains a
                                // "System" entry (v3.10 §2 had removed
                                // it) — it is the way back to
                                // OS-following, and the value an admin
                                // picks to save "system" as the site
                                // default. app.ts setTheme("system")
                                // already clears the saved choice.
                                option value="system" selected[theme_is_system] { "System — follow the operating system" }
                                @for t in THEMES {
                                    option value=(t) selected[theme_selected == Some(t)] { (layout::theme_label(t)) }
                                }
                            }
                            input type="hidden" name="next" value="/admin/tree";
                            noscript { button.btn.small type="submit" { "Apply" } }
                            p class="manage-form-error" id="theme-form-error" role="alert" hidden {}
                        }
                    }
                }
                section.manage-section id="manage-pages" {
                    // Pages & sections (v0.0.3 §8b, v0.0.5): the old
                    // "Applications" and "Page sections" sections
                    // merged into ONE table with ONE Save. Each row
                    // is now THREE checkboxes over the app's
                    // `visibility` object (`apps[].visibility` in
                    // the single JSON file — see model.rs
                    // `AppVisibility`):
                    //   * "Shown on Homepage" (home_<id>): the
                    //     app's home-page section (ButtonBoard
                    //     buttons, or the board / widgets / links
                    //     panel). Home is the SAME logged-out and
                    //     logged-in — there is only one <main> — so
                    //     this column has no login split. Apps with
                    //     no home section (CopyPasta, RemoteShell,
                    //     Kanban) are off here by default.
                    //   * "Shown on Navbar (without logon)"
                    //     (nav_anon_<id>) / "(with Logon)"
                    //     (nav_loggedin_<id>): the app's nav link,
                    //     for visitors / for logged-in users. Only
                    //     the nav differs by login state.
                    //   * ALL THREE OFF is OFF: the route 404s for
                    //     everyone (including editors/admins) and
                    //     the app contributes nothing to search.
                    //     Otherwise the route serves a viewer when
                    //     it is reachable FOR THEM: "Homepage" on
                    //     serves everyone (home is the same for
                    //     all), a Navbar box serves only its login
                    //     state — so RemoteShell, on for logged-in
                    //     users only, 404s for anonymous visitors
                    //     by URL too, not just in the nav.
                    //     (ButtonBoard is the exception that proves
                    //     the rule: its route IS home, so all-off
                    //     hides the buttons while the home page
                    //     itself still loads with the other panels.)
                    // One POST (POST /admin/apps, see update_apps
                    // below) saves all three columns.
                    div.panel-head { h2 { "Pages & sections" } }
                    @if v.is_admin() {
                        p.muted {
                            "Three switches per page — one table, one Save. "
                            "“Shown on Homepage” puts the page's section on the home page (the same home page for everyone, logged in or not — only the nav differs by login). "
                            "“Shown on Navbar” puts its link in the nav, separately for visitors without a logon and for logged-in users. "
                            "All three unchecked is OFF: the page's route answers 404 for everyone, and it disappears from search too."
                        }
                        // v0.0.6 §3: fetch submit (manage.ts) — see
                        // the site form above. `data-manage-dirty`
                        // puts this table under the floating Save /
                        // Revert bar (§4).
                        form.stack id="manage-apps-form" method="post" action="/admin/apps" data-manage-fetch="1" data-manage-label="Pages & sections" data-manage-dirty="1" {
                            input type="hidden" name="app_order" id="manage-apps-order" value="";
                            p.muted { "Drag a row (by its grip, or anywhere on the row) to change the order — the homepage sections and the navbar follow it on Save." }
                            table.history {
                                tr { th { "" } th { "Page" } th { "Kind" } th { "Route" } th { "Shown on Homepage (with & without login)" } th { "Shown on Navbar (without logon)" } th { "Shown on Navbar (with Logon)" } th { "What it is — and who sees it" } }
                                @for a in {
                                    // v0.0.23: rows render in the SAVED
                                    // apps order (they are draggable —
                                    // this order is the homepage order),
                                    // not alphabetically.
                                    let mut apps = st.data.get().apps.clone();
                                    apps.sort_by_key(|x| x.order);
                                    apps
                                } {
                                    @let desc = match a.id.as_str() {
                                        "copypasta" => "The clipboard: notes and files, with its own keys (c copies, n new). No home section, so “Homepage” is off by default; the Navbar boxes put it in the nav for visitors and for logged-in users. All three off: /copypasta answers 404 for everyone.",
                                        "remoteshell" => "Run commands on remote hosts over SSH / WinRM. No home section, so “Homepage” is off by default. “Navbar (without logon)” is off by default too — visitors do not see RemoteShell until they log in. All three off: /remoteshell answers 404 for everyone.",
                                        "board" => "“Homepage” shows the Message Board panel on home; the Navbar boxes put /board in the nav for visitors and for logged-in users. All three off: the panel is gone from home and /board answers 404 for everyone.",
                                        "widgets" => "“Homepage” shows the Widgets panel on home; the Navbar boxes put /widgets in the nav — and also control widget-launching nav items (a widget item shows only when the Widgets nav link would show for that viewer). All three off: the panel is gone from home and /widgets answers 404 for everyone.",
                                        "kanban" => "No home section, so “Homepage” is off by default; the Navbar boxes put /kanban in the nav for visitors and for logged-in users. All three off: /kanban answers 404 for everyone.",
                                        "links" => "“Homepage” shows the Links panel on home; the Navbar boxes put /links in the nav for visitors and for logged-in users. All three off: the panel is gone from home and /links answers 404 for everyone.",
                                        "buttonboard" => "Button Board: a grid of the Bookmarks tree (and Administrative when logged in). “Homepage” shows the compact Button Board section on the home page; the Navbar boxes put /buttonboard in the nav (hidden from visitors by default since v0.0.23). All three off: /buttonboard answers 404 for everyone.",
                                        // v0.0.30: the cleaner has its own description now
                                        // (it used to fall through to the generic line).
                                        // All three boxes are off by default — check one
                                        // to show it. The boxes are DISABLED while the
                                        // master flag is off (see below): the page
                                        // cannot exist then, so a checked box would be
                                        // a lie — turn on “Active Directory / DNS tools”
                                        // in Site settings first.
                                        "dns-dhcp-cleaner" => "DNS/DHCP Cleaner: the 11-step DNS/DHCP cleanup (steps 1, 2 and 4–10 read-only; step 3 is the only writer). “Homepage” shows a link card on home; the Navbar boxes put /dns-dhcp-cleaner in the nav (logged-in only is the safe default — never check “without logon” for a page that can write DHCP reservations). All three off: /dns-dhcp-cleaner answers 404 for everyone. The cleaner ALSO needs the master switch (Site settings) and its two enable switches (/admin/ad + its own Settings) — those gate the page itself, these three boxes only gate where it appears.",
                                        _ => "An app page. “Homepage” shows its section on home; the Navbar boxes put it in the nav. All three off: its route answers 404 for everyone.",
                                    };
                                    @let kind = match a.id.as_str() {
                                        "board" | "widgets" | "links" | "buttonboard" | "dns-dhcp-cleaner" => "App page + Home section",
                                        _ => "App page",
                                    };
                                    // v0.0.30: while the master flag is off the
                                    // cleaner page cannot exist at all (its page
                                    // gate redirects home), so its three boxes
                                    // are disabled + greyed with a note — a
                                    // checked box that does nothing is exactly
                                    // the bug Lock reported. Disabled inputs
                                    // submit nothing, so update_apps preserves
                                    // the stored row while the master is off
                                    // (it must not zero the row on a save).
                                    // v0.0.36 §1: a disabled checkbox fires NO
                                    // click of its own in any browser, so a
                                    // click on one used to die silently — no
                                    // toast, nothing. The label carries
                                    // `.master-gated` while disabled, and
                                    // app.css gives its disabled input
                                    // `pointer-events: none`, so the click
                                    // passes through to the label and bubbles
                                    // up to manage.ts §5, which toasts why the
                                    // box cannot be turned on yet.
                                    @let master_off = a.id == "dns-dhcp-cleaner" && !st.ad.get().ad_tools_enabled;
                                    tr data-app-row=(a.id) {
                                        td { span.app-drag title="Drag to re-order — this order is the homepage order" { (crate::layout::icon("grip-vertical")) } }
                                        td { strong { (a.name) } }
                                        td { (kind) }
                                        td { code { (crate::layout::app_route(&a)) } }
                                        td {
                                            label.inline.master-gated[master_off] {
                                                input type="checkbox" name=(format!("home_{}", a.id)) checked[a.visibility.homepage] disabled[master_off];
                                                span.sr-only { "Show " (a.name) " on the homepage" }
                                            }
                                        }
                                        td {
                                            label.inline.master-gated[master_off] {
                                                input type="checkbox" name=(format!("nav_anon_{}", a.id)) checked[a.visibility.navbar_anon] disabled[master_off];
                                                span.sr-only { "Show " (a.name) " in the navbar without logon" }
                                            }
                                        }
                                        td {
                                            label.inline.master-gated[master_off] {
                                                input type="checkbox" name=(format!("nav_loggedin_{}", a.id)) checked[a.visibility.navbar_logged_in] disabled[master_off];
                                                span.sr-only { "Show " (a.name) " in the navbar with logon" }
                                            }
                                        }
                                        td {
                                            (desc)
                                            @if master_off {
                                                p.muted { strong { "Master switch is off: " } "these three boxes are disabled — turn on “Active Directory / DNS tools” in Site settings (above) first. The cleaner page does not exist while it is off, so no box here could show it." }
                                            }
                                        }
                                    }
                                }
                            }
                            p class="manage-form-error" id="manage-apps-form-error" role="alert" hidden {}
                            div.actions {
                                span.actions-right {
                                    button.btn.primary type="submit" { "Save pages & sections" }
                                }
                            }
                        }
                    } @else {
                        p.muted { "Pages & sections are managed by an admin." }
                    }
                }
                section.manage-section id="manage-tree" {
                    div.panel-head {
                        h2 { "Bookmark trees" }
                    }
                    // v0.0.14: the tree switcher — one editor, two
                    // trees. The tabs are plain links (a full page
                    // load per switch); every button and form
                    // inside the editor carries ?tree=admin while
                    // the Administrative tree is selected, so
                    // edits never land in the wrong tree.
                    // v0.0.27 §11/§12: one tab per registry tree
                    // (Bookmarks, Administrative, every clone) plus
                    // "My Bookmarks" — the viewer's own bookmarks
                    // as a tree. The tab label is the registry
                    // name, so a rename shows up here at once.
                    div.tree-switch role="tablist" aria-label="Choose the tree to edit" {
                        @for e in &registry {
                            @let esel = if e.id == model::TREE_ADMIN_ID { TreeSel::Administrative } else if e.id == model::TREE_BOOKMARKS_ID { TreeSel::Bookmarks } else { TreeSel::Clone(e.id.clone()) };
                            a.tree-switch-tab.admin[e.id == model::TREE_ADMIN_ID].active[!show_my && sel == esel] href=(format!("/admin/tree{}#manage-tree", esel.q())) role="tab" aria-selected=(!show_my && sel == esel) { (e.name) " tree" }
                        }
                        a.tree-switch-tab.active[show_my] href="/admin/tree?tree=my#manage-tree" role="tab" aria-selected=(show_my) { "My Bookmarks tree" }
                    }
                    @if show_my {
                        p.muted {
                            "Editing your own " strong { "My Bookmarks" } " — the per-user list (never shared: every user sees only their own). "
                            "Plain URL links only. The same list shows in the sidebar (left mode) and the “Mine” dropdown (top mode)."
                        }
                        (crate::bookmarks::manage_tree_section(&st, &v))
                        (cleanup_filter_form("my", "/admin/tree?tree=my#manage-tree", &cq, &ctag, filtering))
                        @if filtering {
                            (cleanup_results(&st, &v, "my", &cq, &ctag))
                        }
                    } @else {
                        p.muted {
                            @if sel == TreeSel::Administrative {
                                "Editing the " strong { (sel_name.clone()) } " tree — the red, logged-in-only list in the navbar (the old ButtonBoard data; admindash3 imports land here). Secrets on its items show in search results to editors/admins."
                            } @else {
                                "Editing the " strong { (sel_name.clone()) } " tree — the public list in the navbar, visible to everyone."
                            }
                        }
                        @if v.is_admin() {
                            // v0.0.27 §11: rename / clone / delete
                            // this tree (admin-only — editors can
                            // edit ITEMS, not the trees themselves).
                            // Rename is a plain POST back here; the
                            // nav reads the registry name, so the
                            // new name shows on the next page load.
                            // Clone deep-copies every node (fresh
                            // ids) and opens the new tree's tab.
                            // Delete exists for clones only — the
                            // button is not rendered for built-ins,
                            // and the server refuses them too.
                            div.tree-admin {
                                form.tree-rename method="post" action=(format!("/admin/trees/{}/rename", sel.reg_id())) {
                                    label { "Tree name " input name="name" required maxlength="80" value=(sel_name); }
                                    button.btn.small.primary type="submit" { "Rename tree" }
                                }
                                form.tree-clone method="post" action=(format!("/admin/trees/{}/clone", sel.reg_id())) {
                                    label { "Clone as " input name="name" maxlength="80" placeholder=(model::unique_tree_name(&registry, &sel_name)); }
                                    button.btn.small type="submit" { "Clone tree" }
                                }
                                // v0.0.27 §11: the delete-tree control
                                // is a plain button, not a form — it
                                // asks the shared confirm modal first
                                // (the same hx-on--confirm pattern as
                                // the per-item deletes) and the handler
                                // answers HX-Redirect, so the page
                                // reloads on the Bookmarks tab after.
                                @if !sel.is_builtin() {
                                    button.btn.small.danger type="button"
                                        hx-post=(format!("/admin/trees/{}/delete", sel.reg_id()))
                                        hx-on--confirm=[Some(ask_then_issue("Delete tree?", &format!("Delete the “{sel_name}” tree and all of its items? This cannot be undone (the whole-file history on /admin/history still has the data).")))]
                                        title="Delete this cloned tree and all of its items" { "Delete tree" }
                                }
                            }
                        }
                        // v0.0.27 §16: cleanup — filter this tree's
                        // items by name / comments / URL / hashtag,
                        // then delete the matches. A plain GET (full
                        // reload) on purpose: manage.ts's live
                        // section filter is a different search, and
                        // the two must never fight over the input.
                        // Picking #example selects the seed items.
                        (cleanup_filter_form(q.tree.as_deref().unwrap_or(""), &format!("/admin/tree{}#manage-tree", sel.q()), &cq, &ctag, filtering))
                        @if filtering {
                            (cleanup_results(&st, &v, q.tree.as_deref().unwrap_or(""), &cq, &ctag))
                        } @else {
                            (tree_markup(&tree, &sel))
                        }
                    }
                }
                section.manage-section id="manage-users" {
                    // ---- Users (v3.2 §8 table, v3.3 §5 full CRUD) --------
                    // Admin-only: the local password accounts
                    // (data/admindash4.json -> users, with their role) plus the domain
                    // users (data/admindash4.json -> domain_users). Local accounts get
                    // add / edit / clone / delete here; domain users have
                    // no password and no role in this file, so they are
                    // listed without actions. The whole section is
                    // #users, so every mutation swaps it in place (no
                    // full page reload) — see users_section() below.
                    @if v.is_admin() {
                        (users_section(&local_users, &domain_users, &ad))
                    } @else {
                        // v3.4 §5a: editors CAN open this page (can_edit) but
                        // the Users section is admin-only — before this note
                        // an editor saw no Users section and no Add button
                        // anywhere, and reported the button as missing. Say
                        // so plainly instead of leaving a silent gap.
                        div.panel-head { h2 { "Users" } }
                        p.muted { "User accounts are managed by an admin — ask an admin to add or change accounts." }
                }
                }
                section.manage-section id="manage-backup" {
                    // ---- Backup (v3.2 §9, v3.3 §6, admin-only) ---------
                    // Download = a zip of every file directly under data/
                    // (backup::download_zip); Restore = upload a .zip, it is
                    // validated, the current state is snapshotted first,
                    // then the data files are replaced. "Backup now" writes
                    // a system backup folder immediately
                    // (backup::snapshot_system). The restore form is
                    // a plain multipart POST; the shared confirm modal is
                    // asked by the delegated submit handler in app.ts
                    // (form[data-ask-backup]) — no inline handler.
                    @if v.is_admin() {
                        div.panel-head { h2 { "Backup" } }
                        p.muted {
                            "System backups live in data/backups/ as folders named yyyymmdd-hhmmss-millisecond (e.g. 20261121-210909-042), one per change, newest 100 kept — each folder holds every file in data/ plus a manifest.json (app version, timestamp, file list + sizes) and a minidiff. "
                            "Download still gives you a zip of the whole dataset (today the *.json files; when SQLite arrives the .db file is included automatically, because the backup snapshots the directory, not a hardcoded list). "
                            "Restoring replaces all data files — the current state is snapshotted first, so a restore can be undone from /admin/history. Old .zip backups from v3.2 are still listed and restorable there."
                        }
                        div.actions {
                            // div (not span) for the group: it holds a
                            // <form> (Backup now), and a form is flow
                            // content that cannot live inside a <span>.
                            div.actions-right {
                                a.btn.primary href="/admin/backup/download" { "⬇ Download backup (.zip)" }
                                // v3.4 §6: the full listing lives on its own
                                // page now — folders + legacy zips, sizes,
                                // per-backup download / restore / delete.
                                a.btn href="/admin/backups" { "View all backups" }
                                // v0.0.6 §3: fetch submit (manage.ts)
                                // instead of a plain POST — on success
                                // it navigates to the redirect target
                                // (?backed_up=<folder> banner), on
                                // failure it shows the error inline and
                                // stays on the page. No confirm needed —
                                // making a backup changes nothing.
                                form method="post" action="/admin/backups/now" data-manage-fetch="1" data-manage-label="Backup now" data-manage-navigate="1" {
                                    button.btn type="submit" title="Write a system backup folder right now" { "⧉ Backup now" }
                                    p class="manage-form-error" id="manage-backup-now-error" role="alert" hidden {}
                                }
                            }
                        }
                        // v0.0.6 §3: the restore form stays a plain
                        // multipart POST (the shared confirm modal is
                        // asked by the delegated submit handler in
                        // app.ts, which calls form.submit() — that
                        // bypasses submit listeners, so manage.ts
                        // cannot fetch-intercept it). Its errors are
                        // NOT swallowed, though: backup_restore
                        // redirects back here with ?restore_error=…
                        // (banner) for every failure, including an
                        // upload failure that used to be a bare 400
                        // error page — see the handler below.
                        form.stack method="post" action="/admin/backup/restore" enctype="multipart/form-data" data-ask-backup="1" {
                            label { "Restore from backup (.zip)"
                                input type="file" name="backup" accept=".zip" required;
                            }
                            div.actions {
                                span.actions-right {
                                    button.btn.danger type="submit" { "Restore from backup…" }
                                }
                            }
                            p.muted { "The zip must contain manifest.json and only .json files — anything else is refused and nothing is changed." }
                        }
                    }
                }
                section.manage-section id="manage-reset" {
                    // ---- Reset to defaults (v0.0.29 item 6, admin-only) ---------
                    // Its OWN section, right after Backup: that is
                    // where a user looks for "put it back how it
                    // was". Two plain POST forms (like the backup
                    // restore above): each asks the shared confirm
                    // modal first — the delegated submit handler in
                    // app.ts (form[data-ask-reset-*]) — and each
                    // redirects back here with ?reset=… (banner),
                    // which reloads the whole page from the new
                    // data, so the trees below can never show the
                    // pre-reset state. The buttons are .danger:
                    // both resets destroy data (undoable only from
                    // the backup taken first — see the handlers).
                    @if v.is_admin() {
                        div.panel-head { h2 { "Reset to defaults" } }
                        p.muted {
                            "Two destructive resets. Each one asks you to confirm first, takes a full system backup of the current state BEFORE changing anything (so it can be undone from /admin/history), and then reloads this page from the new data."
                        }
                        p.muted {
                            "Right now: Bookmarks tree " (reset_counts.0) " node(s) · Administrative tree " (reset_counts.1) " node(s) · My Bookmarks " (reset_counts.2) " bookmark(s)."
                        }
                        div.actions {
                            div.actions-right {
                                form method="post" action="/admin/reset/seed" data-ask-reset-seed="1" {
                                    button.btn.danger type="submit" title="Replace the trees, posts, widgets and tags with the shipped #example seed" { "Reset to #example seeded defaults…" }
                                }
                                form method="post" action="/admin/reset/empty-trees" data-ask-reset-empty="1" {
                                    button.btn.danger type="submit" title="Empty the Bookmarks tree, the Administrative tree and My Bookmarks" { "Empty trees…" }
                                }
                            }
                        }
                        p.muted {
                            "“Reset to #example seeded defaults” restores the Bookmarks tree, the Administrative tree, My Bookmarks, the message-board posts, the widgets and the tags from the shipped seed — the same content a fresh install has. User-made clone trees go with the Bookmarks tree registry. Users, site settings, apps, the AD/DNS settings and cleaner config, widget history and everything else stay as they are."
                        }
                        p.muted {
                            "“Empty trees” empties the Bookmarks tree, the Administrative tree and My Bookmarks (every user's bookmarks) and nothing else — users, settings, apps, cleaner config, widget history and all other data are untouched."
                        }
                    }
                }
                section.manage-section id="manage-disk" {
                    // ---- Disk usage (v3.16 §1, admin-only) -----------
                    // A small "how full is the disk" panel: the
                    // partition the data directory lives on, plus every
                    // immediate child of ./data, largest first. The
                    // numbers are loaded by htmx on page load
                    // (GET /admin/disk), so the Manage page itself
                    // renders instantly and the directory walk fills in
                    // afterwards — the walk is over the live data dir,
                    // so it stays correct as backups/history/uploads
                    // grow.
                    @if v.is_admin() {
                        div.panel-head { h2 { "Disk usage" } }
                        p.muted {
                            "How full the disk is, and which ./data entries are eating it — backups/, history/ and uploads/ are the ones that grow. "
                            "The partition line is the filesystem the data directory lives on (the Docker volume in production); the list is every file and folder directly under ./data, largest first."
                        }
                        div hx-get="/admin/disk" hx-trigger="load" hx-swap="innerHTML" {
                            p.muted { "Loading disk usage…" }
                        }
                    }
                }
                section.manage-section id="manage-help" {
                    // ---- Keyboard shortcuts (v0.0.2, editable v0.0.4) --
                    // The old shortcuts-modal cheat sheet, as a
                    // section on this page instead of a dialog: `?`
                    // jumps here for editors/admins (app.ts), and
                    // everyone else gets the same table on the public
                    // /help page (pages.rs) — both render it from
                    // layout::shortcuts_table, so they cannot drift.
                    // v0.0.4: the table is EDITABLE (admin-only).
                    // The registry lives in SiteConfig.shortcuts in
                    // the single JSON file; each row is its own
                    // small form (key / action / label / on-off) so
                    // one row can be saved without touching the
                    // others, plus an Add form and a Reset button.
                    // Validation lives in model.rs
                    // (validate_shortcut / normalize_shortcut_key):
                    // a duplicate key or a reserved key (Esc, Tab,
                    // arrows, …) is refused with a 400, never saved.
                    // The CopyPasta page keys (c / n / d) ARE
                    // allowed as globals (v0.0.8): on the CopyPasta
                    // page the page-local key wins, everywhere else
                    // the global shortcut fires.
                    // "Reset to defaults" restores exactly the
                    // v0.0.3 set (/, ?, T, \).
                    div.panel-head { h2 { "Keyboard shortcuts" } }
                    p.muted {
                        "Press " code { "?" } " anywhere to come back here. "
                        "Visitors who cannot edit get the same table on the public " a href="/help" { "/help" } " page instead."
                    }
                    (layout::shortcuts_table(&model::effective_shortcuts(&site.shortcuts)))
                    @if v.is_admin() {
                        p.muted {
                            "Admins can rebind the keys below (one row at a time). "
                            "A key is one key, optionally with Ctrl / Alt / Shift / Meta (e.g. “Ctrl+K”, “G”). "
                            "Shift is already part of a single character (“?” and “T” only exist with Shift held), so write the character itself. "
                            "Esc, Tab, Enter, the arrows and the other navigation keys cannot be rebound — a duplicate key is refused. "
                            "CopyPasta's page keys “c”, “n” and “d” CAN be global shortcuts: on the CopyPasta page the page key still wins "
                            "(“d” opens the delete-all confirm there), and everywhere else the global shortcut fires. "
                            "A shortcut never fires while you are typing in a field, and a page's own keys "
                            "(CopyPasta c/n/d/?, the board composer, the widget workbench) always run first."
                        }
                        table.history {
                            tr { th { "Key" } th { "Action" } th { "Label" } th { "On" } th { "" } th { "" } }
                            @for s in model::effective_shortcuts(&site.shortcuts) {
                                // One form per row, but a <form> may
                                // not wrap a <tr> (browsers hoist it
                                // out of the table and the inputs stop
                                // belonging to it). The form element
                                // itself lives in the Save cell, and
                                // every input in the other cells names
                                // it with the `form` attribute — valid
                                // HTML, and the row still saves alone.
                                @let form_id = format!("sc-{}", s.id);
                                tr {
                                    td { input name="key" form=(form_id) value=(s.key) size="10" required; }
                                    td {
                                        select name="action" form=(form_id) {
                                            @for (a, alabel) in model::SHORTCUT_ACTIONS {
                                                option value=(a) selected[*a == s.action] { (alabel) }
                                            }
                                        }
                                    }
                                    td { input name="label" form=(form_id) value=(s.label) size="40"; }
                                    td { input type="checkbox" name="enabled" form=(form_id) checked[s.enabled]; }
                                    td {
                                        // v0.0.6 §3: fetch submit
                                        // (manage.ts) + dirty-tracked
                                        // for the floating Save / Revert
                                        // bar (§4). The error span below
                                        // is the row's inline error slot.
                                        form id=(form_id) method="post" action=(format!("/admin/shortcuts/{}", s.id)) data-manage-fetch="1" data-manage-label="Shortcut" data-manage-dirty="1" {
                                            button.btn.small.primary type="submit" { "Save" }
                                            span class="manage-form-error" role="alert" hidden {}
                                        }
                                    }
                                    td {
                                        form method="post" action=(format!("/admin/shortcuts/{}/delete", s.id)) data-manage-fetch="1" data-manage-label="Shortcut" data-manage-ok="Shortcut deleted ✓" {
                                            button.btn.small.danger type="submit" title=(format!("Delete the “{}” shortcut", s.key)) { "Delete" }
                                        }
                                    }
                                }
                            }
                        }
                        // v0.0.6 §3: the Add form submits via fetch
                        // (manage.ts) — a duplicate / reserved /
                        // invalid key shows INLINE under the Key field
                        // (#shortcut-add-error) and the form stays on
                        // the page, instead of a 400 error page.
                        // Success toasts and reloads (the new row is
                        // server-rendered).
                        form.stack id="shortcut-add-form" method="post" action="/admin/shortcuts" data-manage-fetch="1" data-manage-label="New shortcut" data-manage-dirty="1" {
                            h3 { "Add a shortcut" }
                            div.row {
                                label { "Key" input name="key" size="10" placeholder="e.g. G" required; }
                                label { "Action"
                                    select name="action" {
                                        @for (a, alabel) in model::SHORTCUT_ACTIONS {
                                            option value=(a) { (alabel) }
                                        }
                                    }
                                }
                                label { "Label (blank = the action's label)" input name="label" size="40"; }
                                label.inline { input type="checkbox" name="enabled" checked; " On" }
                            }
                            p class="manage-form-error" id="shortcut-add-error" role="alert" hidden {}
                            div.actions { span.actions-right { button.btn.primary type="submit" { "Add shortcut" } } }
                        }
                        form method="post" action="/admin/shortcuts/reset" data-manage-fetch="1" data-manage-label="Shortcuts" data-manage-ok="Shortcuts reset to defaults ✓" {
                            div.actions { span.actions-right {
                                button.btn type="submit" title="Restore the built-in shortcuts: / focus search, ? help, T theme, \\ login" { "Reset to defaults" }
                            } }
                        }
                    } @else {
                        p.muted { "Only admins can change shortcuts — editors see the table above." }
                    }
                    p.muted {
                        "On CopyPasta, “?” opens CopyPasta help instead of this table — CopyPasta has its own keys ("
                        code { "c" } " copies the selected item, and so on)."
                    }
                }
                // v0.0.6 §4: floating Save / Revert bar — hidden
                // until any dirty-tracked Manage form changes
                // (manage.ts watches input/change). Save submits
                // every dirty section in section order via fetch,
                // one toast per section, a failure never skipping
                // the sections after it; Revert asks the shared
                // confirm modal first, then resets every dirty form
                // to its server values. The per-section Save buttons
                // stay and keep working. Classes/ids are the styling
                // contract (see the coordinator's CSS): the bar is
                // `hidden` until manage.ts unhides it.
                div #manage-floating-bar class="manage-floating-bar" hidden {
                    button #manage-floating-save type="button" class="btn primary" title="Save every changed Manage section" { (layout::icon("save")) " Save" }
                    button #manage-floating-revert type="button" class="btn" title="Discard every unsaved Manage change and go back to the saved values" { (layout::icon("undo-2")) " Revert" }
                }
                // NOTE: the <dialog id="modal"> this editor targets lives
                // in the page shell (layout.rs) now, so the ✎ pencils in
                // the navbar can use it too — it is not duplicated here.
                // v0.0.6 §2: the Manage search box lives in the
                // subnavbar above now; it is wired by manage.js
                // (filters .manage-section live); it loads only on
                // this page, as do the fetch-submit (§3) and floating
                // Save / Revert (§4) handlers in the same file.
                script src=(format!("/static/manage.js?v={}", env!("EU_VERSION"))) defer {}
            }
        },
    )
    .into_response()
}

// ---------------------------------------------------------------------------
// forms
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct NodeForm {
    parent: Option<String>,
    kind: Option<String>,
    title: String,
    url: Option<String>,
    new_window: Option<String>,
    in_navbar: Option<String>,
    in_cards: Option<String>,
    tags: Option<String>,
    keywords: Option<String>,
    comments: Option<String>,
    secret: Option<String>,
    widget_id: Option<String>,
    /// Optional Lucide icon name for the sidebar (v3.1 §6).
    icon: Option<String>,
    /// Optional custom uploaded icon URL (v3.4 §1, `/uploads/icons/…`).
    custom_icon: Option<String>,
    html: Option<String>,
    css: Option<String>,
    js: Option<String>,
    /// v0.0.27 §10: the MANUAL "New!" checkbox (present = ticked)
    /// and the duration choice (hours, as text — parsed in
    /// `apply`, so a stale form can never 400 the whole save).
    is_new: Option<String>,
    new_duration_hours: Option<String>,
}

impl NodeForm {
    fn apply(&self, n: &mut Node) -> anyhow::Result<()> {
        let title = self.title.trim();
        if title.is_empty() {
            anyhow::bail!("Title is required.");
        }
        n.title = title.to_string();
        n.kind = match self.kind.as_deref() {
            Some("divider") => NodeKind::Divider,
            Some("js") => NodeKind::Js,
            _ => NodeKind::Link,
        };
        let url = self.url.as_deref().unwrap_or("").trim();
        n.url = (!url.is_empty() && n.kind == NodeKind::Link).then(|| url.to_string());
        n.new_window = self.new_window.is_some();
        n.in_navbar = self.in_navbar.is_some();
        n.in_cards = self.in_cards.is_some();
        n.tags = model::parse_words(self.tags.as_deref().unwrap_or(""));
        n.keywords = model::parse_words(self.keywords.as_deref().unwrap_or(""));
        n.comments = self.comments.as_deref().unwrap_or("").trim().to_string();
        n.secret = self.secret.as_deref().unwrap_or("").trim().to_string();
        let w = self.widget_id.as_deref().unwrap_or("").trim();
        n.widget_id = (!w.is_empty()).then(|| w.to_string());
        let ic = self.icon.as_deref().unwrap_or("").trim();
        n.icon = (!ic.is_empty()).then(|| ic.to_string());
        // v3.4 §1: a custom icon is only accepted when it is an image
        // under /uploads/ (the only place uploads.rs writes) — a
        // hand-posted form cannot smuggle in an external URL here.
        // Picking a Lucide icon clears the custom one and vice versa
        // (the picker JS enforces this in the form too); if both are
        // somehow set, rendering prefers the custom icon.
        let ci = self.custom_icon.as_deref().unwrap_or("").trim();
        let ci_ok = !ci.is_empty()
            && ci.starts_with("/uploads/")
            && !ci.contains("..")
            && matches!(
                ci.rsplit('.')
                    .next()
                    .unwrap_or("")
                    .to_ascii_lowercase()
                    .as_str(),
                "png" | "jpg" | "jpeg" | "gif" | "webp" | "ico"
            );
        n.custom_icon = ci_ok.then(|| ci.to_string());
        n.html = self.html.as_deref().unwrap_or("").to_string();
        n.css = self.css.as_deref().unwrap_or("").to_string();
        n.js = self.js.as_deref().unwrap_or("").to_string();
        // v0.0.27 §10 — the "New!" flag is MANUAL, and only here:
        // ticking the box sets (or keeps) the flag, unticking it
        // clears it. Nothing else in this save touches it — in
        // particular, editing/saving a URL NEVER sets it (that was
        // the bug the spec rules out: a flag that appears because
        // you edited the link is not a flag at all). A tick on a
        // node whose flag already expired re-flags it from now
        // (the old timestamp is dead); a tick on a live flag keeps
        // its original set-time and only changes the duration.
        // The duration comes from the select (72 / 168 / 336);
        // anything else reads as 72.
        if self.is_new.is_some() {
            let dur = self
                .new_duration_hours
                .as_deref()
                .unwrap_or("")
                .trim()
                .parse::<u64>()
                .unwrap_or(72);
            if !n.is_new_active() {
                n.set_new_flag(dur);
            } else {
                n.new_duration_hours = if model::Node::NEW_DURATIONS
                    .iter()
                    .any(|(h, _)| *h == dur)
                {
                    dur
                } else {
                    72
                };
            }
        } else {
            n.is_new = false;
            n.new_set_at.clear();
            n.new_duration_hours = 0;
        }
        // v3.8 §5: every save stamps the item's last-changed time.
        n.updated_at = model::now_iso();
        Ok(())
    }
}

fn node_form(action: &str, n: Option<&Node>, parent: Option<&str>, widgets: &[Widget], tree_q: &str, new_expired: bool) -> Markup {
    let blank = Node::new("");
    let x = n.unwrap_or(&blank);
    let editing = n.is_some();
    html! {
        // v3.5 §1 (real root cause, found by the coordinator's smoke
        // test): this form used to say hx-target="#tree" — but #tree
        // only exists on /admin/tree. On the home page htmx 2.x
        // resolves the target BEFORE sending the request, finds
        // nothing, fires `htmx:targetError` and ABORTS the request —
        // so saving a node from a home-page pencil silently did
        // NOTHING (no POST at all). #modal-body exists on every page,
        // and hx-swap="none" means no swap is attempted: the
        // afterRequest handler in app.ts closes the modal, toasts,
        // and refreshes the sidebar nav (and #tree, when present)
        // by re-fetching the page instead.
        form.stack hx-post=(action) hx-target="#modal-body" hx-swap="none" data-ctrl-enter-submit {
            h2 { @if editing { "Edit item" } @else { "Add item" } }
            // v3.8 §5: show when this item last changed (only for an
            // existing item with a stamp — old items load with "" until
            // they are next edited).
            @if editing && !x.updated_at.is_empty() {
                p.muted { "Last changed: " (model::short_time(&x.updated_at)) }
            }
            @if let Some(p) = parent { input type="hidden" name="parent" value=(p); }
            label { "Type — a nav item is one of three things"
                select name="kind" {
                    option value="link" selected[x.kind == NodeKind::Link] { "Link / menu (bookmark URL)" }
                    option value="divider" selected[x.kind == NodeKind::Divider] { "Divider (separator line)" }
                    option value="js" selected[x.kind == NodeKind::Js] { "JavaScript item (HTML/CSS/JS in a modal)" }
                }
            }
            label { "Title" input name="title" required autofocus value=(x.title); }
            label { "URL (optional - a menu may have both a URL and children)" input name="url" value=(x.url.as_deref().unwrap_or("")) placeholder="https://proxmox.lab.local:8006"; }
            // v0.0.30 §1 — field order (Lock's ask): Comments and
            // Secret sit up here, directly under the URL, and the
            // Launch-widget field sits BELOW the icon picker
            // (with the "Available widgets" list, which belongs to
            // it). Full order now: Type, Title, URL, Comments,
            // Secret, Icon picker, Launch widget, … — the two
            // fields Lock edits most are no longer buried at the
            // bottom of the form, below the JavaScript fields.
            label { "Comments" textarea name="comments" rows="2" { (x.comments) } }
            label { "Secret (only visible to editors)" input name="secret" value=(x.secret); }
            // Icon picker (v3.4 §1, shared with user bookmarks since
            // v3.9 §3): see layout::icon_picker. v3.14 §6 — a new
            // TOP-LEVEL item defaults to the question-mark icon (so
            // it is never icon-less in the sidebar); a nested child
            // gets no default, and an edit keeps the item's own icon.
            // `parent` is None for a new top-level item and for an
            // edit, so the default needs `n.is_none()` too.
            (layout::icon_picker(x.icon.as_deref().or(if n.is_none() && parent.is_none() { Some("circle-question-mark") } else { None }), x.custom_icon.as_deref()))
            // v0.0.30 §1: the Launch-widget field lives here, below
            // the icon picker (it used to sit above it, directly
            // under the URL, with Comments/Secret far below).
            label { "Launch widget (optional — clicking this item runs this widget's JavaScript in a sandboxed popup instead of opening the URL)"
                input name="widget_id" list="widget-ids" value=(x.widget_id.as_deref().unwrap_or("")) placeholder="e.g. clock001";
            }
            @if !widgets.is_empty() {
                p.muted { "Available widgets: " @for w in widgets { code { (w.id) } " (" (w.title) ") " } }
            }
            div.checks {
                label.inline { input type="checkbox" name="in_navbar" checked[x.in_navbar]; " in navbar (top level only)" }
                label.inline { input type="checkbox" name="in_cards" checked[x.in_cards]; " in link cards (top level only)" }
                label.inline { input type="checkbox" name="new_window" checked[x.new_window]; " open in new tab" }
            }
            // v0.0.27 §10 — the MANUAL "New!" flag. Ticking this
            // box (and only this box) marks the item "new" for the
            // chosen duration; editing the URL or anything else
            // never sets it. While live, a tiny "new" badge shows
            // on the item in the navbar and on the ButtonBoard,
            // and the Manage list. When the time runs out the badge
            // disappears and this box comes back unticked.
            div.checks.new-flag {
                label.inline { input type="checkbox" name="is_new" checked[x.is_new_active()]; " Mark as new!" }
                label.inline { "for "
                    select name="new_duration_hours" {
                        @for (hours, label) in model::Node::NEW_DURATIONS {
                            option value=(hours) selected[x.new_duration_valid() == hours] { (label) }
                        }
                    }
                }
                @if let Some(until) = x.new_until_label() {
                    span.muted { "New until " (until) }
                } @else if editing && (x.is_new || new_expired) {
                    // `new_expired` is set by edit_form when it just
                    // cleared an expired flag on load (see there) —
                    // without it the clear would erase the evidence
                    // and this branch could never fire.
                    span.muted { "The previous “new” flag has expired — tick the box to flag it again." }
                }
            }
            label { "Hashtags (space or comma separated, min 4 letters each)"
                input name="tags"
                    value=(x.tags.iter().map(|t| if t.starts_with('#') { t.clone() } else { format!("#{t}") }).collect::<Vec<_>>().join(" "))
                    placeholder="#hash1 #hashtag2"
                    title="Each hashtag needs at least 4 letters (without the #)";
                span.muted style="display:block;margin-top:.25rem;font-size:.85em" {
                    "Examples of available tags: #docs #rust #test #rocky #dioxus (manage the site tags list in data/admindash4.json → tags)."
                }
            }
            label { "Search keywords / aliases (e.g. “nas zfs”)" input name="keywords" value=(x.keywords.join(" ")); }
            // Only used when Type = JavaScript item. The code runs in an
            // UNSANDBOXED iframe in its own modal — it can fetch, post and
            // touch the page, so only paste code you have read.
            label { "JavaScript item — HTML (only for Type = JavaScript item)" textarea name="html" rows="4" spellcheck="false" placeholder="<button id=\"go\">Ask the server</button> <pre id=\"out\">…</pre>" { (x.html) } }
            label { "JavaScript item — CSS" textarea name="css" rows="2" spellcheck="false" placeholder="button{padding:.4rem .8rem}" { (x.css) } }
            label { "JavaScript item — JavaScript (fetch / await / spinner …)" textarea name="js" rows="5" spellcheck="false" placeholder="document.getElementById('go').onclick = async () => { … }" { (x.js) } }
            // Footer (v3.6): Clone/Delete on the left (edit only —
            // a new item has nothing to clone or delete), Save/Cancel
            // on the right. The footer is sticky at the bottom of
            // the dialog (see app.css), so it stays visible while
            // scrolling this long form. Clone/Delete are plain buttons
            // handled by one delegated handler in app.ts
            // (data-action="clone-item" / "delete-item").
            div.actions {
                span.actions-left {
                    @if editing {
                        // v0.0.27 §11: the Clone/Delete buttons carry
                        // the tree query too — without it a clone
                        // from the edit modal of the Administrative
                        // (or a cloned) tree would look the node up
                        // in the Bookmarks tree and fail.
                        button.btn type="button" data-action="clone-item" data-url=(format!("/admin/nodes/{}/clone{tree_q}", x.id)) data-method="post" title="Clone this item (clones the saved item; unsaved edits in this form are not included)" { (layout::icon("copy")) " Clone" }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/admin/nodes/{}/delete{tree_q}", x.id)) data-method="post" title="Delete this item" { (layout::icon("trash-2")) " Delete" }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { "Save" }
                    button.btn type="button" data-action="close-modal" { "Cancel" }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct NewQ {
    parent: Option<String>,
    tree: Option<String>,
}

async fn new_form(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<NewQ>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let parent = q.parent.filter(|p| !p.is_empty());
    Ok(node_form(
        &format!("/admin/nodes{}", sel.q()),
        None,
        parent.as_deref(),
        &st.widgets.get().widgets,
        &sel.q(),
        false, // a brand-new item has no expired flag to explain
    ))
}

async fn edit_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    // v0.0.27 §10: an expired "New!" flag is cleared on load, so
    // the checkbox comes back unticked and no stale flag sits in
    // the file after its time ran out. (The render path hides an
    // expired flag anyway — this is the tidy-up.) The fact that a
    // flag JUST expired is remembered in `was_expired` and handed
    // to the form, so it can still explain itself — the clear
    // would otherwise erase the evidence before the render.
    let tree = nodes_of(&st, &sel);
    let was_expired =
        model::find(&tree, &id).is_some_and(|n| n.is_new && !n.is_new_active());
    if was_expired {
        let _ = update_nodes(&st, &sel, |nodes| {
            if let Some(n) = model::find_mut(nodes, &id) {
                n.clear_expired_new();
            }
            Ok(())
        });
    }
    let tree = nodes_of(&st, &sel);
    let n = model::find(&tree, &id).ok_or_else(|| AppError::not_found("item not found"))?;
    Ok(node_form(
        &format!("/admin/nodes/{id}{}", sel.q()),
        Some(n),
        None,
        &st.widgets.get().widgets,
        &sel.q(),
        was_expired,
    ))
}

fn fresh(st: &AppState, sel: &TreeSel) -> Markup {
    tree_markup(&nodes_of(st, sel), sel)
}

/// Response header carrying the id of the node a mutation just
/// created / edited / cloned (v3.13 §2). The client reads it in
/// `htmx:afterRequest` and, after the tree refreshes, expands the
/// tree to that node and flashes its row — so after adding a child
/// under a collapsed parent you can SEE where it landed, instead
/// of hunting through a collapsed tree. The id is a short uuid
/// fragment (see model::new_id), always a valid header value; if
/// it ever were not, the header is simply omitted and the client
/// skips the reveal.
fn node_id_header(id: &str) -> HeaderMap {
    let mut h = HeaderMap::new();
    if let Ok(v) = header::HeaderValue::from_str(id) {
        h.insert("X-EU-Node-Id", v);
    }
    h
}

async fn create(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<TreeQ>,
    Form(f): Form<NodeForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    let sel = TreeSel::from_q(&q.tree);
    need_edit(&v)?;
    let mut node = Node::new("");
    f.apply(&mut node)?;
    let id = node.id.clone();
    let parent = f.parent.clone().filter(|p| !p.trim().is_empty());
    // v3.14 §6 (safety net for the form default above): a new
    // top-level item that somehow arrives with no icon at all still
    // gets the question-mark, so it is never icon-less in the
    // sidebar. A nested child, or an item with a custom icon, is
    // left alone.
    if parent.is_none() && node.icon.is_none() && node.custom_icon.is_none() {
        node.icon = Some("circle-question-mark".to_string());
    }
    update_nodes(&st, &sel, |nodes| {
        model::insert(nodes, parent.as_deref(), node)
    })?;
    Ok((node_id_header(&id), fresh(&st, &sel)))
}

async fn update(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
    Form(f): Form<NodeForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    update_nodes(&st, &sel, |nodes| {
        let n = model::find_mut(nodes, &id).ok_or_else(|| anyhow!("item not found"))?;
        f.apply(n)
    })?;
    Ok((node_id_header(&id), fresh(&st, &sel)))
}

async fn delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    // v0.0.30 §undo-delete: the node's place (parent + slot) comes
    // from `locate` on the pre-delete tree, and the removed node
    // itself comes back out of `model::remove` whole — subtree and
    // all — so one Undo restores the item (and its children) where
    // it was. This is also the ButtonBoard delete path: a board
    // tile IS a tree node, edited and deleted through this route.
    let tree = nodes_of(&st, &sel);
    let path = model::locate(&tree, &id).ok_or_else(|| AppError::not_found("item not found"))?;
    let (parent_id, index) = match path.split_last() {
        Some((last, parent_path)) => {
            // Walk the parent path to the parent node's id (None
            // when the node is top-level). A short path can only
            // happen if the tree changed mid-request; then the
            // parent is unknown and the restore lands top-level.
            let mut pid = None;
            let mut cur: &[Node] = &tree;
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
        None => (None, 0),
    };
    let node = model::find(&tree, &id)
        .expect("locate found it, so find does too")
        .clone();
    let token = crate::trash::stash(
        &st,
        "tree-node",
        &node.title,
        serde_json::to_value(&node)?,
        serde_json::json!({ "tree": sel.reg_id(), "parent_id": parent_id, "index": index }),
    )?;
    update_nodes(&st, &sel, |nodes| {
        model::remove(nodes, &id)
            .map(|_| ())
            .ok_or_else(|| anyhow!("item not found"))
    })?;
    Ok((crate::trash::undo_headers(&token, &node.title), fresh(&st, &sel)))
}

/// GET /admin/nodes/{id}/clone — the clone confirm modal (v3.9 §6).
/// The Link Tree "Clone (with children)" button opens this instead of
/// cloning immediately: it asks "are you sure" and offers a rename
/// field, prefilled with the unique copy name ("X (copy)", or
/// "X (copy 2)" when a copy already exists). The Edit-item modal's
/// own Clone button stays immediate (it clones the saved item).
async fn clone_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let tree = nodes_of(&st, &sel);
    let node =
        model::find(&tree, &id).ok_or_else(|| AppError::not_found("item not found"))?;
    // The siblings are what the unique name is checked against: the
    // copy lands next to the original, so its name must be unique
    // among them. `locate` gives the path; the parent's children are
    // the siblings (top level when the path is one deep).
    let path =
        model::locate(&tree, &id).ok_or_else(|| AppError::not_found("item not found"))?;
    let siblings: &[model::Node] = match path.split_last() {
        Some((_, parent)) => model::vec_at(&tree, parent).unwrap_or(&tree),
        None => &tree,
    };
    let suggested = model::unique_copy_title(siblings, &node.title);
    let kids = node.children.len();
    Ok(html! {
        form.stack hx-post=(format!("/admin/nodes/{id}/clone{}", sel.q())) hx-target="#tree" hx-swap="outerHTML" {
            h2 { "Clone “" (node.title) "”" }
            p.muted {
                "Clone this item"
                @if kids > 0 { " and its " (kids) " child item(s)" }
                " — the copy is inserted right after the original."
            }
            label { "Name for the copy" input name="title" maxlength="200" required autofocus value=(suggested); }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { "Clone" }
                    button.btn type="button" data-action="close-modal" { "Cancel" }
                }
            }
        }
    })
}

#[derive(Deserialize)]
struct CloneForm {
    title: Option<String>,
}

async fn clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
    Form(f): Form<CloneForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let new_id = update_nodes(&st, &sel, |nodes| {
        model::clone_node(nodes, &id, f.title.as_deref())
    })?;
    Ok((node_id_header(&new_id), fresh(&st, &sel)))
}

async fn up(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    update_nodes(&st, &sel, |nodes| model::shift(nodes, &id, -1))?;
    Ok(fresh(&st, &sel))
}

async fn down(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    update_nodes(&st, &sel, |nodes| model::shift(nodes, &id, 1))?;
    Ok(fresh(&st, &sel))
}

/// v0.0.27 §6 — the Move control. One select holds the whole
/// destination: the tree AND the folder inside it, as
/// `"<tree-id>|<folder-node-id>"` (an empty folder part = the
/// tree's top level). Every editable tree is offered — Bookmarks,
/// Administrative, every clone — plus "My Bookmarks" (the item
/// becomes one of the viewer's own bookmarks). Moving into a
/// folder in the SAME tree lists that tree's folders (never the
/// item itself or its descendants — `destinations` bans those);
/// other trees list all their folders. The moved item keeps ALL
/// its metadata (url, comments, secret, tags, New! flag) — the
/// whole node moves, it is never rebuilt.
async fn move_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let tree = nodes_of(&st, &sel);
    let node =
        model::find(&tree, &id).ok_or_else(|| AppError::not_found("item not found"))?;
    let registry = registry_of(&st);
    // (tree id, tree name, folder options) per destination tree.
    let mut dest_trees: Vec<(String, String, Vec<(String, String)>)> = vec![];
    for e in &registry {
        let esel = if e.id == model::TREE_ADMIN_ID {
            TreeSel::Administrative
        } else if e.id == model::TREE_BOOKMARKS_ID {
            TreeSel::Bookmarks
        } else {
            TreeSel::Clone(e.id.clone())
        };
        let enodes = nodes_of(&st, &esel);
        let folders = if esel == sel {
            model::destinations(&enodes, &id)
        } else {
            // Another tree: every folder (Link) node is a valid
            // destination — a node cannot be its own descendant
            // in a different tree.
            let mut flat = vec![];
            model::flatten(&enodes, &mut vec![], &mut flat);
            flat.into_iter()
                .filter(|f| f.node.kind == NodeKind::Link)
                .map(|f| {
                    let mut label = f.crumbs.join(" › ");
                    if !label.is_empty() {
                        label.push_str(" › ");
                    }
                    label.push_str(&f.node.title);
                    (f.node.id.clone(), label)
                })
                .collect()
        };
        dest_trees.push((e.id.clone(), e.name.clone(), folders));
    }
    let has_children = !node.children.is_empty();
    Ok(html! {
        form.stack hx-post=(format!("/admin/nodes/{id}/move{}", sel.q())) hx-target="#tree" hx-swap="outerHTML" {
            h2 { "Move “" (node.title) "”" }
            p.muted { "The item and all of its children move together and become the last child of the destination. Everything on the item travels with it — URL, comments, secret, hashtags, and the “new” flag if it has one." }
            label { "Move to"
                select name="dest" {
                    @for (tid, tname, folders) in &dest_trees {
                        optgroup label=(tname) {
                            option value=(format!("{tid}|")) { "(top level of " (tname) ")" }
                            @for (did, label) in folders { option value=(format!("{tid}|{did}")) { (label) } }
                        }
                    }
                    optgroup label="My Bookmarks" {
                        option value="my|" { "(my bookmarks — plain URL links only" @if has_children { "; a folder's items must be moved one by one" } ")" }
                    }
                }
            }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { "Move" }
                    button.btn type="button" data-action="close-modal" { "Cancel" }
                }
            }
        }
    })
}

#[derive(Deserialize)]
struct MoveForm {
    dest: Option<String>,
}

async fn move_submit(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
    Form(f): Form<MoveForm>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let dest = f.dest.unwrap_or_default();
    let (dst_tree, dst_parent) = match dest.split_once('|') {
        Some((t, p)) => (t.to_string(), p.trim().to_string()),
        None => (dest.clone(), String::new()),
    };
    if dst_tree == "my" {
        // Into My Bookmarks: the node becomes one of the viewer's
        // own bookmarks (per-user — it never leaks to anyone
        // else). A folder with children cannot become one flat
        // bookmark; its items move one by one instead.
        let owner = v
            .name()
            .map(|n| n.to_string())
            .ok_or_else(AppError::forbidden)?;
        let tree = nodes_of(&st, &sel);
        let node = model::find(&tree, &id)
            .cloned()
            .ok_or_else(|| AppError::not_found("item not found"))?;
        if !node.children.is_empty() {
            return Err(AppError::bad(
                "A folder cannot move into My Bookmarks — move its items one by one (My Bookmarks are flat URL links).",
            ));
        }
        let bm = crate::bookmarks::UserBookmark {
            id: model::new_id(),
            username: owner,
            title: node.title.clone(),
            url: node.url.clone().unwrap_or_default(),
            comments: node.comments.clone(),
            tags: node.tags.clone(),
            pinned: false,
            new_window: node.new_window,
            updated_at: model::now_iso(),
            icon: node.icon.clone(),
            custom_icon: node.custom_icon.clone(),
        };
        if bm.url.trim().is_empty() {
            return Err(AppError::bad(
                "Only an item with a URL can move into My Bookmarks (a menu without a URL has nowhere to go).",
            ));
        }
        update_nodes(&st, &sel, |nodes| {
            model::remove(nodes, &id)
                .map(|_| ())
                .ok_or_else(|| anyhow!("item not found"))
        })?;
        st.bookmarks.update(|file| {
            file.bookmarks.push(bm);
            Ok(())
        })?;
        return Ok(fresh(&st, &sel));
    }
    let dst_sel = match dst_tree.as_str() {
        "admin" => TreeSel::Administrative,
        "bookmarks" => TreeSel::Bookmarks,
        other => TreeSel::Clone(other.to_string()),
    };
    let parent = (!dst_parent.is_empty()).then_some(dst_parent.as_str());
    if dst_sel == sel {
        update_nodes(&st, &sel, |nodes| {
            model::move_to(nodes, &id, parent)
        })?;
    } else {
        // Cross-tree move: ONE whole-file write (remove + insert
        // in the same closure), so a refused destination can never
        // lose the node — the store discards the whole clone on
        // error. Validation lives in `move_node_between`.
        let id2 = id.clone();
        st.data.update(|data| {
            // Borrow the two lists one after the other (never at
            // once): remove from the source, then insert into the
            // destination. `move_node_between` does the same work
            // on two lists; here the lists live in one dataset, so
            // the remove + insert are inlined to keep the borrows
            // sequential.
            let src_nodes = nodes_in_data(data, &sel)?;
            let moved = model::remove(src_nodes, &id2)
                .ok_or_else(|| anyhow!("item not found"))?;
            let dst_nodes = nodes_in_data(data, &dst_sel)?;
            if let Some(pid) = parent {
                if model::find(dst_nodes, pid).is_none() {
                    anyhow::bail!("destination folder not found");
                }
            }
            let mut moved = moved;
            moved.updated_at = model::now_iso();
            model::insert(dst_nodes, parent, moved)
                .map_err(|e| anyhow!("{e:#}"))?;
            Ok(())
        })?;
    }
    Ok(fresh(&st, &sel))
}

#[derive(Deserialize)]
struct PlaceForm {
    parent: Option<String>,
    index: usize,
}

/// POST /admin/nodes/{id}/place — drag-and-drop target for the tree
/// editor (form: parent=<id or empty>, index=<position among siblings>).
/// Returns the fresh `#tree` fragment, like the ↑/↓ buttons.
async fn place(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
    Form(f): Form<PlaceForm>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let parent = f.parent.filter(|p| !p.trim().is_empty());
    update_nodes(&st, &sel, |nodes| {
        model::place(nodes, &id, parent.as_deref(), f.index)
    })?;
    Ok(fresh(&st, &sel))
}

#[derive(Deserialize)]
struct DragForm {
    /// Destination tree: "admin" or "bookmarks" (or
    /// "clone:<id>" for a cloned tree); absent/anything else =
    /// the source tree (from the `?tree=` query).
    target: Option<String>,
    /// Destination parent node id; empty/absent = top level.
    parent: Option<String>,
    /// Insertion slot among the destination's children, in the
    /// coordinates of the list as displayed BEFORE the drag (the
    /// same contract as `place`); a large value appends.
    index: Option<usize>,
    /// Alt-drop: clone instead of move (fresh ids, source kept).
    clone: Option<bool>,
}

/// POST /admin/nodes/{id}/drag — the Button Board's drag-and-drop
/// (v0.0.23). One endpoint for every tile drag: reorder within a
/// folder, move into another folder, move to the OTHER tree, or
/// (with `clone`) copy there. The board and the navbar trees are
/// the same data, so a drag here is instantly a navbar change too.
/// Answers JSON `{ok, id}` (the id is the NEW node's id for a
/// clone); the page reloads itself for the fresh order.
///
/// v0.0.27: cross-tree drags (and drags into a cloned tree) run as
/// ONE whole-file write now — remove + insert inside a single
/// `st.data.update` closure, so a refused destination discards
/// the whole clone and can never lose the node (the old two-write
/// version needed a manual roll-back for exactly that case).
/// v0.0.30 TRUE-CLONE: an Alt+drop drag-clone keeps every flag
/// (clone_detached copies the whole node) but its title must not
/// collide with a sibling in the DESTINATION list — name it
/// "X (copy)" / "X (copy 2)" …, like the Clone button's copy.
/// `parent` is the destination folder id (None = top level).
fn clone_title_for_drop(dst_nodes: &[Node], parent: Option<&str>, base: &str) -> String {
    let siblings: &[Node] = match parent {
        Some(pid) => model::locate(dst_nodes, pid)
            .and_then(|p| model::vec_at(dst_nodes, &p))
            .unwrap_or(&[]),
        None => dst_nodes,
    };
    model::unique_copy_title(siblings, base)
}

async fn drag(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
    axum::Json(f): axum::Json<DragForm>,
) -> Result<axum::Json<serde_json::Value>, AppError> {
    need_edit(&v)?;
    let src_sel = TreeSel::from_q(&q.tree);
    let dst_sel = match f.target.as_deref() {
        Some("admin") => TreeSel::Administrative,
        Some("bookmarks") => TreeSel::Bookmarks,
        Some(t) if t.starts_with("clone:") => TreeSel::Clone(t["clone:".len()..].to_string()),
        _ => src_sel.clone(),
    };
    let parent = f
        .parent
        .as_deref()
        .map(str::trim)
        .filter(|p| !p.is_empty())
        .map(str::to_string);
    let index = f.index.unwrap_or(usize::MAX);
    let want_clone = f.clone.unwrap_or(false);

    // Read the moving node first (needed for clones, and to fail
    // fast — before anything is written — when it does not exist).
    let src_tree = nodes_of(&st, &src_sel);
    let node = model::find(&src_tree, &id)
        .cloned()
        .ok_or_else(|| AppError::not_found("item not found"))?;

    if dst_sel == src_sel {
        if want_clone {
            let mut copy = model::clone_detached(&node);
            copy.title = clone_title_for_drop(&src_tree, parent.as_deref(), &copy.title);
            let new_id = copy.id.clone();
            update_nodes(&st, &dst_sel, |nodes| {
                model::insert_at(nodes, parent.as_deref(), index, copy)
            })?;
            return Ok(axum::Json(serde_json::json!({ "ok": true, "id": new_id })));
        }
        update_nodes(&st, &src_sel, |nodes| {
            model::place(nodes, &id, parent.as_deref(), index)
        })?;
        return Ok(axum::Json(serde_json::json!({ "ok": true, "id": id })));
    }
    // Cross-tree: validate the destination BEFORE removing
    // anything, so a bad drop can never lose the node — and then
    // do the whole move in one whole-file write.
    let dst_tree = nodes_of(&st, &dst_sel);
    if let Some(pid) = parent.as_deref() {
        if model::find(&dst_tree, pid).is_none() {
            return Err(AppError::bad("destination folder not found"));
        }
    }
    let new_id = if want_clone {
        let mut copy = model::clone_detached(&node);
        copy.title = clone_title_for_drop(&dst_tree, parent.as_deref(), &copy.title);
        let new_id = copy.id.clone();
        let parent2 = parent.clone();
        st.data.update(|data| {
            let dst = nodes_in_data(data, &dst_sel)?;
            model::insert_at(dst, parent2.as_deref(), index, copy)
        })?;
        new_id
    } else {
        st.data.update(|data| {
            let src = nodes_in_data(data, &src_sel)?;
            let moved = model::remove(src, &id)
                .ok_or_else(|| anyhow!("item not found"))?;
            let dst = nodes_in_data(data, &dst_sel)?;
            model::insert_at(dst, parent.as_deref(), index, moved)
        })?;
        id.clone()
    };
    Ok(axum::Json(serde_json::json!({ "ok": true, "id": new_id })))
}

/// v0.0.27 §11 — whole-tree admin. Tree rename/clone/delete are
/// admin-only (editors edit ITEMS, not the trees themselves); the
/// routes take the registry id ("bookmarks" / "admin" / a clone
/// id). Rename and clone are plain POSTs back to /admin/tree (the
/// nav reads the registry name, so the new name shows on the next
/// page load); delete answers HX-Redirect because its button is
/// an htmx post (see the tree section in `tree_page`).
fn tree_sel_from_id(id: &str) -> TreeSel {
    match id {
        "admin" => TreeSel::Administrative,
        "bookmarks" => TreeSel::Bookmarks,
        other => TreeSel::Clone(other.to_string()),
    }
}

fn need_admin(v: &Viewer) -> Result<(), AppError> {
    if v.is_admin() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

async fn tree_rename_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let name = sel.display_name(&st);
    Ok(html! {
        form.stack method="post" action=(format!("/admin/trees/{id}/rename")) {
            h2 { "Rename the “" (name) "” tree" }
            p.muted { "The new name shows in the navbar, the sidebar and Manage at once — the tree's items do not move." }
            label { "Tree name" input name="name" maxlength="80" required autofocus value=(name); }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { "Rename" }
                    button.btn type="button" data-action="close-modal" { "Cancel" }
                }
            }
        }
    })
}

#[derive(Deserialize)]
struct TreeNameForm {
    name: Option<String>,
}

async fn tree_rename(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<TreeNameForm>,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let name = f.name.unwrap_or_default();
    update_registry(&st, |reg| model::rename_tree_entry(reg, &sel.reg_id(), &name))?;
    Ok(Redirect::to(&format!("/admin/tree{}#manage-tree", sel.q())).into_response())
}

async fn tree_clone_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let registry = registry_of(&st);
    let name = sel.display_name(&st);
    let suggested = model::unique_tree_name(&registry, &name);
    let count = nodes_of(&st, &sel).len();
    Ok(html! {
        form.stack method="post" action=(format!("/admin/trees/{id}/clone")) {
            h2 { "Clone the “" (name) "” tree" }
            p.muted { "A whole new tree with a deep copy of all " (count) " top-level item(s) (children included, fresh ids throughout). It appears as another tree in Manage and in the nav, and can be deleted again afterwards." }
            label { "Name for the new tree" input name="name" maxlength="80" autofocus value=(suggested); }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { "Clone tree" }
                    button.btn type="button" data-action="close-modal" { "Cancel" }
                }
            }
        }
    })
}

async fn tree_clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<TreeNameForm>,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let src_nodes = nodes_of(&st, &sel);
    let src_name = sel.display_name(&st);
    // The clone inherits the source's nav visibility (an
    // Administrative clone is logged-in-only, a Bookmarks clone
    // is public — see `TreeEntry::admin_only` in model.rs).
    let src_admin_only = registry_of(&st)
        .iter()
        .find(|e| e.id == sel.reg_id())
        .map(|e| e.admin_only)
        .unwrap_or(false);
    let new_id = update_registry(&st, |reg| {
        model::clone_tree_entry(reg, &src_nodes, &src_name, src_admin_only, f.name.as_deref())
    })?;
    Ok(Redirect::to(&format!("/admin/tree?tree=clone:{new_id}#manage-tree")).into_response())
}

async fn tree_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    // v0.0.30 §undo-delete: a whole tree (with all its nodes)
    // stashes as one entry, so Undo brings the tree back in its
    // old slot in the registry. Built-ins cannot be deleted
    // (delete_tree_entry refuses), so this only ever fires for
    // cloned trees.
    let (entry, index) = {
        let reg = registry_of(&st);
        let Some(i) = reg.iter().position(|e| e.id == sel.reg_id()) else {
            return Err(AppError::not_found("tree not found"));
        };
        (reg[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "tree",
        &entry.name,
        serde_json::to_value(&entry)?,
        serde_json::json!({ "index": index }),
    )?;
    update_registry(&st, |reg| model::delete_tree_entry(reg, &sel.reg_id()))?;
    let mut h = HeaderMap::new();
    h.insert(
        "HX-Redirect",
        header::HeaderValue::from_str(&crate::trash::undo_redirect("/admin/tree", &token, &entry.name))
            .map_err(|_| AppError::bad("bad redirect"))?,
    );
    Ok((h, "").into_response())
}

// ---------------------------------------------------------------------------
// v0.0.27 §16 — cleanup: filter a tree's items, delete the matches.
// ---------------------------------------------------------------------------

/// v0.0.27 §16 — the cleanup filter form (a plain GET back to
/// /admin/tree): free text + one hashtag. Shared by the Node-tree
/// tab and the My Bookmarks tab (`tree_key` is the `?tree=` value
/// round-tripped as a hidden field).
fn cleanup_filter_form(
    tree_key: &str,
    clear_href: &str,
    cq: &str,
    ctag: &str,
    filtering: bool,
) -> Markup {
    html! {
        form.cleanup-filter method="get" action="/admin/tree" {
            input type="hidden" name="tree" value=(tree_key);
            label { "Filter items " input type="search" name="cq" value=(cq) placeholder="name, comments or URL…"; }
            label { "Hashtag " input name="ctag" value=(ctag) placeholder="#example"; }
            button.btn.small type="submit" { "Filter" }
            @if filtering { a.btn.small href=(clear_href) { "Clear filter" } }
        }
    }
}

/// Does one node match the cleanup filter? Free text matches
/// title / comments / URL (case-insensitive substring); the
/// hashtag matches a tag exactly (leading `#` optional, case
/// insensitive). Both filters must match when both are given.
fn cleanup_node_matches(n: &Node, cq: &str, ctag: &str) -> bool {
    let q = cq.trim().to_lowercase();
    if !q.is_empty() {
        let hay = format!(
            "{} {} {}",
            n.title,
            n.comments,
            n.url.clone().unwrap_or_default()
        )
        .to_lowercase();
        if !hay.contains(&q) {
            return false;
        }
    }
    let tag = ctag.trim().trim_start_matches('#').to_lowercase();
    if !tag.is_empty() && !n.tags.iter().any(|t| t.to_lowercase() == tag) {
        return false;
    }
    true
}

/// The matching nodes of a tree, flattened with breadcrumbs
/// (the tree structure itself is not filtered — a match is
/// shown on its own row, wherever it lives).
fn cleanup_matches_for_tree(
    nodes: &[Node],
    cq: &str,
    ctag: &str,
) -> Vec<(String, Node)> {
    let mut flat = vec![];
    model::flatten(nodes, &mut vec![], &mut flat);
    flat.into_iter()
        .filter(|f| cleanup_node_matches(f.node, cq, ctag))
        .map(|f| {
            let mut crumbs = f.crumbs.join(" › ");
            if !crumbs.is_empty() {
                crumbs.push_str(" › ");
            }
            crumbs.push_str(&f.node.title);
            (crumbs, f.node.clone())
        })
        .collect()
}

/// The cleanup results block (`#cleanup-results`): the matches of
/// the current filter, each with its own delete (shared confirm
/// modal, htmx swap back into this block), plus "Delete all N
/// matching" — the seed-cleanup action (pick #example, delete
/// every seed item in the tree). Every delete goes through the
/// normal store path (`update_nodes` / the bookmarks store), so
/// history + system backups cover it exactly like any other edit.
/// `tree_key` is the `?tree=` value ("" = Bookmarks, "admin",
/// "clone:<id>", "my" = the viewer's own bookmarks).
fn cleanup_results(
    st: &AppState,
    v: &Viewer,
    tree_key: &str,
    cq: &str,
    ctag: &str,
) -> Markup {
    let is_my = tree_key == "my";
    // (breadcrumb, title, url, tags, id) per match.
    let rows: Vec<(String, String, String, Vec<String>, String)> = if is_my {
        let me = v.name().unwrap_or("");
        st.bookmarks
            .get()
            .bookmarks
            .iter()
            .filter(|b| b.username.eq_ignore_ascii_case(me))
            .filter(|b| {
                let n = crate::model::Node {
                    title: b.title.clone(),
                    url: Some(b.url.clone()),
                    comments: b.comments.clone(),
                    tags: b.tags.clone(),
                    ..crate::model::Node::new("")
                };
                cleanup_node_matches(&n, cq, ctag)
            })
            .map(|b| {
                (
                    b.title.clone(),
                    b.title.clone(),
                    b.url.clone(),
                    b.tags.clone(),
                    b.id.clone(),
                )
            })
            .collect()
    } else {
        let sel = TreeSel::from_q(&Some(tree_key.to_string()));
        cleanup_matches_for_tree(&nodes_of(st, &sel), cq, ctag)
            .into_iter()
            .map(|(crumbs, n)| {
                (
                    crumbs,
                    n.title.clone(),
                    n.url.clone().unwrap_or_default(),
                    n.tags.clone(),
                    n.id.clone(),
                )
            })
            .collect()
    };
    let count = rows.len();
    html! {
        div id="cleanup-results" {
            p.muted {
                @if count == 0 {
                    "No items match this filter in this tree."
                } @else {
                    (count) @if count == 1 { " item matches " } @else { " items match " }
                    "this filter in this tree."
                }
            }
            @if count > 0 {
                ul.tree {
                    @for (crumbs, title, url, tags, id) in &rows {
                        li {
                            div.row {
                                span.title { (title) @if crumbs != title { span.muted { " — " (crumbs) } } }
                                span.meta {
                                    @if !url.is_empty() { code { (url) } }
                                    @for t in tags { span.chip { "#" (t) } }
                                }
                                span.actions {
                                    form method="post" hx-post=(format!("/admin/nodes/{id}/cleanup-delete")) hx-target="#cleanup-results" hx-swap="outerHTML" {
                                        input type="hidden" name="tree" value=(tree_key);
                                        input type="hidden" name="cq" value=(cq);
                                        input type="hidden" name="ctag" value=(ctag);
                                        button.mini.danger type="submit" title="Delete this item"
                                            hx-on--confirm=[Some(ask_then_issue("Delete item?", &format!("Delete “{title}”?")))] { "✕ Delete" }
                                    }
                                }
                            }
                        }
                    }
                }
                form method="post" hx-post="/admin/nodes/cleanup" hx-target="#cleanup-results" hx-swap="outerHTML" {
                    input type="hidden" name="tree" value=(tree_key);
                    input type="hidden" name="cq" value=(cq);
                    input type="hidden" name="ctag" value=(ctag);
                    button.btn.danger type="submit"
                        hx-on--confirm=[Some(ask_then_issue("Delete all matching items?", &format!("Delete all {count} matching item(s) in this tree? This cannot be undone (the whole-file history on /admin/history still has the data).")))] {
                        "Delete all " (count) " matching"
                    }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct CleanupForm {
    tree: Option<String>,
    cq: Option<String>,
    ctag: Option<String>,
}

/// POST /admin/nodes/cleanup — delete every item the filter
/// matches in the selected tree (or, for "my", the viewer's own
/// matching bookmarks). Returns the refreshed results block.
async fn cleanup_all(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<CleanupForm>,
) -> Result<Markup, AppError> {
    need_edit(&v)?;
    let tree_key = f.tree.clone().unwrap_or_default();
    let cq = f.cq.clone().unwrap_or_default();
    let ctag = f.ctag.clone().unwrap_or_default();
    if tree_key == "my" {
        let owner = v
            .name()
            .map(|n| n.to_string())
            .ok_or_else(AppError::forbidden)?;
        st.bookmarks.update(|file| {
            file.bookmarks.retain(|b| {
                if !b.username.eq_ignore_ascii_case(&owner) {
                    return true;
                }
                let n = crate::model::Node {
                    title: b.title.clone(),
                    url: Some(b.url.clone()),
                    comments: b.comments.clone(),
                    tags: b.tags.clone(),
                    ..crate::model::Node::new("")
                };
                !cleanup_node_matches(&n, &cq, &ctag)
            });
            Ok(())
        })?;
    } else {
        let sel = TreeSel::from_q(&Some(tree_key.clone()));
        update_nodes(&st, &sel, |nodes| {
            // Collect the ids first (a flat walk), then remove
            // them one by one — removing while flattening would
            // shift the paths under the walk.
            let matches = cleanup_matches_for_tree(nodes, &cq, &ctag);
            for (_, n) in matches {
                let _ = model::remove(nodes, &n.id);
            }
            Ok(())
        })?;
    }
    Ok(cleanup_results(&st, &v, &tree_key, &cq, &ctag))
}

/// POST /admin/nodes/{id}/cleanup-delete — delete one item the
/// filter matched, then return the refreshed results block.
async fn cleanup_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<CleanupForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let tree_key = f.tree.clone().unwrap_or_default();
    let cq = f.cq.clone().unwrap_or_default();
    let ctag = f.ctag.clone().unwrap_or_default();
    // v0.0.30 §undo-delete: the cleanup row's delete is a plain
    // single-node delete, so it stashes like one (same kinds as
    // the tree/bookmark deletes) and answers with the undo token.
    let (token, label) = if tree_key == "my" {
        let owner = v
            .name()
            .map(|n| n.to_string())
            .ok_or_else(AppError::forbidden)?;
        let (bm, index) = {
            let file = st.bookmarks.get();
            let Some(pos) = file
                .bookmarks
                .iter()
                .position(|b| b.id == id && b.username.eq_ignore_ascii_case(&owner))
            else {
                return Err(AppError::not_found("bookmark not found"));
            };
            (file.bookmarks[pos].clone(), pos)
        };
        let label = bm.title.clone();
        let token = crate::trash::stash(
            &st,
            "bookmark",
            &label,
            serde_json::to_value(&bm)?,
            serde_json::json!({ "index": index }),
        )?;
        st.bookmarks.update(|file| {
            let Some(pos) = file
                .bookmarks
                .iter()
                .position(|b| b.id == id && b.username.eq_ignore_ascii_case(&owner))
            else {
                anyhow::bail!("bookmark not found");
            };
            file.bookmarks.remove(pos);
            Ok(())
        })?;
        (token, label)
    } else {
        let sel = TreeSel::from_q(&Some(tree_key.clone()));
        let tree = nodes_of(&st, &sel);
        let path = model::locate(&tree, &id).ok_or_else(|| AppError::not_found("item not found"))?;
        let (parent_id, index) = match path.split_last() {
            Some((last, parent_path)) => {
                let mut pid = None;
                let mut cur: &[Node] = &tree;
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
            None => (None, 0),
        };
        let node = model::find(&tree, &id)
            .expect("locate found it, so find does too")
            .clone();
        let label = node.title.clone();
        let token = crate::trash::stash(
            &st,
            "tree-node",
            &label,
            serde_json::to_value(&node)?,
            serde_json::json!({ "tree": sel.reg_id(), "parent_id": parent_id, "index": index }),
        )?;
        update_nodes(&st, &sel, |nodes| {
            model::remove(nodes, &id)
                .map(|_| ())
                .ok_or_else(|| anyhow!("item not found"))
        })?;
        (token, label)
    };
    Ok((
        crate::trash::undo_headers(&token, &label),
        cleanup_results(&st, &v, &tree_key, &cq, &ctag),
    ))
}
/// POST /admin/site — rename the site (v3.5 §7). Admin-only; a plain
/// form (full page reload back to `/admin/tree?renamed=1`). The name
/// is `site.site_title` in data/admindash4.json, written through `st.site.update`,
/// so it is saved to disk, snapshotted + system-backed-up like any
/// other config change, and rendered server-side from config on the
/// very next page load — no restart. Empty names and absurdly long
/// ones are refused with a 400 (shown by the browser as an error
/// page — the form's `required` + `maxlength` stop them first).
#[derive(Deserialize)]
struct SiteForm {
    site_title: String,
    favicon_url: Option<String>,
    /// v3.7: the search box placeholder and how many previous
    /// searches the empty box shows. Both optional in the form so a
    /// stale form post (or a hand-rolled curl) that omits them keeps
    /// the current values instead of failing to parse.
    search_placeholder: Option<String>,
    search_history_limit: Option<usize>,
    /// v0.0.5 §2: the flyout close delay, in seconds (0–2, step
    /// 0.1 in the form). Optional so a stale form post keeps the
    /// current value; converted + clamped by
    /// `flyout_close_delay_ms_from_secs` in update_site (see
    /// `parse_flyout_close_delay_secs`), and a non-finite value
    /// is a 400. A non-numeric value never reaches here — axum's
    /// Form rejects it first (400).
    flyout_close_delay_secs: Option<f64>,
    /// v3.9 §1: the "Allow a saved theme" checkbox. A checkbox that
    /// is unchecked submits nothing, so `None` here means "off"
    /// (unchecking must save false — unlike the text/number fields
    /// above, where a missing value keeps the current one).
    allow_saved_theme: Option<String>,
    /// v3.16 §3: the three "what the search matches" checkboxes.
    /// Same rule as allow_saved_theme: unchecked submits nothing,
    /// so `None` means off.
    search_match_label: Option<String>,
    search_match_url: Option<String>,
    search_match_tags: Option<String>,
    /// v0.0.2: the navbar position radio ("top" / "left"). Optional
    /// so a stale form post keeps the current value; an unknown
    /// value is refused (see `parse_navbar_position`).
    navbar_position: Option<String>,
    /// v0.0.15: the logged-in navbar position radio ("top" / "left"
    /// / "" = same as visitors). Optional like the others.
    navbar_position_user: Option<String>,
    /// v0.0.2: the default theme for visitors with no saved choice
    /// ("system" / one of the ten themes). Optional for the same
    /// reason; an unknown value is refused (see
    /// `parse_default_theme`).
    default_theme: Option<String>,
    /// v0.0.14: the two search-scope selects ("bookmarks" /
    /// "administrative" / "both"). Optional so a stale form post
    /// keeps the current values; an unknown value is refused.
    search_scope_anon: Option<String>,
    search_scope_user: Option<String>,

    pub search_scope_toggle: Option<String>,
    /// v0.0.27 §7: "Open full Board by default". A checkbox, so
    /// `None` (unchecked submits nothing) means off — same rule as
    /// `allow_saved_theme` above.
    pub buttonboard_open_full_default: Option<String>,
    /// v0.0.29 §1: the AD / DNS master switch. A checkbox in the
    /// Site settings form (same None = off rule), but the value
    /// itself lives in the `ad` section (`AdFile::ad_tools_enabled`),
    /// not in `SiteConfig` — update_site writes it to `st.ad`
    /// alongside the site save below.
    pub ad_tools_enabled: Option<String>,
}

/// v0.0.2: validate the navbar-position radio. Missing (a stale form)
/// keeps the current value, passed in by the caller; anything other
/// than "top" / "left" is a 400, not a silent fallback — a typo in a
/// hand-rolled request should fail loudly instead of changing the
/// shell under the admin.
/// v0.0.14: validate a search-scope select. Missing keeps the
/// current value; anything outside the three scopes is a 400.
fn parse_search_scope(value: Option<&str>, current: &str) -> Result<String, AppError> {
    match value {
        None => Ok(current.to_string()),
        Some(v) if crate::model::SearchScope::parse(v).is_some() => Ok(v.to_string()),
        Some(v) => Err(AppError::bad(format!(
            "unknown search scope '{v}' (bookmarks / administrative / both)"
        ))),
    }
}

/// v0.0.15: validate the logged-in navbar position. Same contract
/// as `parse_navbar_position`, plus "" is a real value (it means
/// "same as the visitors' position").
fn parse_navbar_position_user(value: Option<&str>, current: &str) -> Result<String, AppError> {
    match value {
        None => Ok(current.to_string()),
        Some("") => Ok(String::new()),
        Some("top") => Ok("top".to_string()),
        Some("left") => Ok("left".to_string()),
        Some(other) => Err(AppError::bad(format!(
            "Unknown navbar position {other:?}. Expected \"top\", \"left\" or \"\" (same as visitors)."
        ))),
    }
}

fn parse_navbar_position(value: Option<&str>, current: &str) -> Result<String, AppError> {
    match value {
        None => Ok(current.to_string()),
        Some("top") => Ok("top".to_string()),
        Some("left") => Ok("left".to_string()),
        Some(other) => Err(AppError::bad(format!(
            "Unknown navbar position {other:?}. Expected \"top\" or \"left\"."
        ))),
    }
}

/// v0.0.2: validate the default-theme select. The site form no
/// longer carries a `default_theme` field (v0.0.6 §1 — the ONE
/// theme picker saves the default via POST /admin/theme), so a
/// missing value here keeps the current setting (a stale form post
/// must not reset it); a present value goes through the same
/// combined validator the picker uses (`combined_theme_values`,
/// below), so the two paths cannot drift.
fn parse_default_theme(value: Option<&str>, current: &str) -> Result<String, AppError> {
    match value {
        None => Ok(current.to_string()),
        Some(v) => Ok(combined_theme_values(v)?.0),
    }
}

/// v0.0.5 §2: validate the flyout close-delay number (seconds).
/// Missing (a stale form) keeps the current value, passed in by
/// the caller; a present value is clamped to 0..=2 s (0..=2000 ms)
/// by `flyout_close_delay_ms_from_secs`, and a non-finite value
/// is a 400, not a silent fallback — a typo should fail loudly
/// instead of storing a nonsense delay.
fn parse_flyout_close_delay_secs(value: Option<f64>, current_ms: u32) -> Result<u32, AppError> {
    match value {
        None => Ok(current_ms),
        Some(secs) => crate::model::flyout_close_delay_ms_from_secs(secs).ok_or_else(|| {
            AppError::bad("The flyout close delay must be a number of seconds between 0 and 2.")
        }),
    }
}

fn validate_favicon_url(value: Option<&str>, current: &str) -> Result<String, AppError> {
    let Some(raw) = value else {
        return Ok(current.to_string());
    };
    let value = raw.trim();
    // Empty normalises to the current default PNG (v0.0.34: the
    // PNG at a new URL is the fix for Brave still showing a
    // globe for the ICO). The ICO URL itself is NOT normalised
    // here: it is a valid deliberate pick (the picker still
    // offers it, and the v21->v22 migration only rewrites the
    // stored old-default on boot — an admin who re-picks the
    // ICO afterwards has made a choice, same as the v20->v21
    // home.svg re-pick).
    if value.is_empty() {
        return Ok("/static/favicon.png".to_string());
    }
    // Built-in Lucide SVGs under /static/icons/, the default
    // favicon, a deliberately picked ICO, or a hashed upload
    // under /uploads/favicons/.
    let valid_default = value == "/static/favicon.png";
    let valid_ico = value == "/static/favicon.ico";
    let valid_builtin = value.strip_prefix("/static/icons/").is_some_and(|name| {
        name.ends_with(".svg")
            && name
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
            && !name.contains("..")
    });
    let valid_upload = value
        .strip_prefix("/uploads/favicons/")
        .is_some_and(|name| {
            let (stem, ext) = name.rsplit_once('.').unwrap_or(("", ""));
            stem.len() == 32
                && stem.chars().all(|c| c.is_ascii_hexdigit())
                && matches!(ext, "ico" | "png" | "jpg" | "jpeg" | "gif" | "webp")
        });
    if valid_default || valid_ico || valid_builtin || valid_upload {
        Ok(value.to_string())
    } else {
        Err(AppError::bad(
            "Choose a built-in icon from the grid, or upload a supported favicon image (ICO/PNG/JPG/GIF/WEBP).",
        ))
    }
}

async fn update_site(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<SiteForm>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let title = f.site_title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The site title must not be empty."));
    }
    if title.chars().count() > 80 {
        return Err(AppError::bad(
            "The site title must be 80 characters or fewer.",
        ));
    }
    let placeholder = f.search_placeholder.as_deref().map(str::trim).unwrap_or("");
    if placeholder.is_empty() {
        return Err(AppError::bad("The search placeholder must not be empty."));
    }
    if placeholder.chars().count() > 120 {
        return Err(AppError::bad(
            "The search placeholder must be 120 characters or fewer.",
        ));
    }
    let limit = f.search_history_limit.unwrap_or(10).min(50);
    let allow_saved_theme = f.allow_saved_theme.is_some();
    // v3.16 §3: at least one search field must stay on — a search
    // that matches nothing is useless. The form's guard (app.ts)
    // stops the last box being unchecked in the browser; this is
    // the server safety net for a hand-rolled request: if all three
    // arrive off, Label comes back on.
    let mut match_label = f.search_match_label.is_some();
    let match_url = f.search_match_url.is_some();
    let match_tags = f.search_match_tags.is_some();
    if !match_label && !match_url && !match_tags {
        match_label = true;
    }
    // v0.0.2: the navbar position + default theme. Validated before
    // the save (an unknown value is a 400); a missing value keeps
    // the current one, so a stale form post cannot reset the shell.
    let current = st.site.get();
    let navbar_position =
        parse_navbar_position(f.navbar_position.as_deref(), &current.navbar_position)?;
    // v0.0.15: the logged-in position ("" = same as visitors).
    let navbar_position_user = parse_navbar_position_user(
        f.navbar_position_user.as_deref(),
        &current.navbar_position_user,
    )?;
    let default_theme = parse_default_theme(f.default_theme.as_deref(), &current.default_theme)?;
    // v0.0.14: the search scopes (same validate-before-save rule).
    let search_scope_anon =
        parse_search_scope(f.search_scope_anon.as_deref(), &current.search_scope_anon)?;
    let search_scope_user =
        parse_search_scope(f.search_scope_user.as_deref(), &current.search_scope_user)?;
    // v0.0.5 §2: the flyout close delay (validated before the
    // save, like the navbar position + default theme above).
    let flyout_close_delay_ms =
        parse_flyout_close_delay_secs(f.flyout_close_delay_secs, current.flyout_close_delay_ms)?;
    let favicon_url = validate_favicon_url(f.favicon_url.as_deref(), &current.favicon_url)?;
    let search_scope_toggle = f.search_scope_toggle.is_some();
    let buttonboard_open_full_default = f.buttonboard_open_full_default.is_some();
    // v0.0.29 §1: the AD / DNS master switch (a checkbox, so an
    // unchecked box submits nothing and means off — the same rule
    // as every other checkbox in this form).
    let ad_tools_enabled = f.ad_tools_enabled.is_some();
    st.site.update(|s| {
        s.site_title = title;
        s.favicon_url = favicon_url;
        s.search_placeholder = placeholder.to_string();
        s.search_history_limit = limit;
        s.flyout_close_delay_ms = flyout_close_delay_ms;
        s.allow_saved_theme = allow_saved_theme;
        s.search_match_label = match_label;
        s.search_match_url = match_url;
        s.search_match_tags = match_tags;
        s.navbar_position = navbar_position;
        s.navbar_position_user = navbar_position_user;
        s.default_theme = default_theme;
        s.search_scope_anon = search_scope_anon;
        s.search_scope_user = search_scope_user;
        s.search_scope_toggle = search_scope_toggle;
        s.buttonboard_open_full_default = buttonboard_open_full_default;
        Ok(())
    })?;
    // v0.0.29 §1: the master flag lives in the `ad` section, so it
    // needs its own store write after the site save above (the two
    // sections are separate views onto the single JSON file; each
    // write takes its own history snapshot, like any other save).
    st.ad.update(|a| {
        a.ad_tools_enabled = ad_tools_enabled;
        Ok(())
    })?;
    Ok(Redirect::to("/admin/tree?renamed=1").into_response())
}

/// POST /admin/theme — the combined Theme control's site-default
/// half (v0.0.6 §1). Admin-only. The picker sends ONE value; the
/// browser half is applied by app.ts (setTheme -> POST
/// /prefs/theme, which overwrites the browser's saved choice with
/// the same value, so the admin sees the new default at once
/// instead of their stale saved theme — that was the v0.0.5 bug).
/// This endpoint saves the site-wide half only: the value becomes
/// `SiteConfig.default_theme` for visitors with no saved choice.
/// "system" and each of the ten theme names are accepted, anything
/// else is a 400 with the reason (the fetch caller in manage.ts
/// shows it as a toast + inline error, and the page never
/// navigates away). Answers JSON {"ok": true, "default_theme": …}
/// so a fetch caller can check success without following the
/// redirect dance the other Manage forms use.
#[derive(Deserialize)]
struct ThemeDefaultForm {
    theme: String,
}

/// v0.0.6 §1: one picker value, two meanings — the site default
/// for visitors with no saved choice, and the browser's own theme
/// (the live-apply half, via POST /prefs/theme with the same
/// value). "system" is "follow the OS" on both sides, so the
/// server-side pref is cleared (None); a concrete theme is both
/// the new default and the browser's new saved choice. Anything
/// else is refused. The handler above saves the first half; the
/// second half is documented here so the mapping is tested in one
/// place (see `combined_theme_values_mapping` below) instead of
/// drifting between the Rust and the JS.
fn combined_theme_values(value: &str) -> Result<(String, Option<String>), AppError> {
    match value.trim() {
        "system" => Ok(("system".to_string(), None)),
        t if THEMES.contains(&t) => Ok((t.to_string(), Some(t.to_string()))),
        other => Err(AppError::bad(format!(
            "Unknown theme {other:?}. Expected one of: {}, or \"system\".",
            THEMES.join(", ")
        ))),
    }
}

async fn theme_default_save(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<ThemeDefaultForm>,
) -> Result<Json<serde_json::Value>, AppError> {
    require_admin(&v)?;
    let (default_theme, _) = combined_theme_values(&f.theme)?;
    let saved = default_theme.clone();
    st.site.update(|s| {
        s.default_theme = default_theme;
        Ok(())
    })?;
    Ok(Json(
        serde_json::json!({ "ok": true, "default_theme": saved }),
    ))
}

/// POST /admin/apps — save the "Pages & sections" table (v0.0.5).
/// Admin-only; a plain form back to /admin/tree. One POST saves all
/// three visibility columns for every app: checkboxes that are
/// unchecked submit nothing, so a column is on exactly when its
/// `home_<id>` / `nav_anon_<id>` / `nav_loggedin_<id>` key is
/// present. Saved in the single JSON file (`apps[].visibility`)
/// through the whole-file store, so it is snapshotted + backed up
/// like any other change.
async fn update_apps(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<HashMap<String, String>>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    // v0.0.23: the table's rows are draggable (manage.ts); the row
    // order arrives as one `app_order` field (comma-joined ids).
    // When present it becomes THE order: the apps array is sorted
    // to match and `order` is renumbered, so the homepage panels
    // (panels::enabled reads the apps order) and the topbar (reads
    // `order`) both follow what the admin arranged here. Saved
    // per-user panel orders are cleared — they were drags against
    // the OLD arrangement, and Lock's rule is that this table is
    // what decides the homepage.
    let order: Vec<String> = f
        .get("app_order")
        .map(|s| {
            s.split(',')
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty())
                .collect()
        })
        .unwrap_or_default();
    // v0.0.30: while the master flag is off the cleaner's three
    // checkboxes render DISABLED (see the table above), and a
    // disabled input submits nothing — so without this guard a
    // save of the table would silently zero the stored row (all
    // three keys absent = all off). Preserve the stored row
    // instead: the boxes cannot change anything while the master
    // is off, so the save must not either.
    let master_off = !st.ad.get().ad_tools_enabled;
    st.data.update(|data| {
        for a in &mut data.apps {
            if master_off && a.id == "dns-dhcp-cleaner" {
                continue;
            }
            a.visibility = model::AppVisibility {
                homepage: f.contains_key(&format!("home_{}", a.id)),
                navbar_anon: f.contains_key(&format!("nav_anon_{}", a.id)),
                navbar_logged_in: f.contains_key(&format!("nav_loggedin_{}", a.id)),
            };
        }
        if !order.is_empty() {
            data.apps.sort_by_key(|a| {
                order
                    .iter()
                    .position(|id| id.eq_ignore_ascii_case(&a.id))
                    .unwrap_or(usize::MAX)
            });
            for (i, a) in data.apps.iter_mut().enumerate() {
                a.order = i;
            }
        }
        Ok(())
    })?;
    if !order.is_empty() {
        let _ = st.prefs.update(|file| {
            for u in &mut file.prefs {
                u.panel_order.clear();
            }
            Ok(())
        });
    }
    Ok(Redirect::to("/admin/tree").into_response())
}

// ---------------------------------------------------------------------------
// Keyboard shortcuts registry (v0.0.4, admin-only except the JSON)
// ---------------------------------------------------------------------------
//
// The registry lives in `SiteConfig.shortcuts` in the single JSON
// file. The Manage table (one form per row, plus Add and Reset)
// posts here; app.ts loads the same list — inlined as
// `#shortcuts-registry` JSON on /help and /admin/tree (see
// layout::shortcuts_table), or from GET /api/shortcuts on any
// other page, falling back to the built-in defaults. Every
// handler below re-validates through
// `model::validate_shortcut`, so a hand-posted form cannot save a
// duplicate, reserved or unknown-action row; a bad row is a 400
// with the reason, and nothing is written.

/// GET /api/shortcuts — the sanitised registry as JSON. Public on
/// purpose (shortcuts are not privileged — /help shows the same
/// list to anonymous visitors), and the app.ts fallback when a
/// page has no inlined `#shortcuts-registry`.
async fn shortcuts_json(State(st): State<AppState>) -> Json<Vec<model::Shortcut>> {
    Json(model::effective_shortcuts(&st.site.get().shortcuts))
}

#[derive(Deserialize)]
struct ShortcutForm {
    key: Option<String>,
    action: Option<String>,
    label: Option<String>,
    /// Checkbox: present = enabled. Unchecked submits nothing.
    enabled: Option<String>,
}

async fn shortcut_create(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<ShortcutForm>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let existing = st.site.get().shortcuts.clone();
    let row = model::validate_shortcut(
        &model::new_id(),
        f.key.as_deref().unwrap_or(""),
        f.action.as_deref().unwrap_or(""),
        f.label.as_deref().unwrap_or(""),
        f.enabled.is_some(),
        &existing,
    )
    .map_err(AppError::bad)?;
    st.site.update(|s| {
        s.shortcuts = model::effective_shortcuts(&s.shortcuts);
        s.shortcuts.push(row);
        Ok(())
    })?;
    Ok(Redirect::to("/admin/tree#manage-help").into_response())
}

async fn shortcut_update(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<ShortcutForm>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let existing = st.site.get().shortcuts.clone();
    if !existing.iter().any(|s| s.id == id) {
        // v0.0.9 §4: say what to DO, not just what failed — this is
        // the one 404 the shortcut forms can legitimately hit (the
        // row was deleted or the defaults were reset in another
        // tab since this page loaded), and the old bare
        // "shortcut not found" left Lock guessing.
        return Err(AppError::not_found(
            "That shortcut no longer exists — it was deleted, or the list was reset, after this page loaded. Reload the page and try again.",
        ));
    }
    let row = model::validate_shortcut(
        &id,
        f.key.as_deref().unwrap_or(""),
        f.action.as_deref().unwrap_or(""),
        f.label.as_deref().unwrap_or(""),
        f.enabled.is_some(),
        &existing,
    )
    .map_err(AppError::bad)?;
    st.site.update(|s| {
        if let Some(slot) = s.shortcuts.iter_mut().find(|s| s.id == id) {
            *slot = row;
        }
        Ok(())
    })?;
    Ok(Redirect::to("/admin/tree#manage-help").into_response())
}

async fn shortcut_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    // v0.0.30 §undo-delete: stash the row (key, action, label,
    // enabled) + its slot, and carry the token on the redirect.
    // Note the asymmetry with the add path: deleting the LAST
    // default row still shows it afterwards (effective_shortcuts
    // fills missing defaults back in on read) — undoing the delete
    // restores the STORED row, so the table is exactly as it was.
    let (row, index) = {
        let site = st.site.get();
        let Some(i) = site.shortcuts.iter().position(|x| x.id == id) else {
            return Err(AppError::not_found("shortcut not found"));
        };
        (site.shortcuts[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "shortcut",
        &format!("{} → {}", row.key, row.action),
        serde_json::to_value(&row)?,
        serde_json::json!({ "index": index }),
    )?;
    st.site.update(|s| {
        s.shortcuts.retain(|x| x.id != id);
        // Deleting the last default row must not lose it for
        // good: the effective list fills missing defaults back
        // in on read, so the table (and app.ts) still show it.
        Ok(())
    })?;
    Ok(Redirect::to(&crate::trash::undo_redirect("/admin/tree#manage-help", &token, &format!("{} → {}", row.key, row.action))).into_response())
}

async fn shortcut_reset(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    st.site.update(|s| {
        s.shortcuts = model::default_shortcuts();
        Ok(())
    })?;
    Ok(Redirect::to("/admin/tree#manage-help").into_response())
}

/// GET /admin/disk — the Disk usage fragment for the Manage page
/// (v3.16 §1). Admin-only; loaded by htmx on page load, so the
/// Manage page itself renders instantly and the (slower) directory
/// walk fills in afterwards. Two parts: the partition the data
/// directory lives on (a bar + "X used of Y, Z free"), and every
/// immediate child of `./data`, largest first, each with a small
/// bar relative to the largest entry — so the folder that is
/// filling up is obvious at a glance. When `df` (or `wmic` on
/// Windows) cannot answer, the partition line says "unavailable"
/// instead of failing the fragment; the `./data` list is a plain
/// filesystem walk and always answers.
async fn disk_fragment(State(st): State<AppState>, v: Viewer) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let report = crate::disk::disk_report(&st.cfg.data_dir);
    let largest = report.entries.first().map(|e| e.size).unwrap_or(1).max(1);
    Ok(html! {
        @if let Some(p) = &report.partition {
            @let used_pct = if p.total > 0 { (p.used as f64 / p.total as f64 * 100.0).round() as u64 } else { 0 };
            p { strong { (p.mount) } " — " (crate::disk::human_bytes(p.used)) " used of " (crate::disk::human_bytes(p.total)) " (" (used_pct) "%, " (crate::disk::human_bytes(p.free)) " free)" }
            div.disk-bar role="img" aria-label=(format!("Disk {} percent used", used_pct)) {
                div.disk-bar-fill style=(format!("width: {}%", used_pct.min(100))) {}
            }
        } @else {
            p.muted { "Partition usage is unavailable on this machine (the disk tool did not answer)." }
        }
        @if report.entries.is_empty() {
            p.muted { "The data directory is empty." }
        } @else {
            ul.disk-list {
                @for e in &report.entries {
                    @let pct = (e.size as f64 / largest as f64 * 100.0).round() as u64;
                    li {
                        span.disk-name { (e.name) @if e.is_dir { "/" } }
                        div.disk-bar.small role="img" aria-label=(format!("{} uses {}", e.name, crate::disk::human_bytes(e.size))) {
                            div.disk-bar-fill style=(format!("width: {}%", pct.max(1).min(100))) {}
                        }
                        span.disk-size { (crate::disk::human_bytes(e.size)) }
                    }
                }
            }
            p.muted { "Sizes are a snapshot taken when this section loaded — reload the page for fresh numbers. The largest entry sets the bar scale." }
        }
    })
}

// ---------------------------------------------------------------------------
// Users CRUD (v3.3 §5)
// ---------------------------------------------------------------------------
//
// The Users table on the Manage page (§8 of v3.2) is admin-only and
// now has full CRUD. Every mutation goes through `st.users.update`,
// so — like every other store mutation — a system backup is written
// automatically (store.rs `update` -> `system_snapshot`). Passwords
// stay PLAINTEXT in data/admindash4.json (the users section): the established homelab
// convention (auth.rs header note). No hashing is introduced here.
// All five endpoints are admin-only (403 otherwise). After a
// mutation the handler returns the fresh `#users` fragment, which
// htmx swaps in place — no full page reload. The modal forms live in
// the shared #modal (hx-target="#modal-body" to open, hx-post with
// hx-target="#users" to save); app.ts already closes #modal on a
// successful modal-form save and toasts "Saved ✓".
//
// Endpoints (under /admin/users):
//   GET  /admin/users/new               — Add-user form (modal)
//   POST /admin/users                   — create
//   GET  /admin/users/{username}/edit   — Edit form (modal, prefilled)
//   POST /admin/users/{username}        — update (blank password = keep)
//   DELETE /admin/users/{username}      — delete (EUConfirm first)
//   GET  /admin/users/{username}/clone  — Clone form (modal)
//   POST /admin/users/{username}/clone  — clone (new username in form)

/// The whole Users section, wrapped in #users so htmx can swap it
/// after every mutation. Rendered only for admins (tree_page gates
/// on `v.is_admin()`); the endpoints re-check.
fn users_section(local_users: &UsersFile, domain_users: &DomainUsersFile, ad: &AdFile) -> Markup {
    html! {
        div id="users" {
            div.panel-head {
                h2 { "Users" }
                span.actions {
                    button.btn.primary type="button" hx-get="/admin/users/new" hx-target="#modal-body" { "＋ Add user" }
                }
            }
            p.muted {
                "Local accounts log in with a password from data/admindash4.json. Domain users have no password and no role here — "
                @if ad.enabled && !ad.domain.is_empty() {
                    "AD is enabled for domain “" (ad.domain) "”, so the domain users below are AD-joined: they auto-log in through the reverse proxy as plain users (theme + their own prefs only). "
                } @else {
                    "AD is " @if ad.domain.is_empty() { "not configured" } @else { "disabled" } " in data/admindash4.json"
                    @if !ad.domain.is_empty() { " (domain “" (ad.domain) "”)" }
                    ", so the domain users below do NOT auto-log in right now. "
                }
                "Editors and admins must always log in with a password account — a domain user can never be an editor or admin. "
                // v0.0.3 §9: AD is configuration in Manage only now —
                // there is no AD link in the top nav or the sidebar,
                // so this is the way in: the domain, service account
                // and connection test live on /admin/ad.
                a href="/admin/ad" { "Active Directory settings →" }
            }
            table.history {
                tr { th { "Username" } th { "Role / source" } th { "AD" } th {} }
                @for u in &local_users.users {
                    tr {
                        td { code { (u.username) } }
                        td { (u.role.label()) " — local password account" }
                        td { span.muted { "Not AD-joined — password login" } }
                        td {
                            span.actions {
                                button.mini type="button" title=(format!("Edit user {}", u.username))
                                    hx-get=(format!("/admin/users/{}/edit", u.username)) hx-target="#modal-body" { "✎" }
                                button.mini type="button" title=(format!("Clone user {}", u.username))
                                    hx-get=(format!("/admin/users/{}/clone", u.username)) hx-target="#modal-body" { "⧉" }
                                button.mini type="button" title=(format!("Delete user {}", u.username))
                                    hx-delete=(format!("/admin/users/{}", u.username)) hx-target="#users" hx-swap="outerHTML"
                                    hx-on--confirm=[Some(ask_then_issue("Delete user?", &format!("Delete user {}? They will no longer be able to log in.", u.username)))]
                                    hx-on--response-error=(ERROR_TOAST) { "✕" }
                            }
                        }
                    }
                }
                @for du in &domain_users.domain_users {
                    tr {
                        td { code { (du.username) } @if let Some(dn) = &du.display_name { " (" (dn) ")" } @if du.disabled { span.chip.off { "disabled" } } }
                        td { "user — domain account (no password, no role in this file)" }
                        td {
                            @if ad.enabled && !ad.domain.is_empty() {
                                strong { "AD-joined · " (ad.domain) } " — auto-login as plain user via the proxy"
                            } @else {
                                span.muted { "Domain user — AD " @if ad.domain.is_empty() { "not configured" } @else { "disabled" } ", auto-login off" }
                            }
                        }
                        td {}
                    }
                }
            }
            @if local_users.users.is_empty() && domain_users.domain_users.is_empty() {
                p.muted { "No users configured yet." }
            }
        }
    }
}

/// Fresh #users fragment after a mutation.
fn users_fresh(st: &AppState) -> Markup {
    users_section(&st.users.get(), &st.domain.get(), &st.ad.get())
}

/// Usernames are the account identity: non-empty, and only letters,
/// digits, `-`, `_`, `.` — so they are safe in URLs, in the
/// single-quoted EUConfirm strings, and in data/admindash4.json. (The
/// seed accounts admin / editor / bob all satisfy this.)
fn validate_username(name: &str) -> Result<(), AppError> {
    if name.is_empty() {
        return Err(AppError::bad("The username must not be empty."));
    }
    if !name
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
    {
        return Err(AppError::bad(
            "Usernames may only contain letters, digits, “-”, “_” and “.”.",
        ));
    }
    Ok(())
}

/// Case-insensitive uniqueness check (login itself is
/// case-sensitive, but `Admin` next to `admin` would only confuse).
fn user_exists(st: &AppState, name: &str) -> bool {
    st.users
        .get()
        .users
        .iter()
        .any(|u| u.username.eq_ignore_ascii_case(name))
}

fn parse_role(s: &Option<String>) -> Result<Role, AppError> {
    s.as_deref()
        .and_then(Role::parse)
        .ok_or_else(|| AppError::bad("Role must be admin, editor or user."))
}

/// One shared modal form for add / edit / clone.
/// `username_value` pre-fills the username field; `username_readonly`
/// locks it — kept for callers that need it, though since v3.4 §5b
/// no caller locks it: the username is editable in the edit form
/// (rename with a uniqueness check) as well as in add / clone.
/// `show_password` hides the password field entirely (clone: the
/// password is copied from the source account). A blank password on
/// edit means "keep the current password" — the handler, not the
/// form, implements that.
#[allow(clippy::too_many_arguments)]
fn user_form(
    action: &str,
    heading: &str,
    note: Option<String>,
    username_value: &str,
    username_readonly: bool,
    show_password: bool,
    password_required: bool,
    password_placeholder: &str,
    role: Role,
    submit_label: &str,
    // The username being edited (`Some` only for the edit form).
    // When set, the footer also shows Clone (opens the clone form)
    // and Delete (v3.6) for that account.
    existing: Option<&str>,
) -> Markup {
    html! {
        // hx-on--response-error: a 400 (validation / refusal) leaves
        // the modal open and toasts the server's message — see
        // ERROR_TOAST above. On success app.ts closes #modal.
        form.stack hx-post=(action) hx-target="#users" hx-swap="outerHTML" hx-on--response-error=(ERROR_TOAST) {
            h2 { (heading) }
            @if let Some(n) = note { p.muted { (n) } }
            label { "Username" input name="username" required autofocus value=(username_value) readonly[username_readonly]; }
            @if show_password {
                label { "Password" input type="password" name="password" required[password_required] placeholder=(password_placeholder) autocomplete="new-password"; }
            }
            label { "Role"
                select name="role" {
                    @for (value, label) in [("admin", "admin"), ("editor", "editor"), ("user", "user")] {
                        option value=(value) selected[role.label() == value] { (label) }
                    }
                }
            }
            p.muted { "Passwords are stored in plain text in data/admindash4.json — the established homelab convention. Only admins can see or change users." }
            div.actions {
                span.actions-left {
                    @if let Some(u) = existing {
                        // Clone opens the clone form (a new username is
                        // needed, so it is a form, not an instant action).
                        button.btn type="button" hx-get=(format!("/admin/users/{u}/clone")) hx-target="#modal-body" title="Clone this user (opens the clone form)" { (layout::icon("copy")) " Clone" }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/admin/users/{u}")) data-method="delete" title="Delete this user" { (layout::icon("trash-2")) " Delete" }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (submit_label) }
                    button.btn type="button" data-action="close-modal" { "Cancel" }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct UserForm {
    username: Option<String>,
    password: Option<String>,
    role: Option<String>,
}

async fn user_new_form(v: Viewer) -> Result<Markup, AppError> {
    require_admin(&v)?;
    Ok(user_form(
        "/admin/users",
        "Add user",
        None,
        "",
        false,
        true,
        true,
        "",
        Role::User,
        "Add user",
        None,
    ))
}

async fn user_create(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<UserForm>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let username = f.username.unwrap_or_default().trim().to_string();
    let password = f.password.unwrap_or_default();
    let role = parse_role(&f.role)?;
    validate_username(&username)?;
    if password.trim().is_empty() {
        return Err(AppError::bad("The new user needs a password."));
    }
    if user_exists(&st, &username) {
        return Err(AppError::bad(format!(
            "A user named {username:?} already exists."
        )));
    }
    st.users.update(|file| {
        file.users.push(UserRec {
            username,
            password: password.trim().to_string(),
            role,
        });
        Ok(())
    })?;
    Ok(users_fresh(&st))
}

async fn user_edit_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let users = st.users.get();
    let u = users
        .users
        .iter()
        .find(|u| u.username == username)
        .ok_or_else(|| AppError::not_found("user not found"))?;
    Ok(user_form(
        &format!("/admin/users/{username}"),
        &format!("Edit user {username}"),
        // v3.4 §5b: the username IS editable now (v3.3 locked it).
        // Renaming updates data/admindash4.json; a rename that would
        // collide with another account is refused with a 400, and
        // renaming the account you are logged in as keeps your
        // session — you stay logged in under the new name.
        Some(
            "The username can be changed. Leave the password blank to keep the current password."
                .to_string(),
        ),
        &u.username,
        false,
        true,
        false,
        "Leave blank to keep the current password",
        u.role,
        "Save",
        Some(&username),
    ))
}

async fn user_update(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
    Form(f): Form<UserForm>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let role = parse_role(&f.role)?;
    // v3.4 §5b: the username IS editable now. The form carries the
    // (possibly new) username; the path still identifies the record
    // being edited. Same validation as create, and a rename that
    // would collide with another account (case-insensitive, like
    // create) is refused with a 400. Renaming to the same name in a
    // different case is the same account, not a collision.
    let new_name = f.username.unwrap_or_default().trim().to_string();
    validate_username(&new_name)?;
    if !new_name.eq_ignore_ascii_case(&username) && user_exists(&st, &new_name) {
        return Err(AppError::bad(format!(
            "A user named {new_name:?} already exists."
        )));
    }
    let users = st.users.get();
    let target = users
        .users
        .iter()
        .find(|u| u.username == username)
        .ok_or_else(|| AppError::not_found("user not found"))?;
    // Renaming + demoting the last admin in one save would leave
    // zero admins — the same guard as delete, applied to the role
    // change (v3.3 only guarded delete).
    if target.role == Role::Admin
        && role != Role::Admin
        && users.users.iter().filter(|u| u.role == Role::Admin).count() <= 1
    {
        return Err(AppError::bad("Cannot demote the last admin user."));
    }
    let new_password = f.password.unwrap_or_default();
    let new_password = if new_password.trim().is_empty() {
        None
    } else {
        Some(new_password.trim().to_string())
    };
    let renamed = new_name != username;
    st.users.update(|file| {
        let u = file
            .users
            .iter_mut()
            .find(|u| u.username == username)
            .ok_or_else(|| anyhow!("user not found"))?;
        u.username = new_name.clone();
        if let Some(p) = new_password {
            u.password = p;
        }
        u.role = role;
        Ok(())
    })?;
    // If the renamed account is the one currently logged in (this
    // admin renaming themself, or any admin renaming the account
    // behind another live session), update the stored session user
    // so the session stays valid under the new name — do NOT log
    // them out. Sessions are keyed by token, so only the stored
    // User changes (auth.rs `Sessions::rename_user`).
    if renamed {
        st.sessions.rename_user(&username, &new_name, role);
    }
    Ok(users_fresh(&st))
}

async fn user_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_admin(&v)?;
    let users = st.users.get();
    let target = users
        .users
        .iter()
        .find(|u| u.username == username)
        .ok_or_else(|| AppError::not_found("user not found"))?;
    // Refuse to delete yourself while logged in as that user.
    if Some(username.as_str()) == v.name() {
        return Err(AppError::bad(
            "You cannot delete your own account while you are logged in as that user.",
        ));
    }
    // Refuse to delete the last admin.
    if target.role == Role::Admin
        && users.users.iter().filter(|u| u.role == Role::Admin).count() <= 1
    {
        return Err(AppError::bad("Cannot delete the last admin user."));
    }
    // v0.0.30 §undo-delete: the user record (username, password,
    // role) stashes whole, so Undo restores the login exactly —
    // the password is plaintext in this homelab's store by design
    // (see the Users CRUD header), and the trash entry is guarded
    // by the same unguessable token as every other undo. A deleted
    // user who is currently logged in keeps their session until it
    // expires; undoing the delete simply lets them log in again.
    let (rec, index) = {
        let i = users.users.iter().position(|u| u.username == username).unwrap_or(0);
        (users.users[i].clone(), i)
    };
    let label = rec.username.clone();
    let token = crate::trash::stash(
        &st,
        "user",
        &label,
        serde_json::to_value(&rec)?,
        serde_json::json!({ "index": index }),
    )?;
    st.users.update(|file| {
        let before = file.users.len();
        file.users.retain(|u| u.username != username);
        if file.users.len() == before {
            anyhow::bail!("user not found");
        }
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &label), users_fresh(&st)))
}

async fn user_clone_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let users = st.users.get();
    let u = users
        .users
        .iter()
        .find(|u| u.username == username)
        .ok_or_else(|| AppError::not_found("user not found"))?;
    Ok(user_form(
        &format!("/admin/users/{username}/clone"),
        "Clone user",
        Some(format!(
            "Copies {}'s password and role ({}). Only the username is new.",
            username,
            u.role.label()
        )),
        &format!("{username}-copy"),
        false,
        false,
        false,
        "",
        u.role,
        "Clone user",
        None,
    ))
}

async fn user_clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
    Form(f): Form<UserForm>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let new_name = f.username.unwrap_or_default().trim().to_string();
    let role = parse_role(&f.role)?;
    validate_username(&new_name)?;
    if user_exists(&st, &new_name) {
        return Err(AppError::bad(format!(
            "A user named {new_name:?} already exists."
        )));
    }
    if !st.users.get().users.iter().any(|u| u.username == username) {
        return Err(AppError::not_found("user not found"));
    }
    st.users.update(|file| {
        let src = file
            .users
            .iter()
            .find(|u| u.username == username)
            .ok_or_else(|| anyhow!("user not found"))?
            .clone();
        file.users.push(UserRec {
            username: new_name,
            password: src.password,
            role,
        });
        Ok(())
    })?;
    Ok(users_fresh(&st))
}

// ---------------------------------------------------------------------------
// backup (§9) + history (§10)
// ---------------------------------------------------------------------------

fn require_admin(v: &Viewer) -> Result<(), AppError> {
    if v.is_admin() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}
/// GET /admin/backup/download — the whole dataset as a zip (§9).
/// Admin-only. The zip is built in memory (nothing is written to
/// disk) and served as an attachment.
async fn backup_download(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    let (bytes, manifest) = backup::download_zip(&st.cfg.data_dir)?;
    let stamp: String = manifest
        .timestamp
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    let filename = format!("admindash4-backup-{stamp}.zip");
    let disposition =
        header::HeaderValue::from_str(&format!("attachment; filename=\"{filename}\""))
            .map_err(|_| AppError::bad("could not build the download filename"))?;
    Ok((
        [
            (
                header::CONTENT_TYPE,
                header::HeaderValue::from_static("application/zip"),
            ),
            (header::CONTENT_DISPOSITION, disposition),
        ],
        bytes,
    )
        .into_response())
}

/// Tiny percent-encoder for the short restore-error message that
/// travels in the redirect URL back to /admin/tree (no urlencoding
/// crate for one query value).
fn url_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            b' ' => out.push('+'),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// POST /admin/backup/restore — upload a .zip, validate it, snapshot
/// the current state first, then replace the data files (§9).
/// Admin-only; a plain multipart form (full-page POST back to
/// /admin/tree, with the result as a query flag). The shared confirm
/// modal is asked by the delegated submit handler in app.ts
/// (form[data-ask-backup]) — no inline handler on the form.
async fn backup_restore(
    State(st): State<AppState>,
    v: Viewer,
    mut mp: Multipart,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let mut bytes: Option<Vec<u8>> = None;
    // v0.0.6 §3: an upload failure used to be a bare 400 error
    // page (the form navigated away and the message was lost).
    // Every failure now redirects back with ?restore_error=…
    // instead, like the validation failures below — the banner on
    // /admin/tree names the problem and nothing is changed.
    let restore_err = |e: String| {
        Redirect::to(&format!("/admin/tree?restore_error={}", url_encode(&e))).into_response()
    };
    loop {
        match mp.next_field().await {
            Ok(Some(field)) => {
                if field.name() == Some("backup") {
                    match field.bytes().await {
                        Ok(b) => bytes = Some(b.to_vec()),
                        Err(e) => return Ok(restore_err(format!("upload failed: {e}"))),
                    }
                }
            }
            Ok(None) => break,
            Err(e) => return Ok(restore_err(format!("upload failed: {e}"))),
        }
    }
    let Some(bytes) = bytes else {
        return Ok(Redirect::to("/admin/tree?restore_error=No+file+was+uploaded.").into_response());
    };
    // v0.0.6 §17 — restore goes through the store's write lock
    // (st.data.restore_backup_zip): the old direct backup:: call
    // wrote data/admindash4.json itself, so a restore racing a
    // concurrent update could lose one of them, and the in-memory
    // state only refreshed on the next mtime check.
    match st.data.restore_backup_zip(&bytes) {
        Ok(_) => Ok(Redirect::to("/admin/tree?restored=1").into_response()),
        Err(e) => Ok(Redirect::to(&format!(
            "/admin/tree?restore_error={}",
            url_encode(&format!("{e:#}"))
        ))
        .into_response()),
    }
}

/// POST /admin/backups/now — write a system backup folder RIGHT NOW
/// (v3.3 §6), instead of waiting for the next mutation. Admin-only;
/// a plain form POST back to /admin/tree with the new folder name as
/// a query flag, shown as an inline banner. Making a backup changes
/// nothing, so no confirm modal is asked.
async fn backup_now(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    // v0.0.28: the recorded snapshot also writes the stamp into
    // `backup_meta` in the single file (store.rs).
    let path = st.data.snapshot_system_recorded()?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    Ok(Redirect::to(&format!("/admin/tree?backed_up={}", url_encode(&name))).into_response())
}

// ---------------------------------------------------------------------------
// Reset to defaults (v0.0.29 item 6)
// ---------------------------------------------------------------------------
//
// Two admin-only resets, offered in the Manage page's own "Reset"
// section (#manage-reset, right after Backup). Each is behind its
// own EUConfirm modal (app.ts, form[data-ask-reset-*]) stating
// exactly what it will destroy, and each runs the same three
// steps:
//   1. BACKUP FIRST: a full system backup of the CURRENT state is
//      taken (`snapshot_system_recorded`) before anything is
//      reset — and if that backup fails, the handler returns the
//      error and nothing is reset at all. The store's own update
//      then snapshots history before writing, like every other
//      mutation, so the pre-reset state is recoverable twice over.
//   2. THE RESET is one `store.update()` — atomic temp + rename,
//      one history snapshot, one system backup — exactly like any
//      other edit, so it can be undone from /admin/history.
//   3. The handler redirects back to /admin/tree, which reloads
//      the whole Manage page from the new data — the page can
//      never show the pre-reset trees (the same stale-UI lesson
//      as the v0.0.29 ButtonBoard fix: re-render from the
//      response, do not rely on F5).
//
// (a) "Reset to #example seeded defaults" restores the CONTENT
// sections from the shipped seed — `model::seeded_value`, the
// seed file run through the boot migration, never a hand copy
// (a seed edit flows into the reset automatically): `tree`
// (Bookmarks, registry included — user-made clone trees are
// removed with it), `admin_tree`, `posts`, `widgets`, `tags`,
// `admin_bookmarks`. Everything else is untouched: users, site
// settings, apps, `ad` (including the AD/DNS master flag),
// `dns_dhcp`, copypasta, remoteshell, kanban, user_prefs,
// domain_users, widget_history, backup_meta.
// (b) "Empty trees" empties exactly three lists — `tree.nodes`,
// `admin_tree.nodes`, and `admin_bookmarks.bookmarks` (EVERY
// user's My Bookmarks, not just the admin's own: the reset is
// about the shared lists) — and nothing else. The tests below
// assert the untouched sections field by field.

/// (a) Copy the seed's content sections over the live data.
/// The seed is deserialised through `AdmindashData` (the same
/// shape `store.rs` loads the live file into), so a seed that
/// cannot load fails here, before any write happens.
fn apply_reset_to_seed(data: &mut AdmindashData) -> anyhow::Result<()> {
    let seed: AdmindashData = serde_json::from_value(crate::model::seeded_value()?)?;
    data.tree = seed.tree;
    data.admin_tree = seed.admin_tree;
    data.posts = seed.posts;
    data.widgets = seed.widgets;
    data.tags = seed.tags;
    data.admin_bookmarks = seed.admin_bookmarks;
    Ok(())
}

/// (b) Empty the three trees and nothing else. The built-in
/// registry entries carry `nodes: []` by construction (their
/// nodes live in the `tree` / `admin_tree` keys — see
/// `model::TreeFile`), but a hand edit could have put nodes
/// there, so they are cleared too for consistency. Clone trees
/// keep their nodes: only the three named lists are emptied.
fn apply_empty_trees(data: &mut AdmindashData) {
    data.tree.nodes.clear();
    data.admin_tree.nodes.clear();
    data.admin_bookmarks.bookmarks.clear();
    for e in &mut data.tree.trees {
        if e.id == crate::model::TREE_BOOKMARKS_ID || e.id == crate::model::TREE_ADMIN_ID {
            e.nodes.clear();
        }
    }
}

/// POST /admin/reset/seed — admin-only. Backup first, then the
/// seed reset, then a redirect back to Manage (full reload).
async fn reset_to_seed(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    // Backup FIRST: a failure here aborts the reset — the data
    // must never be destroyed without a way back.
    st.data.snapshot_system_recorded()?;
    st.data.update(|data| apply_reset_to_seed(data))?;
    Ok(Redirect::to("/admin/tree?reset=seed#manage-reset").into_response())
}

/// POST /admin/reset/empty-trees — admin-only. Backup first,
/// then empty the three trees, then a redirect back to Manage.
async fn reset_empty_trees(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    st.data.snapshot_system_recorded()?;
    st.data.update(|data| {
        apply_empty_trees(data);
        Ok(())
    })?;
    Ok(Redirect::to("/admin/tree?reset=empty#manage-reset").into_response())
}

// ---------------------------------------------------------------------------
// Backups page (v3.4 §6)
// ---------------------------------------------------------------------------
//
// GET /admin/backups — admin-only. A proper listing of what the server
// actually has in data/backups/: folders (v3.3) and legacy .zip files
// (v3.2), with per-backup size, file count and the app version from
// its manifest, plus header stats. Actions per row: Download (a zip),
// Restore (snapshots the current state first, like history restore),
// Delete (EUConfirm; removes the folder/zip and writes NO new backup).
// /admin/history stays the minidiff timeline — the two pages link to
// each other. Listing reuses backup::list_backups; delete/download
// use the new backup::delete_backup / backup_zip_bytes helpers.

/// A manifest timestamp is RFC 3339 UTC (`2026-11-21T20:00:00Z`) —
/// render it as a human-readable `2026-11-21 20:00 UTC`. An
/// unparseable stamp is shown as-is rather than dropped.
fn human_timestamp(ts: &str) -> String {
    chrono::DateTime::parse_from_rfc3339(ts)
        .map(|dt| dt.format("%Y-%m-%d %H:%M UTC").to_string())
        .unwrap_or_else(|_| ts.to_string())
}

fn format_bytes(n: u64) -> String {
    if n < 1024 {
        format!("{n} B")
    } else if n < 1024 * 1024 {
        format!("{:.1} KB", n as f64 / 1024.0)
    } else {
        format!("{:.2} MB", n as f64 / 1024.0 / 1024.0)
    }
}

/// The whole Backups listing, wrapped in #backups so the delete
/// handler can swap it in place after a delete (no full reload).
fn backups_markup(backups: &[backup::BackupEntry]) -> Markup {
    let total_size: u64 = backups.iter().map(|b| b.size_bytes).sum();
    let newest = backups.first().map(|b| human_timestamp(&b.timestamp));
    let oldest = backups.last().map(|b| human_timestamp(&b.timestamp));
    html! {
        div id="backups" {
            div.panel-head {
                h1 { "Backups" }
                span.actions {
                    a.btn href="/admin/tree" { "← Back to Manage" }
                    a.btn href="/admin/history" { "History" }
                }
            }
            p.muted {
                "Every system backup in data/backups/ — one folder per change (newest 100 kept), plus older .zip backups from v3.2. "
                "Deleting a backup removes that folder or zip file; it does not write a new backup. "
                "Restoring snapshots the current state first, so a restore can be undone from /admin/history."
            }
            table.history {
                tr { th { "Total backups" } th { "Total size on disk" } th { "Oldest" } th { "Newest" } }
                tr {
                    td { (backups.len()) }
                    td { (format_bytes(total_size)) }
                    td { @if let Some(o) = &oldest { (o) } @else { span.muted { "—" } } }
                    td { @if let Some(n) = &newest { (n) } @else { span.muted { "—" } } }
                }
            }
            @if backups.is_empty() {
                p.muted { "No backups yet — make any change (edit the tree, post, change a setting) or press “Backup now” on the Manage page and one appears here." }
            } @else {
                table.history {
                    tr { th { "Name" } th { "Type" } th { "Timestamp" } th { "Size" } th { "Files" } th { "App version" } th {} }
                    @for b in backups {
                        tr {
                            td { code { (b.name) } }
                            td { @if b.is_folder { "folder" } @else { "legacy zip" } }
                            td { (human_timestamp(&b.timestamp)) }
                            td { (format_bytes(b.size_bytes)) }
                            td { (b.file_count) }
                            td { code { (b.app_version) } }
                            td {
                                // div (not span) wraps the actions: a
                                // <form> is flow content and cannot live
                                // inside a <span>.
                                div.actions {
                                    div.actions-right {
                                        a.btn.small href=(format!("/admin/backups/{}/download", b.name)) title=(format!("Download {} as a .zip", b.name)) { "⬇ Download" }
                                        // Plain form (full-page POST back
                                        // here). The shared confirm modal
                                        // is asked by the delegated submit
                                        // handler in app.ts
                                        // (form[data-ask-system-restore]) —
                                        // no inline handler on the form.
                                        form method="post" action=(format!("/admin/backups/{}/restore", b.name)) data-ask-system-restore="1" {
                                            button.btn.small type="submit" title=(format!("Restore {}", b.name)) { "Restore" }
                                        }
                                        button.btn.small.danger type="button" title=(format!("Delete backup {}", b.name))
                                            hx-delete=(format!("/admin/backups/{}", b.name)) hx-target="#backups" hx-swap="outerHTML"
                                            hx-on--confirm=[Some(ask_then_issue("Delete backup?", &format!("Delete backup {}? This removes the folder/zip and cannot be undone.", b.name)))]
                                            hx-on--response-error=(ERROR_TOAST) { "✕ Delete" }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

fn backups_fresh(st: &AppState) -> Markup {
    backups_markup(&backup::list_backups(&st.cfg.data_dir))
}

#[derive(Deserialize, Default)]
struct BackupsQuery {
    restored: Option<String>,
    restore_error: Option<String>,
}

async fn backups_page(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<BackupsQuery>,
) -> Response {
    if !v.is_admin() {
        return Redirect::to("/login?next=/admin/backups").into_response();
    }
    let backups = backup::list_backups(&st.cfg.data_dir);
    layout::shell(
        &st,
        &v,
        Shell { title: "Backups", current: "/admin/backups", search_index: None, async_css: false },
        html! {
            main.wide {
                @if q.restored.as_deref() == Some("1") {
                    div.banner { strong { "Backup restored ✓" } " — the state before the restore was snapshotted first, so it is on /admin/history if you need it back." }
                }
                // v0.0.6 §14 — a failed restore redirects back here
                // with ?restore_error=… (same pattern as the Manage
                // page's upload-restore), instead of a bare error
                // page that loses the page entirely.
                @if let Some(e) = &q.restore_error {
                    div.banner.error { strong { "Restore failed: " } (e) " — nothing was changed." }
                }
                (backups_markup(&backups))
            }
        },
    )
    .into_response()
}

/// DELETE /admin/backups/{name} — delete one backup (admin-only).
/// Removes the folder or zip and writes NO new backup
/// (backup::delete_backup never snapshots). Returns the fresh
/// #backups fragment, which htmx swaps in place.
async fn backup_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(name): Path<String>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_admin(&v)?;
    // v0.0.30 §undo-delete: a backup is MOVED into the trash, not
    // unlinked (a rename — free even for a big backup), so Undo
    // moves it back. When the move fails for any reason, fall back
    // to the plain delete: a backup that cannot be trashed must
    // still be deletable.
    let name = name.trim().to_string();
    match crate::trash::stash_backup(&st, &name) {
        Ok(token) => Ok((
            crate::trash::undo_headers(&token, &format!("Backup {name}")),
            backups_fresh(&st),
        )),
        Err(_) => {
            backup::delete_backup(&st.cfg.data_dir, name.trim()).map_err(|e| {
                if e.to_string() == "backup not found" {
                    AppError::not_found("backup not found")
                } else {
                    AppError::bad(format!("{e:#}"))
                }
            })?;
            Ok((HeaderMap::new(), backups_fresh(&st)))
        }
    }
}

/// GET /admin/backups/{name}/download — one backup as a zip
/// (admin-only). A folder backup is zipped in memory; a legacy zip
/// is served as-is. Nothing is written to disk.
async fn backup_download_one(
    State(st): State<AppState>,
    v: Viewer,
    Path(name): Path<String>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let (bytes, filename) =
        backup::backup_zip_bytes(&st.cfg.data_dir, name.trim()).map_err(|e| {
            if e.to_string() == "backup not found" {
                AppError::not_found("backup not found")
            } else {
                AppError::bad(format!("{e:#}"))
            }
        })?;
    let disposition =
        header::HeaderValue::from_str(&format!("attachment; filename=\"{filename}\""))
            .map_err(|_| AppError::bad("could not build the download filename"))?;
    Ok((
        [
            (
                header::CONTENT_TYPE,
                header::HeaderValue::from_static("application/zip"),
            ),
            (header::CONTENT_DISPOSITION, disposition),
        ],
        bytes,
    )
        .into_response())
}

/// POST /admin/backups/{name}/restore — restore one backup
/// (admin-only). Same validation and same snapshot-first restore as
/// the history page's restore-backup, but redirects back here.
/// The confirm modal is asked by the delegated submit handler in
/// app.ts (form[data-ask-system-restore]).
async fn backup_restore_one(
    State(st): State<AppState>,
    v: Viewer,
    Path(name): Path<String>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let name = name.trim();
    if name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.' || c == '-')
    {
        return Err(AppError::bad("invalid backup name"));
    }
    // v0.0.6 §14 — a failed restore redirects back here with
    // ?restore_error=… (the Backups page renders it as a banner)
    // instead of a bare error page: the user stays on the page they
    // clicked from and sees what went wrong. The invalid-name /
    // not-found errors above stay bare errors — they mean the URL
    // itself was bad, not that a real backup failed to restore.
    let restored = if name.ends_with(".zip") {
        let path = st.cfg.data_dir.join("backups").join(name);
        let bytes = std::fs::read(&path).map_err(|_| AppError::not_found("backup not found"))?;
        st.data.restore_backup_zip(&bytes)
    } else {
        let path = st.cfg.data_dir.join("backups").join(name);
        if !path.is_dir() {
            return Err(AppError::not_found("backup not found"));
        }
        st.data.restore_backup_folder(name)
    };
    match restored {
        Ok(_) => Ok(Redirect::to("/admin/backups?restored=1").into_response()),
        Err(e) => Ok(Redirect::to(&format!(
            "/admin/backups?restore_error={}",
            url_encode(&format!("{e:#}"))
        ))
        .into_response()),
    }
}

#[derive(Deserialize, Default)]
struct HistoryQuery {
    restored: Option<String>,
    restore_error: Option<String>,
}

/// GET /admin/history — the SYSTEM backups (§10): one folder per
/// mutation in data/backups/ (older v3.2 entries are .zip files —
/// still listed and restorable), newest first, with timestamp, file
/// count, size, the minidiff ("what changed") and a Restore button
/// (admin-only; restoring snapshots the current state first, so a
/// restore can be undone). The per-file tree history stays underneath
/// as the older, finer-grained layer.
async fn history_page(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<HistoryQuery>,
) -> Response {
    if !v.can_edit() {
        return Redirect::to("/login?next=/admin/history").into_response();
    }
    let backups = backup::list_backups(&st.cfg.data_dir);
    let snaps = st.tree.history();
    layout::shell(
        &st,
        &v,
        Shell { title: "History", current: "/admin/history", search_index: None, async_css: false },
        html! {
            main.wide {
                div.panel-head { h1 { "History" } span.actions { a.btn href="/admin/backups" { "Backups" } a.btn href="/admin/tree" { "← Back to Manage" } } }
                @if q.restored.as_deref() == Some("1") {
                    div.banner { strong { "Backup restored ✓" } " — the state before the restore was snapshotted first, so it is the newest entry below if you need it back." }
                }
                // v0.0.6 §14 — same restore-error banner as the
                // Backups page (see there): a failed restore
                // redirects back here with ?restore_error=… instead
                // of a bare error page.
                @if let Some(e) = &q.restore_error {
                    div.banner.error { strong { "Restore failed: " } (e) " — nothing was changed." }
                }
                p.muted {
                    "A full-system backup is written on every change (newest 100 kept in data/backups/): a folder named yyyymmdd-hhmmss-millisecond holding every file in data/ plus a manifest "
                    "(app version, timestamp, file list + sizes) and a minidiff — the first few lines that changed since the previous backup. "
                    "Older backups from v3.2 are .zip files and still work the same way. "
                    "Restoring snapshots the current state first, so a restore can be undone."
                }
                @if backups.is_empty() { p.muted { "No system backups yet — make any change (edit the tree, post, change a setting) and one appears here." } }
                table.history {
                    tr { th { "Backup" } th { "Files" } th { "Size" } th { "What changed" } th {} }
                    @for b in &backups {
                        tr {
                            td { code { (b.timestamp) } br; span.muted { (b.name) } }
                            td { (b.file_count) }
                            td { (format!("{:.1} KB", b.size_bytes as f64 / 1024.0)) }
                            td {
                                @if b.minidiff.is_empty() { span.muted { "—" } }
                                @else {
                                    @for line in &b.minidiff { code { (line) } br; }
                                }
                            }
                            td {
                                @if v.is_admin() {
                                    // Plain form (full-page POST back
                                    // here). The shared confirm modal
                                    // is asked by the delegated submit
                                    // handler in app.ts
                                    // (form[data-ask-system-restore]).
                                    // The button label says what kind
                                    // of backup this row is.
                                    form method="post" action="/admin/history/restore-backup" data-ask-system-restore="1" {
                                        input type="hidden" name="name" value=(b.name);
                                        @if b.is_folder {
                                            button.btn.small type="submit" { "Restore folder" }
                                        } @else {
                                            button.btn.small type="submit" { "Restore zip" }
                                        }
                                    }
                                } @else { span.muted { "admin only" } }
                            }
                        }
                    }
                }
                h2 { "Per-file tree history" }
                p.muted { "The older layer underneath: a snapshot of the tree section is written before every tree change (newest 100 kept in data/history/admindash4/). Restoring also snapshots the current state, so a restore can be undone." }
                @if snaps.is_empty() { p.muted { "No snapshots yet." } }
                table.history {
                    @for s in &snaps {
                        tr {
                            td { code { (s) } }
                            td {
                                @if v.is_admin() {
                                    // Plain form (full-page POST back to
                                    // /admin/tree). The shared confirm
                                    // modal is asked by the delegated
                                    // submit handler in app.ts
                                    // (form[data-ask-restore]) — no
                                    // inline handler on the form.
                                    form method="post" action="/admin/history/restore" data-ask-restore="1" {
                                        input type="hidden" name="name" value=(s);
                                        button.btn.small type="submit" { "Restore" }
                                    }
                                } @else { span.muted { "admin only" } }
                            }
                        }
                    }
                }
            }
        },
    )
    .into_response()
}

#[derive(Deserialize)]
struct RestoreForm {
    name: String,
}

async fn history_restore(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<RestoreForm>,
) -> Result<Redirect, AppError> {
    if !v.is_admin() {
        return Err(AppError::forbidden());
    }
    // v0.0.6 §14 — a failed tree-history restore redirects back to
    // /admin/history with ?restore_error=… (its banner) instead of
    // a bare error page; success still goes to /admin/tree so the
    // restored tree is what the user sees next.
    match st.tree.restore(&f.name) {
        Ok(_) => Ok(Redirect::to("/admin/tree")),
        Err(e) => Ok(Redirect::to(&format!(
            "/admin/history?restore_error={}",
            url_encode(&format!("{e:#}"))
        ))),
    }
}

#[derive(Deserialize)]
struct RestoreBackupForm {
    name: String,
}

/// POST /admin/history/restore-backup — restore a whole system backup
/// (§10): a v3.3 folder (restore from the folder) or a legacy v3.2
/// `.zip` (restore from the zip bytes). The name must be a bare folder
/// stamp or zip file name; the restore itself snapshots the current
/// state first (inside backup::restore_backup(_folder)), so it can be
/// undone from this same page.
async fn history_restore_backup(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<RestoreBackupForm>,
) -> Result<Redirect, AppError> {
    require_admin(&v)?;
    let name = f.name.trim();
    if name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.' || c == '-')
    {
        return Err(AppError::bad("invalid backup name"));
    }
    // v0.0.6 §14 — same restore-error redirect as
    // backup_restore_one (see there): a failed restore goes back to
    // /admin/history with ?restore_error=… and its banner, not a
    // bare error page. Invalid-name / not-found stay bare errors.
    let restored = if name.ends_with(".zip") {
        let path = st.cfg.data_dir.join("backups").join(name);
        let bytes = std::fs::read(&path).map_err(|_| AppError::not_found("backup not found"))?;
        st.data.restore_backup_zip(&bytes)
    } else {
        // Folder backup: 404 only when the folder itself is missing;
        // a validation failure inside it is a real 400, not a 404.
        let path = st.cfg.data_dir.join("backups").join(name);
        if !path.is_dir() {
            return Err(AppError::not_found("backup not found"));
        }
        st.data.restore_backup_folder(name)
    };
    match restored {
        Ok(_) => Ok(Redirect::to("/admin/history?restored=1")),
        Err(e) => Ok(Redirect::to(&format!(
            "/admin/history?restore_error={}",
            url_encode(&format!("{e:#}"))
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// v0.0.2: the navbar-position radio. "top" / "left" are
    /// accepted, a missing value keeps the current setting (a stale
    /// form post must not reset the shell), and anything else is a
    /// 400 — a typo fails loudly instead of silently changing the
    /// navigation.
    #[test]
    fn favicon_url_accepts_only_local_assets_and_valid_uploads() {
        assert_eq!(
            validate_favicon_url(None, "/static/favicon.ico").unwrap(),
            "/static/favicon.ico"
        );
        // Empty normalises to the current default PNG (v0.0.34).
        assert_eq!(
            validate_favicon_url(Some(""), "x").unwrap(),
            "/static/favicon.png"
        );
        assert_eq!(
            validate_favicon_url(Some("/static/favicon.png"), "x").unwrap(),
            "/static/favicon.png"
        );
        // The ICO stays a valid deliberate pick (v0.0.34: the
        // v21->v22 migration only rewrites the stored default).
        assert_eq!(
            validate_favicon_url(Some("/static/favicon.ico"), "x").unwrap(),
            "/static/favicon.ico"
        );
        assert_eq!(
            validate_favicon_url(Some("/static/icons/home.svg"), "x").unwrap(),
            "/static/icons/home.svg"
        );
        assert_eq!(
            validate_favicon_url(
                Some("/uploads/favicons/0123456789abcdef0123456789abcdef.png"),
                "x"
            )
            .unwrap(),
            "/uploads/favicons/0123456789abcdef0123456789abcdef.png"
        );
        assert!(validate_favicon_url(Some("https://evil.example/favicon.ico"), "x").is_err());
        assert!(validate_favicon_url(Some("/static/icons/../../secret.svg"), "x").is_err());
        assert!(validate_favicon_url(Some("/uploads/favicons/not-a-uuid.png"), "x").is_err());
    }

    #[test]
    fn parse_navbar_position_user_values() {
        // v0.0.15: "" is a real value (same as visitors); missing
        // keeps the current value; anything else is refused.
        assert_eq!(parse_navbar_position_user(None, "top").unwrap(), "top");
        assert_eq!(parse_navbar_position_user(Some(""), "top").unwrap(), "");
        assert_eq!(
            parse_navbar_position_user(Some("left"), "").unwrap(),
            "left"
        );
        assert!(parse_navbar_position_user(Some("sideways"), "").is_err());
    }

    #[test]
    fn parse_navbar_position_values() {
        assert_eq!(parse_navbar_position(None, "left").unwrap(), "left");
        assert_eq!(parse_navbar_position(Some("top"), "left").unwrap(), "top");
        assert_eq!(parse_navbar_position(Some("left"), "top").unwrap(), "left");
        assert!(parse_navbar_position(Some("sideways"), "top").is_err());
        assert!(parse_navbar_position(Some(""), "top").is_err());
    }

    /// v0.0.2: the default-theme select. "system" and each of the
    /// ten themes are accepted, a missing value keeps the current
    /// setting, and anything else is a 400.
    #[test]
    fn parse_default_theme_values() {
        assert_eq!(parse_default_theme(None, "ocean").unwrap(), "ocean");
        assert_eq!(
            parse_default_theme(Some("system"), "ocean").unwrap(),
            "system"
        );
        for t in THEMES {
            assert_eq!(
                parse_default_theme(Some(t), "system").unwrap(),
                t,
                "theme {t}"
            );
        }
        assert!(parse_default_theme(Some("midnight"), "system").is_err());
        assert!(parse_default_theme(Some(""), "system").is_err());
    }

    /// v0.0.6 §1: the combined Theme control — one picker value,
    /// two meanings. "system" is "follow the OS" on both sides
    /// (site default "system", browser saved choice cleared =
    /// None); a concrete theme is both the new site default and
    /// the browser's new saved choice; anything else is refused
    /// (a hand-rolled request — the picker can only send these).
    /// This is the mapping the JS relies on: POST /admin/theme
    /// saves the first half, POST /prefs/theme (same value) the
    /// second, so the admin sees the new default at once instead
    /// of their stale saved theme.
    #[test]
    fn combined_theme_values_mapping() {
        assert_eq!(
            combined_theme_values("system").unwrap(),
            ("system".to_string(), None)
        );
        for t in THEMES {
            assert_eq!(
                combined_theme_values(t).unwrap(),
                (t.to_string(), Some(t.to_string())),
                "theme {t}"
            );
        }
        // Surrounding whitespace is trimmed — a form value with a
        // stray space still saves.
        assert_eq!(
            combined_theme_values(" dark ").unwrap(),
            ("dark".to_string(), Some("dark".to_string()))
        );
        assert!(combined_theme_values("midnight").is_err());
        assert!(combined_theme_values("").is_err());
        assert!(combined_theme_values("System").is_err());
        assert!(combined_theme_values("SYSTEM").is_err());
    }

    /// v0.0.5 §2: the flyout close delay. Missing keeps the
    /// current value, in-range seconds convert to ms, out-of-range
    /// clamps to 0 / 2000, and a non-finite value is a 400.
    #[test]
    fn parse_flyout_close_delay_values() {
        assert_eq!(parse_flyout_close_delay_secs(None, 600).unwrap(), 600);
        assert_eq!(parse_flyout_close_delay_secs(Some(0.6), 600).unwrap(), 600);
        assert_eq!(parse_flyout_close_delay_secs(Some(0.0), 600).unwrap(), 0);
        assert_eq!(parse_flyout_close_delay_secs(Some(2.0), 600).unwrap(), 2000);
        assert_eq!(parse_flyout_close_delay_secs(Some(5.0), 600).unwrap(), 2000);
        assert_eq!(parse_flyout_close_delay_secs(Some(-1.0), 600).unwrap(), 0);
        assert!(parse_flyout_close_delay_secs(Some(f64::NAN), 600).is_err());
        assert!(parse_flyout_close_delay_secs(Some(f64::INFINITY), 600).is_err());
    }

    /// v0.0.8: the row Lock asked for — POST /admin/shortcuts
    /// with key "d" + action "go-copypasta" as an admin succeeds
    /// (303 to /admin/tree#manage-help, the same redirect the
    /// "g" key got in v0.0.7), and GET /api/shortcuts then shows
    /// the new row. The edit path (POST /admin/shortcuts/{id})
    /// uses the same validate_shortcut, so re-keying that row to
    /// "c" (the other CopyPasta page key) succeeds too — and a
    /// second row trying to take "c" still gets a 400 whose body
    /// is the plain-text message the Manage form shows inline.
    /// This drives the REAL router (tower oneshot) against a
    /// throwaway data dir seeded from seed/admindash4.json, with
    /// a session created directly in AppState.sessions — no
    /// network, no login round-trip.
    #[tokio::test]
    async fn shortcut_create_d_go_copypasta_via_http() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-shortcut-d-test-{}",
            uuid::Uuid::new_v4().as_simple()
        ));
        let cfg = crate::config::Config {
            bind: "127.0.0.1".into(),
            port: 9999,
            data_dir: dir.clone(),
            static_dir: std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("../frontend/dist"),
            dev: true,
            trust_header: None,
            remote_admins: vec![],
            remote_default_role: crate::auth::Role::User,
            admin_override: None,
            version: "test".into(),
            cleaner_fake_winrm: false,
            log_level: "test".into(),
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        let token = st.sessions.create(crate::auth::User {
            name: "admin".into(),
            role: crate::auth::Role::Admin,
        });
        let cookie = format!("{}={token}", crate::auth::SESSION_COOKIE);
        let post = |uri: &str, body: &str| {
            Request::builder()
                .method("POST")
                .uri(uri)
                .header("cookie", cookie.clone())
                .header("content-type", "application/x-www-form-urlencoded")
                .body(Body::from(body.to_string()))
                .unwrap()
        };
        // --- 1. add "d" -> go-copypasta: must succeed, not 400/404.
        let res = crate::router(st.clone())
            .oneshot(post(
                "/admin/shortcuts",
                "key=d&action=go-copypasta&label=&enabled=on",
            ))
            .await
            .unwrap();
        assert_eq!(
            res.status(),
            StatusCode::SEE_OTHER,
            "adding d -> go-copypasta must redirect (303)"
        );
        assert_eq!(
            res.headers().get("location").and_then(|v| v.to_str().ok()),
            Some("/admin/tree#manage-help")
        );
        // --- 2. the row is in GET /api/shortcuts afterwards.
        let res = crate::router(st.clone())
            .oneshot(
                Request::builder()
                    .uri("/api/shortcuts")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let rows: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        let row = rows
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["key"] == "d" && r["action"] == "go-copypasta")
            .expect("the d row is in /api/shortcuts");
        let id = row["id"].as_str().expect("the row has an id").to_string();
        // --- 3. the EDIT path takes "c" for the same row (same validation).
        let res = crate::router(st.clone())
            .oneshot(post(
                &format!("/admin/shortcuts/{id}"),
                "key=c&action=go-board&label=&enabled=on",
            ))
            .await
            .unwrap();
        assert_eq!(
            res.status(),
            StatusCode::SEE_OTHER,
            "editing the row to c -> go-board must redirect (303)"
        );
        // --- 4. a second row taking "c" now is still a 400 with a message.
        let res = crate::router(st.clone())
            .oneshot(post(
                "/admin/shortcuts",
                "key=c&action=go-kanban&label=&enabled=on",
            ))
            .await
            .unwrap();
        assert_eq!(
            res.status(),
            StatusCode::BAD_REQUEST,
            "a duplicate c is still refused"
        );
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let msg = String::from_utf8(bytes.to_vec()).unwrap();
        assert!(
            msg.contains("already used"),
            "the 400 body names the problem for the inline error: {msg}"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// v0.0.9 §4: Lock's exact report — Manage → Keyboard
    /// shortcuts → Add with key "G", action "Go to CopyPasta",
    /// label "Gpasta", On checked → the GUI said "Save failed
    /// 404." Driven through the REAL router (same harness as the
    /// v0.0.8 "d" test above) the add returns 303 and the row is
    /// in GET /api/shortcuts with its label and enabled flag —
    /// there is no 404 anywhere on this path in the app: every
    /// AppError carries a text body (error.rs), so the bare,
    /// empty-body 404 Lock saw can only come from a request that
    /// never matched a route on the answering server (a stale
    /// cached page / manage.js, or an older binary still running
    /// behind the same address). This test pins the app's half of
    /// that contract so a future route change cannot silently
    /// reintroduce a real one; manage.ts now explains a bare 404
    /// in those terms instead of printing the number alone.
    #[tokio::test]
    async fn shortcut_create_g_go_copypasta_via_http() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-shortcut-g-test-{}",
            uuid::Uuid::new_v4().as_simple()
        ));
        let cfg = crate::config::Config {
            bind: "127.0.0.1".into(),
            port: 9999,
            data_dir: dir.clone(),
            static_dir: std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("../frontend/dist"),
            dev: true,
            trust_header: None,
            remote_admins: vec![],
            remote_default_role: crate::auth::Role::User,
            admin_override: None,
            version: "test".into(),
            cleaner_fake_winrm: false,
            log_level: "test".into(),
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        let token = st.sessions.create(crate::auth::User {
            name: "admin".into(),
            role: crate::auth::Role::Admin,
        });
        let cookie = format!("{}={token}", crate::auth::SESSION_COOKIE);
        let post = |uri: &str, body: &str| {
            Request::builder()
                .method("POST")
                .uri(uri)
                .header("cookie", cookie.clone())
                .header("content-type", "application/x-www-form-urlencoded")
                .body(Body::from(body.to_string()))
                .unwrap()
        };
        // --- 1. Lock's exact submission: G / go-copypasta / Gpasta / on.
        let res = crate::router(st.clone())
            .oneshot(post(
                "/admin/shortcuts",
                "key=G&action=go-copypasta&label=Gpasta&enabled=on",
            ))
            .await
            .unwrap();
        assert_eq!(
            res.status(),
            StatusCode::SEE_OTHER,
            "adding G -> go-copypasta must redirect (303), not 404"
        );
        assert_eq!(
            res.headers().get("location").and_then(|v| v.to_str().ok()),
            Some("/admin/tree#manage-help")
        );
        // --- 2. the row is in GET /api/shortcuts, label + enabled intact.
        let res = crate::router(st.clone())
            .oneshot(
                Request::builder()
                    .uri("/api/shortcuts")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let rows: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        let row = rows
            .as_array()
            .unwrap()
            .iter()
            .find(|r| r["key"] == "G" && r["action"] == "go-copypasta")
            .expect("the G row is in /api/shortcuts");
        assert_eq!(row["label"], "Gpasta");
        assert_eq!(row["enabled"], true);
        // --- 3. editing a row id that does not exist is the one
        // shortcut 404 — and it carries an explanatory body, so the
        // Manage toast never shows a bare "Save failed (404)."
        let res = crate::router(st.clone())
            .oneshot(post(
                "/admin/shortcuts/no-such-id",
                "key=H&action=go-board&label=&enabled=on",
            ))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::NOT_FOUND);
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX)
            .await
            .unwrap();
        let msg = String::from_utf8(bytes.to_vec()).unwrap();
        assert!(
            msg.contains("no longer exists"),
            "the 404 body explains itself: {msg}"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    // --- v0.0.29 item 6: Reset to defaults ---------------------------
    //
    // The pure tests drive `apply_reset_to_seed` /
    // `apply_empty_trees` directly on a mutated seed (mutations
    // made at the JSON level, so no struct literal is needed for
    // every section); the HTTP tests drive the real routes with
    // tower oneshot, like the shortcut test above, and prove the
    // backup-first ordering on disk: a backup folder (and a
    // history snapshot) holding the PRE-reset bytes must exist
    // after the reset, while the live file holds the new state.

    fn reset_test_state() -> (std::path::PathBuf, crate::AppState) {
        let dir = std::env::temp_dir().join(format!(
            "ad4-reset-test-{}",
            uuid::Uuid::new_v4().as_simple()
        ));
        let cfg = crate::config::Config {
            bind: "127.0.0.1".into(),
            port: 9999,
            data_dir: dir.clone(),
            static_dir: std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("../frontend/dist"),
            dev: true,
            trust_header: None,
            remote_admins: vec![],
            remote_default_role: crate::auth::Role::User,
            admin_override: None,
            version: "test".into(),
            cleaner_fake_winrm: false,
            log_level: "test".into(),
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        (dir, st)
    }

    /// A data file that differs from the seed in every section a
    /// reset must NOT touch, and in every section it must: the
    /// "ZZZ" markers are what the assertions hunt for. Built at
    /// the JSON level, then deserialised — the same shape the
    /// store loads.
    fn mutated_seed_value() -> serde_json::Value {
        let mut v = crate::model::seeded_value().unwrap();
        // Sections a reset MUST change (markers to be replaced /
        // removed by the reset under test).
        v["tree"]["nodes"].as_array_mut().unwrap().push(serde_json::json!({"id": "zzz", "title": "ZZZ Custom"}));
        v["admin_tree"]["nodes"].as_array_mut().unwrap().push(serde_json::json!({"id": "zzz-a", "title": "ZZZ Admin"}));
        v["posts"]["posts"][0]["title"] = serde_json::json!("ZZZ Custom post");
        v["widgets"]["widgets"][0]["title"] = serde_json::json!("ZZZ Custom widget");
        v["tags"].as_array_mut().unwrap().push(serde_json::json!("#zzz"));
        v["admin_bookmarks"]["bookmarks"].as_array_mut().unwrap().push(serde_json::json!({
            "id": "zzz-b", "username": "admin", "title": "ZZZ Bookmark",
            "url": "https://zzz.example", "comments": "", "tags": [],
            "pinned": false, "updated_at": "", "icon": null, "custom_icon": null
        }));
        // A clone tree in the registry, carrying its own nodes:
        // neither reset may touch a clone (only the three named
        // lists are in scope).
        v["tree"]["trees"].as_array_mut().unwrap().push(serde_json::json!({
            "id": "clone1", "name": "Clone", "builtin": false,
            "nodes_key": "", "nodes": [{"id": "c1", "title": "Keep me"}]
        }));
        // Sections a reset must NOT touch (custom values, so a
        // clobber would show up as a changed value, not just a
        // missing key).
        v["site"]["site_title"] = serde_json::json!("custom-title");
        v["users"]["users"][0]["password"] = serde_json::json!("changed-pw");
        v["apps"][0]["name"] = serde_json::json!("Custom App");
        v["ad"]["domain"] = serde_json::json!("corp.local");
        v["dns_dhcp"]["domain"] = serde_json::json!("corp.local");
        v["kanban"]["columns"][0]["title"] = serde_json::json!("Custom column");
        v["copypasta"]["items"] = serde_json::json!([{"id": "cp1", "title": "ZZZ note"}]);
        v["remoteshell"]["groups"][0]["name"] = serde_json::json!("ZZZ Group");
        v["user_prefs"]["prefs"] = serde_json::json!([{"username": "admin"}]);
        v["domain_users"]["domain_users"][0]["display_name"] = serde_json::json!("ZZZ Bob");
        v["widget_history"] = serde_json::json!([{
            "timestamp": "2026-11-29T00:00:00Z", "widget_id": "w1",
            "widget_title": "Widget w1", "username": "admin",
            "event": "console", "command": "", "level": "log", "message": "ZZZ line"
        }]);
        v["backup_meta"]["last_snapshot_stamp"] = serde_json::json!("20261129-000000-000");
        v
    }

    /// The sections neither reset may touch, as JSON paths.
    const UNTOUCHED: &[&str] = &[
        "site", "users", "apps", "ad", "dns_dhcp", "kanban", "copypasta",
        "remoteshell", "user_prefs", "domain_users", "widget_history", "backup_meta",
    ];

    #[test]
    fn reset_to_seed_restores_seed_sections_and_keeps_the_rest() {
        let mut data: AdmindashData =
            serde_json::from_value(mutated_seed_value()).unwrap();
        // "Before" is the STRUCT-serialised value, not the raw
        // JSON: deserialising fills serde defaults the seed file
        // never stored (favicon_url, shortcuts, …), so only the
        // struct form compares equal section by section.
        let before: serde_json::Value = serde_json::to_value(&data).unwrap();
        apply_reset_to_seed(&mut data).unwrap();
        let after: serde_json::Value = serde_json::to_value(&data).unwrap();
        // The content sections are the seed again: the ZZZ
        // markers are gone from THEM (the untouched sections
        // below keep theirs — that is the point of the test).
        let reset_text = serde_json::to_string(&serde_json::json!({
            "tree": after["tree"], "admin_tree": after["admin_tree"],
            "posts": after["posts"], "widgets": after["widgets"],
            "tags": after["tags"], "admin_bookmarks": after["admin_bookmarks"],
        }))
        .unwrap();
        assert!(!reset_text.contains("ZZZ"), "no custom marker survives in a reset section");
        assert_eq!(after["tree"]["nodes"].as_array().unwrap().len(), 7, "seed Bookmarks tree");
        assert_eq!(after["admin_tree"]["nodes"].as_array().unwrap().len(), 7, "seed Administrative tree");
        assert_eq!(after["posts"]["posts"][0]["title"], "Welcome!", "seed welcome post");
        assert_eq!(after["widgets"]["widgets"].as_array().unwrap().len(), 3, "seed widgets");
        assert_eq!(after["tags"], serde_json::json!(["#dioxus", "#docs", "#rust", "#tests", "#ubuntu", "#example"]), "seed tags");
        assert_eq!(after["admin_bookmarks"]["bookmarks"].as_array().unwrap().len(), 0, "seed Admin Bookmarks (v0.0.34: My Bookmarks ships empty)");
        // The clone tree is gone with the seed registry (the
        // reset restores the whole `tree` section, registry
        // included — documented in the handler comment).
        assert_eq!(after["tree"]["trees"].as_array().unwrap().len(), 2, "seed registry only");
        // Everything else is byte-for-byte the mutated input.
        for key in UNTOUCHED {
            assert_eq!(after[key], before[key], "reset to seed must not touch `{key}`");
        }
    }

    #[test]
    fn empty_trees_empties_three_and_keeps_the_rest() {
        let mut data: AdmindashData =
            serde_json::from_value(mutated_seed_value()).unwrap();
        // "Before" is the STRUCT-serialised value — see the seed
        // test above for why the raw JSON would compare unequal.
        let before: serde_json::Value = serde_json::to_value(&data).unwrap();
        apply_empty_trees(&mut data);
        let after: serde_json::Value = serde_json::to_value(&data).unwrap();
        assert!(after["tree"]["nodes"].as_array().unwrap().is_empty(), "Bookmarks tree emptied");
        assert!(after["admin_tree"]["nodes"].as_array().unwrap().is_empty(), "Administrative tree emptied");
        assert!(after["admin_bookmarks"]["bookmarks"].as_array().unwrap().is_empty(), "My Bookmarks emptied");
        // The clone tree keeps its nodes: only the three named
        // lists are emptied.
        let clone = after["tree"]["trees"]
            .as_array()
            .unwrap()
            .iter()
            .find(|e| e["id"] == "clone1")
            .expect("clone tree survives an empty-trees reset");
        assert_eq!(clone["nodes"][0]["title"], "Keep me", "clone nodes untouched");
        // Every other section — including the custom posts,
        // widgets and tags — is byte-for-byte the mutated input.
        for key in UNTOUCHED {
            assert_eq!(after[key], before[key], "empty trees must not touch `{key}`");
        }
        assert_eq!(after["posts"]["posts"][0]["title"], "ZZZ Custom post", "posts untouched");
        assert_eq!(after["widgets"]["widgets"][0]["title"], "ZZZ Custom widget", "widgets untouched");
        assert!(after["tags"].as_array().unwrap().iter().any(|t| t == "#zzz"), "tags untouched");
    }

    /// True when some backup folder under `dir/backups/` holds a
    /// copy of admindash4.json containing `marker` — i.e. a
    /// backup of the PRE-reset state exists.
    fn backup_holds(dir: &std::path::Path, marker: &str) -> bool {
        let Ok(rd) = std::fs::read_dir(dir.join("backups")) else { return false };
        rd.flatten().any(|e| {
            std::fs::read_to_string(e.path().join("admindash4.json"))
                .map(|t| t.contains(marker))
                .unwrap_or(false)
        })
    }

    /// Same, for the per-file history snapshots.
    fn history_holds(dir: &std::path::Path, marker: &str) -> bool {
        let Ok(rd) = std::fs::read_dir(dir.join("history").join("admindash4")) else {
            return false;
        };
        rd.flatten().any(|e| {
            std::fs::read_to_string(e.path())
                .map(|t| t.contains(marker))
                .unwrap_or(false)
        })
    }

    fn reset_post(st: &crate::AppState, role: crate::auth::Role, uri: &str) -> axum::http::Request<axum::body::Body> {
        use axum::body::Body;
        use axum::http::Request;
        let token = st.sessions.create(crate::auth::User {
            name: if role == crate::auth::Role::Admin { "admin".into() } else { "editor".into() },
            role,
        });
        let cookie = format!("{}={token}", crate::auth::SESSION_COOKIE);
        Request::builder()
            .method("POST")
            .uri(uri)
            .header("cookie", cookie)
            .header("content-type", "application/x-www-form-urlencoded")
            .body(Body::from("".to_string()))
            .unwrap()
    }

    /// v0.0.29 item 6: POST /admin/reset/seed as admin — 303 to
    /// /admin/tree?reset=seed, the tree is the seed again, the
    /// custom site title and users survive, and a backup folder
    /// AND a history snapshot holding the pre-reset bytes exist
    /// (backup taken FIRST, then the reset).
    #[tokio::test]
    async fn reset_to_seed_via_http_backs_up_first() {
        use axum::http::StatusCode;
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        st.data
            .update(|data| {
                data.tree.nodes.push(crate::model::Node::new("ZZZ Custom"));
                data.site.site_title = "custom-title".into();
                data.users.users[0].password = "changed-pw".into();
                Ok(())
            })
            .unwrap();
        let res = crate::router(st.clone())
            .oneshot(reset_post(&st, crate::auth::Role::Admin, "/admin/reset/seed"))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER);
        assert_eq!(
            res.headers().get("location").and_then(|v| v.to_str().ok()),
            Some("/admin/tree?reset=seed#manage-reset")
        );
        let live = std::fs::read_to_string(dir.join("admindash4.json")).unwrap();
        assert!(!live.contains("ZZZ Custom"), "the custom node is gone from the live file");
        assert!(live.contains("Virtualization"), "the seed tree is back");
        assert!(live.contains("custom-title"), "the custom site title survives");
        assert!(live.contains("changed-pw"), "the custom user password survives");
        assert!(backup_holds(&dir, "ZZZ Custom"), "a system backup holds the PRE-reset bytes");
        assert!(history_holds(&dir, "ZZZ Custom"), "a history snapshot holds the PRE-reset bytes");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// v0.0.29 item 6: POST /admin/reset/empty-trees as admin —
    /// 303, all three lists empty, everything else (site title,
    /// users, posts) untouched, and the pre-reset backup exists.
    #[tokio::test]
    async fn reset_empty_trees_via_http_backs_up_first() {
        use axum::http::StatusCode;
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        st.data
            .update(|data| {
                data.tree.nodes.push(crate::model::Node::new("ZZZ Custom"));
                data.admin_tree.nodes.push(crate::model::Node::new("ZZZ Admin"));
                data.admin_bookmarks.bookmarks.push(crate::bookmarks::UserBookmark {
                    title: "ZZZ Bookmark".into(),
                    ..Default::default()
                });
                data.site.site_title = "custom-title".into();
                Ok(())
            })
            .unwrap();
        let res = crate::router(st.clone())
            .oneshot(reset_post(&st, crate::auth::Role::Admin, "/admin/reset/empty-trees"))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER);
        assert_eq!(
            res.headers().get("location").and_then(|v| v.to_str().ok()),
            Some("/admin/tree?reset=empty#manage-reset")
        );
        let v: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(dir.join("admindash4.json")).unwrap())
                .unwrap();
        assert!(v["tree"]["nodes"].as_array().unwrap().is_empty(), "Bookmarks tree emptied");
        assert!(v["admin_tree"]["nodes"].as_array().unwrap().is_empty(), "Administrative tree emptied");
        assert!(v["admin_bookmarks"]["bookmarks"].as_array().unwrap().is_empty(), "My Bookmarks emptied");
        assert_eq!(v["site"]["site_title"], "custom-title", "site settings survive");
        assert_eq!(v["posts"]["posts"][0]["title"], "Welcome!", "posts survive");
        assert!(backup_holds(&dir, "ZZZ Custom"), "a system backup holds the PRE-reset bytes");
        assert!(backup_holds(&dir, "ZZZ Admin"), "the admin-tree marker is in the backup too");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Both resets are admin-only: an editor (and, by the same
    /// `require_admin` gate, an anonymous user) gets 403 and the
    /// data is untouched.
    #[tokio::test]
    async fn reset_requires_admin() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        for uri in ["/admin/reset/seed", "/admin/reset/empty-trees"] {
            let res = crate::router(st.clone())
                .oneshot(reset_post(&st, crate::auth::Role::User, uri))
                .await
                .unwrap();
            assert_eq!(res.status(), StatusCode::FORBIDDEN, "{uri} must refuse an editor");
        }
        // Anonymous: no session cookie at all.
        let res = crate::router(st.clone())
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/admin/reset/seed")
                    .body(Body::from("".to_string()))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::FORBIDDEN, "anonymous must get 403, not a reset");
        let live = std::fs::read_to_string(dir.join("admindash4.json")).unwrap();
        assert!(live.contains("Virtualization"), "refused resets change nothing");
        let _ = std::fs::remove_dir_all(&dir);
    }

    // --- v0.0.30 TRUE-CLONE ----------------------------------------
    //
    // A clone copies EVERY user-visible field + EVERY state flag —
    // only the id and the creation timestamp are regenerated, and a
    // colliding name/title gains " (copy)". The board and CopyPasta
    // clones used to reset their flags (pinned/protected); the
    // node / tree / widget / user clones already copied the whole
    // record, and these tests pin that so a later "fresh copy"
    // reset cannot sneak back in. All four drive the REAL router
    // (tower oneshot, same harness as the shortcut test above).

    fn admin_form_post(
        st: &crate::AppState,
        uri: &str,
        body: &str,
    ) -> axum::http::Request<axum::body::Body> {
        use axum::body::Body;
        use axum::http::Request;
        let token = st.sessions.create(crate::auth::User {
            name: "admin".into(),
            role: crate::auth::Role::Admin,
        });
        let cookie = format!("{}={token}", crate::auth::SESSION_COOKIE);
        Request::builder()
            .method("POST")
            .uri(uri)
            .header("cookie", cookie)
            .header("content-type", "application/x-www-form-urlencoded")
            .body(Body::from(body.to_string()))
            .unwrap()
    }

    /// A Bookmarks node carrying every flag there is to lose:
    /// secret, tags, keywords, comments, icon, in_cards off, and
    /// the manual "New!" flag with its timestamp + duration.
    fn flaggy_node() -> crate::model::Node {
        let mut n = crate::model::Node::new("Flaggy");
        n.id = "n1".to_string();
        n.url = Some("https://example.com".to_string());
        n.new_window = false;
        n.in_cards = false;
        n.tags = vec!["example".to_string()];
        n.keywords = vec!["kw".to_string()];
        n.comments = "cmt".to_string();
        n.secret = "s3cr3t".to_string();
        n.icon = Some("server".to_string());
        n.is_new = true;
        n.new_set_at = "2026-11-29T00:00:00Z".to_string();
        n.new_duration_hours = 72;
        n
    }

    #[tokio::test]
    async fn node_clone_keeps_every_flag() {
        use axum::http::StatusCode;
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        st.data
            .update(|data| {
                data.tree.nodes.push(flaggy_node());
                Ok(())
            })
            .unwrap();
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(&st, "/admin/nodes/n1/clone", "title="))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK, "node clone must succeed");
        let nodes = nodes_of(&st, &TreeSel::Bookmarks);
        let copy = nodes
            .iter()
            .find(|n| n.title == "Flaggy (copy)")
            .expect("the clone is stored");
        assert_eq!(copy.url.as_deref(), Some("https://example.com"), "url survives");
        assert!(!copy.new_window, "new_window survives");
        assert!(copy.in_navbar, "in_navbar survives");
        assert!(!copy.in_cards, "in_cards survives");
        assert_eq!(copy.tags, vec!["example".to_string()], "tags survive");
        assert_eq!(copy.keywords, vec!["kw".to_string()], "keywords survive");
        assert_eq!(copy.comments, "cmt", "comments survive");
        assert_eq!(copy.secret, "s3cr3t", "secret survives");
        assert_eq!(copy.icon.as_deref(), Some("server"), "icon survives");
        assert!(copy.is_new, "the New! flag survives");
        assert_eq!(copy.new_set_at, "2026-11-29T00:00:00Z", "New! timestamp survives");
        assert_eq!(copy.new_duration_hours, 72, "New! duration survives");
        assert_ne!(copy.id, "n1", "the clone gets a fresh id");
        let pos = nodes.iter().position(|n| n.id == "n1").unwrap();
        assert_eq!(
            nodes[pos + 1].id, copy.id,
            "the clone is inserted right after the original"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn tree_clone_keeps_nodes_and_flags() {
        use axum::http::StatusCode;
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        // A flagged node in the source tree, so the clone has
        // something to lose: the seed's long-titled node renders
        // in cards off (in_cards false).
        let src_nodes = nodes_of(&st, &TreeSel::Bookmarks);
        let src_titles: Vec<String> = src_nodes.iter().map(|n| n.title.clone()).collect();
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(&st, "/admin/trees/bookmarks/clone", "name="))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER, "tree clone redirects");
        let loc = res
            .headers()
            .get("location")
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_string();
        assert!(loc.contains("tree=clone:"), "redirect names the new tree: {loc}");
        let reg = registry_of(&st);
        let entry = reg
            .iter()
            .find(|e| e.name == "Bookmarks2")
            .expect("the clone is registered as Bookmarks2");
        assert!(!entry.admin_only, "a Bookmarks clone stays public");
        assert!(!entry.builtin, "a clone is never built-in");
        let clone_titles: Vec<String> = entry.nodes.iter().map(|n| n.title.clone()).collect();
        assert_eq!(clone_titles, src_titles, "every node is copied, in order");
        let long = entry
            .nodes
            .iter()
            .find(|n| n.title.starts_with("A very long menu title"))
            .expect("the long-titled node is in the clone");
        assert!(!long.in_cards, "node flags survive the tree clone");
        let src_ids: Vec<&str> = src_nodes.iter().map(|n| n.id.as_str()).collect();
        assert!(
            entry.nodes.iter().all(|n| !src_ids.contains(&n.id.as_str())),
            "every cloned node gets a fresh id"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn user_clone_copies_password_and_role() {
        use axum::http::StatusCode;
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(
                &st,
                "/admin/users/admin/clone",
                "username=admin2&role=admin",
            ))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK, "user clone must succeed");
        let users = st.users.get().users.clone();
        let copy = users
            .iter()
            .find(|u| u.username == "admin2")
            .expect("the cloned user is stored");
        assert_eq!(copy.password, "admin", "the password is copied");
        assert_eq!(copy.role, crate::auth::Role::Admin, "the role is copied");
        assert!(
            users.iter().any(|u| u.username == "admin"),
            "the source user is untouched"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[tokio::test]
    async fn drag_clone_gets_copy_title_and_keeps_flags() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        st.data
            .update(|data| {
                data.tree.nodes.push(flaggy_node());
                Ok(())
            })
            .unwrap();
        let drag_clone = |st: &crate::AppState| {
            let token = st.sessions.create(crate::auth::User {
                name: "admin".into(),
                role: crate::auth::Role::Admin,
            });
            let cookie = format!("{}={token}", crate::auth::SESSION_COOKIE);
            Request::builder()
                .method("POST")
                .uri("/admin/nodes/n1/drag")
                .header("cookie", cookie)
                .header("content-type", "application/json")
                .body(Body::from("{\"clone\":true}".to_string()))
                .unwrap()
        };
        // First Alt+drop clone: "Flaggy (copy)".
        let res = crate::router(st.clone()).oneshot(drag_clone(&st)).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK, "drag-clone must succeed");
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX).await.unwrap();
        let v: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        let id1 = v["id"].as_str().expect("the drag-clone answers its new id").to_string();
        assert_ne!(id1, "n1", "the drag-clone gets a fresh id");
        let nodes = nodes_of(&st, &TreeSel::Bookmarks);
        let copy = nodes.iter().find(|n| n.id == id1).expect("the drag-clone is stored");
        assert_eq!(copy.title, "Flaggy (copy)", "the drag-clone is disambiguated");
        assert_eq!(copy.secret, "s3cr3t", "secret survives the drag-clone");
        assert!(copy.is_new, "the New! flag survives the drag-clone");
        assert!(!copy.in_cards, "in_cards survives the drag-clone");
        // Second Alt+drop clone of the same source: " (copy 2)".
        let res = crate::router(st.clone()).oneshot(drag_clone(&st)).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK, "second drag-clone must succeed");
        let bytes = axum::body::to_bytes(res.into_body(), usize::MAX).await.unwrap();
        let v: serde_json::Value = serde_json::from_slice(&bytes).unwrap();
        let id2 = v["id"].as_str().expect("second drag-clone id").to_string();
        let nodes = nodes_of(&st, &TreeSel::Bookmarks);
        let copy2 = nodes.iter().find(|n| n.id == id2).expect("second drag-clone stored");
        assert_eq!(copy2.title, "Flaggy (copy 2)", "the second drag-clone numbers up");
        let _ = std::fs::remove_dir_all(&dir);
    }
}


