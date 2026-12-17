

//! Admin pages: the Manage admindash4 page and snapshot history.
//!
//! The editor is plain server-rendered HTML + htmx: every button POSTs to an endpoint that
//! mutates the tree and returns a fresh `#tree` fragment, which htmx swaps in.
use anyhow::anyhow;
use axum::{
    Form, Json, Router,
    extract::{Multipart, Path, Query, State},
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Redirect, Response},
    routing::{delete as route_delete, get, post},
};
use maud::{Markup, html};
use serde::Deserialize;
use std::collections::HashMap;

use crate::{
    AppState,
    ad::AdFile,
    auth::{ACCESS_APPS, DomainUsersFile, Group, Role, UserRec, UsersFile, Viewer},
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
        // v0.0.56 (items 2/5): "+ New Tree" — a brand-new empty
        // top-level tree, icon required (see tree_new_form).
        .route("/admin/trees/new", get(tree_new_form))
        .route("/admin/trees", post(tree_new))
        // v0.0.73 (item 1): export the selected tree as a zip /
        // import a tree zip over it or as a new tree (admin-only).
        .route("/admin/trees/{id}/export", get(tree_export))
        .route("/admin/trees/{id}/import-form", get(tree_import_form))
        .route("/admin/trees/{id}/import", post(tree_import))
        // v0.0.73 (item 2): save the role-ACL matrix (admin-only).
        .route("/admin/access", post(access_save))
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
        // v0.0.66: storage mode switch (JSON <-> SQLite) from
        // Manage → Site settings; see store::switch_storage_mode.
        .route("/admin/storage/switch", post(storage_switch))
        // v0.0.6 §1: the combined Theme control's site-default half
        // (see theme_default_save below).
        .route("/admin/theme", post(theme_default_save))
        .route("/admin/apps", post(update_apps))
        // v0.0.44: the navbar eye button's per-app visibility
        // form + save — the same three AppVisibility fields
        // update_apps writes, one app at a time.
        .route(
            "/admin/apps/{id}/visibility-form",
            get(app_visibility_form),
        )
        .route("/admin/apps/{id}/visibility", post(app_visibility_save))
        // v0.0.42: navbar drag-to-reorder — trees (registry order)
        // and webapps (the same app order update_apps writes).
        .route("/admin/trees/reorder", post(trees_reorder))
        // v0.0.55 (item 5): the Manage > Trees "Expanded by
        // default" table posts here.
        .route("/admin/trees/expand-defaults", post(trees_expand_defaults))
        .route("/admin/apps/reorder", post(apps_reorder))
        .route("/admin/nav-order", get(nav_order))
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
        // v0.0.50 (item 4): the old Backups page merged into the
        // unified History & backups page — this route only
        // redirects (303) to its #backups section, query and
        // all, so old bookmarks keep working.
        .route("/admin/backups", get(backups_redirect))
        .route("/admin/backups/{name}", route_delete(backup_delete))
        .route("/admin/backups/{name}/download", get(backup_download_one))
        .route("/admin/backups/{name}/restore", post(backup_restore_one))
        // v0.0.29 item 6: the two destructive resets (own section
        // on the Manage page, #manage-reset) — each takes a system
        // backup FIRST, then resets through the normal store path.
        .route("/admin/reset/seed", post(reset_to_seed))
        .route("/admin/reset/empty-trees", post(reset_empty_trees))
        .route("/admin/reset/erase-examples", post(reset_erase_examples))
        .route("/admin/history", get(history_page))
        .route("/admin/history/fragment", get(history_fragment))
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
                // v0.0.59 (item 2): the label used to carry its own
                // "＋", and the ButtonBoard button also rendered a
                // plus icon — "+ + New top-level item". The label
                // is now clean (" New top-level item", like
                // board.new_post), so this button carries the
                // icon instead, and both buttons render icon +
                // clean text, like Clone tree.
                span.actions-left {
                    button.btn.primary.small type="button" hx-get=(format!("/admin/nodes/new{}", sel.q())) hx-target="#modal-body" title=(crate::i18n::t("admin.add_top_level_title")) { (layout::icon("plus")) (crate::i18n::t("admin.new_top_level_item")) }
                }
                span.actions-right {
                    button.btn.small type="button" id="expand-all-trees" title=(crate::i18n::t("admin.expand_all_title")) {
                        (crate::i18n::t("admin.expand_all"))
                    }
                }
            }
            @if nodes.is_empty() { p.muted { (crate::i18n::t("admin.tree_empty")) } }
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
    ask_then_issue_flash(title, message, None)
}

/// The htmx `confirm`-event handler above, plus the v0.0.58 (item 3)
/// whole-tree delete flash: when `flash_tree` carries a tree's
/// registry id, the shared confirm resolving true first awaits
/// `window.EUFlashTreeDelete(id)` — the tree's navbar / Manage /
/// ButtonBoard areas wash red for ~600 ms — and only then issues
/// the request. No helper (or no matching areas) → the request
/// issues at once, exactly as before.
pub(crate) fn ask_then_issue_flash(title: &str, message: &str, flash_tree: Option<&str>) -> String {
    // Escape for the single-quoted JS string literals below: a title
    // or message carrying `'` or `\` (e.g. a username) must not break
    // out of the string. Plain text is unchanged by this.
    let esc = |s: &str| s.replace('\\', "\\\\").replace('\'', "\\'");
    let title = esc(title);
    let message = esc(message);
    let flash = match flash_tree {
        Some(id) => {
            let id = esc(id);
            // After the flash, close the edit modal when one is open
            // (the rename modal's delete): the node-delete flow closes
            // its modal before the page goes away too, and without it
            // the 600 ms wash would play unseen behind the modal while
            // the redirect is already on its way.
            format!("var f=window.EUFlashTreeDelete; if(f){{f('{id}').then(function(){{var m=document.getElementById('modal'); if(m&&m.open)m.close(); event.detail.issueRequest();}});}}else{{event.detail.issueRequest();}}")
        }
        None => "event.detail.issueRequest();".to_string(),
    };
    format!(
        "event.preventDefault(); var c=window.EUConfirm; if(c){{c('{title}','{message}').then(function(ok){{if(ok){{{flash}}}}});}}else{{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}}"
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
        html! { button.mini type="button" title=(title) hx-post=(url) hx-target="#tree" hx-swap="outerHTML" hx-on--confirm=[confirm.map(|m| ask_then_issue(&crate::i18n::t("admin.delete_item_q"), m))] { (label) } }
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
                span.title title=(n.title) { @if n.kind == NodeKind::Divider { "── " } (n.title) }
                span.meta {
                    @if let Some(u) = &n.url { code title=(u) { (u) } }
                    @if n.is_iframe() { span.chip { (crate::i18n::t("admin.chip_iframe")) } }
                    @else if n.new_window { span.chip { (crate::i18n::t("admin.chip_new_tab")) } }
                    @if !n.in_navbar { span.chip.off { (crate::i18n::t("admin.chip_not_in_navbar")) } }
                    @if !n.in_cards { span.chip.off { (crate::i18n::t("admin.chip_not_in_cards")) } }
                    @if n.is_new_active() { span.chip.new-badge title=(n.new_until_label().map(|u| crate::i18n::tf("admin.new_until", &[("until", &u)])).unwrap_or_default()) { (crate::i18n::t("admin.chip_new")) } }
                    @for t in &n.tags { span.chip { "#" (t) } }
                    @if !n.secret.is_empty() { "🔑" }
                    @if let Some(w) = &n.widget_id { span.chip { (crate::i18n::t("admin.chip_widget_prefix")) (w) } }
                    @if n.kind == NodeKind::Js { span.chip { (crate::i18n::t("admin.chip_navitemjs")) } }
                }
                span.actions {
                    (act("↑", &crate::i18n::t("admin.act_move_up"), id, "/up", true, None, sel))
                    (act("↓", &crate::i18n::t("admin.act_move_down"), id, "/down", true, None, sel))
                    button.mini type="button" title=(crate::i18n::t("admin.act_add_child")) hx-get=(format!("/admin/nodes/new?parent={id}{tree_extra}")) hx-target="#modal-body" { "＋" }
                    (act("✎", &crate::i18n::t("admin.act_edit"), id, "/edit", false, None, sel))
                    (act("⇄", &crate::i18n::t("admin.act_move"), id, "/move", false, None, sel))
                    (act("⧉", &crate::i18n::t("admin.act_clone"), id, "/clone", false, None, sel))
                    (act("✕", &crate::i18n::t("admin.act_delete"), id, "/delete", true, Some(&crate::i18n::t("admin.act_delete_confirm")), sel))
                }
            }
            @if !n.children.is_empty() {
                // v3.3 §4: collapsed by default — no `open` attribute.
                details.subtree {
                    summary { (crate::i18n::tf("admin.child_items", &[("n", &n.children.len().to_string())])) }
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
    /// v0.0.65: the Sync page action result banners
    /// (sync.rs redirect_msg).
    sync_msg: Option<String>,
    sync_error: Option<String>,
    /// v0.0.66: storage mode switch result banners.
    storage_msg: Option<String>,
    storage_error: Option<String>,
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
            .ok_or_else(|| anyhow!(crate::i18n::t("admin.tree_not_found"))),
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
            anyhow::bail!(crate::i18n::t("trash.item_already_back"));
        }
        let siblings: &mut Vec<Node> = match parent_id {
            Some(pid) => {
                let Some(parent) = model::find_mut(nodes, pid) else {
                    anyhow::bail!(crate::i18n::t("admin.folder_gone_restore"));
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
            anyhow::bail!(crate::i18n::t("admin.tree_already_back"));
        }
        let at = index.min(reg.len());
        reg.insert(at, entry);
        Ok(())
    })
}

/// v0.0.39: undo of a node EDIT — the pre-edit node replaces the
/// edited one in place (same id, same slot, children of the
/// edited node are kept when the payload's are stale — the
/// payload IS the whole pre-edit node, children included).
pub(crate) fn replace_tree_node(
    st: &AppState,
    tree: &str,
    node: Node,
) -> anyhow::Result<()> {
    let sel = tree_sel_from_reg_id(tree);
    update_nodes(st, &sel, |nodes| {
        let cur = model::find_mut(nodes, &node.id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.item_gone")))?;
        *cur = node;
        Ok(())
    })
}

/// v0.0.39: undo of a tree CLONE — remove the cloned tree's
/// registry entry (built-ins are refused by delete_tree_entry's
/// caller contract: this only ever runs for a clone).
pub(crate) fn remove_tree_entry_pub(st: &AppState, id: &str) -> anyhow::Result<()> {
    update_registry(st, |reg| {
        let Some(i) = reg.iter().position(|e| e.id == id && !e.builtin) else {
            anyhow::bail!(crate::i18n::t("admin.tree_already_gone"));
        };
        reg.remove(i);
        Ok(())
    })
}

/// v0.0.39: undo of a tree RENAME — set the entry's name back.
/// v0.0.73: undo of a tree import-over — the replaced contents
/// (and the name/icon the import may have overwritten) return.
pub(crate) fn restore_imported_over(
    st: &AppState,
    tree_id: &str,
    nodes: Vec<Node>,
    name: &str,
    icon: Option<String>,
) -> anyhow::Result<()> {
    let sel = tree_sel_from_reg_id(tree_id);
    st.data.update(|data| {
        let slot = nodes_in_data(data, &sel)?;
        *slot = nodes;
        model::ensure_tree_registry(&mut data.tree.trees);
        if let Some(e) = data.tree.trees.iter_mut().find(|e| e.id == tree_id) {
            e.name = name.to_string();
            e.icon = icon;
        }
        Ok(())
    })
}

pub(crate) fn rename_tree_entry_pub(st: &AppState, id: &str, name: &str) -> anyhow::Result<()> {
    update_registry(st, |reg| {
        let Some(e) = reg.iter_mut().find(|e| e.id == id) else {
            anyhow::bail!(crate::i18n::t("admin.tree_gone"));
        };
        e.name = name.to_string();
        Ok(())
    })
}

/// The `?tree=` query every node endpoint accepts.
#[derive(Deserialize, Default)]
struct TreeQ {
    tree: Option<String>,
}

async fn tree_page(State(st): State<AppState>, v: Viewer, Query(q): Query<TreeQuery>) -> Response {
    // v0.0.73: Manage opens for a viewer who may write the navbar
    // trees (the tree editor — the old editor gate) OR write
    // Manage itself; a read-only group still gets the login
    // redirect. Since v0.0.74 that includes power by default
    // (board+kanban only), so sas/editor redirect too unless an
    // admin ticks power→Navbar or power→Manage.
    if !v.can_edit() && !v.can_write("manage") {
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
    // v0.0.27 §16: the cleanup filter. Enter still does a plain
    // GET (a full page reload, so it never fights manage.ts's
    // live section filter); v0.0.56 (item 6) types filter
    // as-you-type instead (manage.ts §5, debounced fetch swap).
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
    let manage_title = crate::i18n::tf("admin.manage_heading", &[("title", &site.site_title)]);
    let err = st.tree.last_error();
    // v0.0.29 item 6: the Reset section shows live counts, so the
    // admin sees what the two resets would destroy before pressing
    // either button. (Hoisted out of the template — no @let inside
    // html!, same rule as the Users reads above.)
    let reset_counts = {
        let d = st.data.get();
        (d.tree_node_count(), d.admin_tree_node_count(), crate::bookmarks::total_node_count(&d.admin_bookmarks))
    };
    // Users section (§8) reads — hoisted out of the template so the
    // markup stays plain Maud (no @let inside html!).
    let ad = st.ad.get();
    // v0.0.66: storage summary for the Site settings storage
    // fieldset (hoisted like the reads above).
    let (storage_mode, storage_json_size, storage_sqlite_size, storage_sqlite_updated) =
        st.data.storage_summary();
    let local_users = st.users.get();
    let domain_users = st.domain.get();
    // v0.0.69 (item 2), exclusive + moved below the floating
    // subnav in v0.0.70: the DEFAULT_SITE_BOARD section on
    // Manage (admin-only, read-only). Hoisted reads: the
    // resolution, the effective left-navbar start state
    // (only the named tree open, or the Manage expanded
    // list when there is no usable override), the one board
    // the home-page panel shows, and the warning states
    // (unmatched name, matched but hidden). My Bookmarks
    // keeps its own per-user switches and is not part of a
    // site default, beyond starting closed under an
    // exclusive override.
    let dsb = st.default_site_board();
    let dsb_entry = dsb.matched.as_ref().and_then(|(id, _)| registry.iter().find(|e| &e.id == id));
    let dsb_state = match (&dsb.env_name, &dsb.matched) {
        (None, _) => "unset",
        (Some(_), None) => "unmatched",
        (Some(_), Some(_)) => "matched",
    };
    // Exclusive navbar state applies when the named tree is
    // shown in the navbar (this section is admin-only, so
    // access is satisfied for the reader; the logged-in-only
    // note below covers anonymous visitors). Hidden from
    // the navbar = visibility wins and the Manage expanded
    // list is the effective state, mirroring layout.rs.
    let dsb_nav_only: Option<String> = dsb_entry
        .filter(|e| e.show_in_navbar)
        .map(|e| e.name.clone());
    let dsb_expanded = {
        let names: Vec<String> = registry
            .iter()
            .filter(|e| e.show_in_navbar && e.expand_by_default)
            .map(|e| e.name.clone())
            .collect();
        if names.is_empty() { crate::i18n::t("admin.dsb_none") } else { names.join(", ") }
    };
    // The home panel's one board: the candidate
    // (home_board_id — the named tree, else Bookmarks),
    // unless its Show-in-buttonboard switch is off, in
    // which case the panel shows no board at all. Mirrors
    // prepare_bb in apps/buttonboard.
    let dsb_home_board = registry
        .iter()
        .find(|e| e.id == dsb.home_board_id() && e.show_in_buttonboard)
        .map(|e| e.name.clone())
        .unwrap_or_else(|| crate::i18n::t("admin.dsb_none"));
    layout::shell(
        &st,
        &v,
        Shell { title: &manage_title, current: "/admin/tree", search_index: None, async_css: false, frame_page: false },
        html! {
            main.wide {
                div.panel-head {
                    h1 { (crate::i18n::tf("admin.manage_heading", &[("title", &site.site_title)])) }
                    span.actions {
                        // v0.0.14: the "＋ Top-level item" and
                        // "＋ Add user" shortcut buttons that used to
                        // live here are GONE (Lock: they duplicate
                        // the buttons inside the tree and Users
                        // sections below).
                        a.btn href="/admin/history" { (crate::i18n::t("admin.history_backups_heading")) }
                        a.btn href="/" { (crate::i18n::t("admin.back_home_link")) }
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
                nav.manage-nav aria-label=(crate::i18n::t("admin.on_this_page_aria")) {
                    span.manage-nav-label { (crate::i18n::t("admin.on_this_page")) }
                    a href="#manage-site" data-manage-nav="manage-site" { (crate::i18n::t("admin.site_settings")) }
                    a href="#manage-pages" data-manage-nav="manage-pages" { (crate::i18n::t("admin.pages_sections")) }
                    a href="#manage-tree" data-manage-nav="manage-tree" { (crate::i18n::t("admin.nav_trees")) }
                    a href="#manage-tags" data-manage-nav="manage-tags" { (crate::i18n::t("tags.manage_heading")) }
                    a href="#manage-users" data-manage-nav="manage-users" { (crate::i18n::t("admin.nav_users")) }
                    @if v.is_admin() {
                        a href="#manage-disk" data-manage-nav="manage-disk" { (crate::i18n::t("admin.nav_disk_usage")) }
                    }
                    a href="#manage-help" data-manage-nav="manage-help" { (crate::i18n::t("admin.nav_shortcuts")) }
                    // v0.0.56 (item 7): Backup moved to the bottom,
                    // directly above Reset — the nav follows the
                    // new section order, and the label is now
                    // "History & Backups". The section id is
                    // unchanged, so #manage-backup anchors keep
                    // working.
                    @if v.is_admin() {
                        a href="#manage-backup" data-manage-nav="manage-backup" { (crate::i18n::t("admin.nav_history_backups")) }
                        a href="/sync" { (crate::i18n::t("sync.nav")) }
                        a href="#manage-reset" data-manage-nav="manage-reset" { (crate::i18n::t("admin.nav_reset")) }
                    }
                    span #manage-search-wrap class="manage-search-wrap manage-search-collapsed" {
                        button #manage-search-toggle type="button" class="manage-search-toggle" title=(crate::i18n::t("admin.search_manage")) aria-label=(crate::i18n::t("admin.search_manage")) aria-expanded="false" { (layout::icon("search")) }
                        input #manage-search type="search" placeholder=(crate::i18n::t("admin.search_manage_placeholder")) aria-label=(crate::i18n::t("admin.search_manage")) autocomplete="off" spellcheck="false";
                        span.manage-search-hint { (crate::i18n::t("admin.esc_clears")) }
                    }
                }
                // v0.0.70: DEFAULT_SITE_BOARD, admin-only and
                // read-only, BELOW the floating subnav (it sat
                // above it in v0.0.69, which looked wrong) and
                // formatted as a normal Manage section block —
                // panel-head heading + p.muted paragraphs, the
                // same shape as the "Two tree lists feed the
                // navbar and the search…" intro text below.
                // Content: is the env override set, which tree
                // is this copy's effective default, what starts
                // open/closed, which single board the home page
                // shows, and where it came from. A name that
                // matches no tree (or a matched tree hidden by
                // its visibility switches) is a warning state,
                // not a silent no-op.
                @if v.is_admin() {
                    div.default-site-board-section data-default-site-board-state=(dsb_state) {
                        div.panel-head {
                            h2 { (crate::i18n::t("admin.dsb_heading")) }
                        }
                        p.muted {
                            @match (&dsb.env_name, &dsb.matched) {
                                (None, _) => { (crate::i18n::t("admin.dsb_unset")) }
                                (Some(env), None) => { (crate::i18n::tf("admin.dsb_unmatched", &[("env", env)])) }
                                (Some(env), Some((_, name))) => { (crate::i18n::tf("admin.dsb_matched", &[("env", env), ("name", name)])) }
                            }
                        }
                        p.muted {
                            @if let Some(name) = &dsb_nav_only {
                                (crate::i18n::tf("admin.dsb_effective_nav_exclusive", &[("name", name)]))
                            } @else {
                                (crate::i18n::tf("admin.dsb_effective_nav", &[("list", &dsb_expanded)]))
                            }
                            " "
                            (crate::i18n::tf("admin.dsb_effective_bb", &[("name", &dsb_home_board)]))
                        }
                        @if let Some(e) = dsb_entry {
                            @if !e.show_in_navbar {
                                p.muted { (crate::i18n::tf("admin.dsb_hidden_nav", &[("name", &e.name)])) }
                            }
                            @if !e.show_in_buttonboard {
                                p.muted { (crate::i18n::tf("admin.dsb_hidden_bb", &[("name", &e.name)])) }
                            }
                            @if e.admin_only {
                                p.muted { (crate::i18n::tf("admin.dsb_admin_only", &[("name", &e.name)])) }
                            }
                        }
                        p.muted { (crate::i18n::t("admin.dsb_readonly")) }
                    }
                }
                @if q.renamed.as_deref() == Some("1") {
                    div.banner { strong { (crate::i18n::t("admin.banner_site_renamed")) } (crate::i18n::t("admin.banner_site_renamed_text")) }
                }
                @if let Some(n) = &q.cleaned {
                    div.banner { strong { (crate::i18n::t("admin.banner_cleanup")) } (crate::i18n::tf("admin.banner_cleaned_text", &[("n", n)])) }
                }
                @if q.restored.as_deref() == Some("1") {
                    div.banner { strong { (crate::i18n::t("admin.banner_restored")) } (crate::i18n::t("admin.banner_restored_text_manage")) }
                }
                @if let Some(name) = &q.backed_up {
                    div.banner { strong { (crate::i18n::t("admin.banner_backup_created")) } " — " code { (name) } (crate::i18n::t("admin.banner_backed_up_on")) a href="/admin/history" { "/admin/history" } (crate::i18n::t("admin.banner_backed_up_end")) }
                }
                @if let Some(e) = &q.restore_error {
                    div.banner.error { strong { (crate::i18n::t("admin.restore_failed")) } (e) (crate::i18n::t("admin.nothing_changed")) }
                }
                @if q.reset.as_deref() == Some("seed") {
                    div.banner { strong { (crate::i18n::t("admin.banner_reset_seed")) } (crate::i18n::t("admin.banner_reset_seed_text")) a href="/admin/history" { (crate::i18n::t("admin.history")) } (crate::i18n::t("admin.banner_to_undo")) }
                }
                @if q.reset.as_deref() == Some("erase") {
                    div.banner { strong { (crate::i18n::t("admin.banner_reset_erase")) } (crate::i18n::t("admin.banner_reset_erase_text")) a href="/admin/history" { (crate::i18n::t("admin.history")) } (crate::i18n::t("admin.banner_to_undo")) }
                }
                @if q.reset.as_deref() == Some("empty") {
                    div.banner { strong { (crate::i18n::t("admin.banner_reset_empty")) } (crate::i18n::t("admin.banner_reset_empty_text")) a href="/admin/history" { (crate::i18n::t("admin.history")) } (crate::i18n::t("admin.banner_to_undo")) }
                }
                @if let Some(msg) = &q.sync_msg {
                    div.banner { strong { (crate::i18n::t("sync.heading")) } " — " (msg) }
                }
                @if let Some(msg) = &q.sync_error {
                    div.banner.error { strong { (crate::i18n::t("sync.heading")) } " — " (msg) }
                }
                @if let Some(msg) = &q.storage_msg {
                    div.banner { strong { (crate::i18n::t("admin.storage_legend")) } " — " (msg) }
                }
                @if let Some(msg) = &q.storage_error {
                    div.banner.error { strong { (crate::i18n::t("admin.storage_legend")) } " — " (msg) }
                }
                @if let Some(e) = err { div.banner.error { strong { (crate::i18n::t("admin.json_error_on_disk")) } (e) } }
                p.muted {
                    (crate::i18n::t("admin.intro_p1"))
                }
                p.muted {
                    (crate::i18n::t("admin.intro_p2"))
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
                        h2 { (crate::i18n::t("admin.site_settings")) }
                    }
                    @if v.is_admin() {
                        p.muted {
                            (crate::i18n::t("admin.site_settings_note"))
                        }
                        // v0.0.6 §3: this form submits via fetch
                        // (manage.ts), not a plain POST — a validation
                        // failure shows inline in #manage-site-form-error
                        // instead of an error page, and the page never
                        // navigates away on failure. `data-manage-fetch`
                        // marks it for that handler, `data-manage-dirty`
                        // for the floating Save / Revert bar (§4).
                        form.stack id="manage-site-form" method="post" action="/admin/site" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.site_settings")) data-manage-dirty="1" {
                            label { (crate::i18n::t("admin.site_title_label")) input name="site_title" required maxlength="80" value=(site.site_title); }
                            div.site-favicon-setting {
                                label { (crate::i18n::t("admin.favicon_label")) }
                                input type="hidden" id="site-favicon-url" name="favicon_url" value=(site.favicon_url);
                                div.site-favicon-row {
                                    img #site-favicon-preview src=(site.favicon_url) alt=(crate::i18n::t("admin.favicon_preview_alt")) width="40" height="40";
                                    span #site-favicon-name.muted {
                                        @if site.favicon_url == "/static/favicon.png" { (crate::i18n::t("admin.favicon_default")) }
                                        @else if site.favicon_url == "/static/favicon.ico" { (crate::i18n::t("admin.favicon_ico")) }
                                        @else if site.favicon_url.starts_with("/uploads/") { (crate::i18n::t("admin.favicon_custom_upload")) }
                                        @else if let Some(name) = site.favicon_url.rsplit('/').next() { (name.trim_end_matches(".svg")) }
                                        @else { (site.favicon_url.as_str()) }
                                    }
                                    label.btn for="site-favicon-upload" { (crate::i18n::t("admin.upload_image")) }
                                    input #site-favicon-upload type="file" accept=".ico,.png,.jpg,.jpeg,.gif,.webp" hidden;
                                    button.btn type="button" id="site-favicon-reset" title=(crate::i18n::t("admin.favicon_reset_title")) { (crate::i18n::t("admin.reset_default")) }
                                }
                                // v0.0.20: visual icon grid (same style as the tree editor
                                // icon picker) instead of a text-only <select>.
                                label { (crate::i18n::t("admin.pick_builtin_icon"))
                                    input id="site-favicon-filter" type="search" placeholder=(crate::i18n::t("admin.filter_icons")) autocomplete="off";
                                }
                                div.icon-picker-grid id="site-favicon-grid" role="listbox" aria-label=(crate::i18n::t("admin.builtin_icons_aria")) {
                                    button.icon-picker-item type="button" data-favicon="/static/favicon.png"
                                        class=(if site.favicon_url == "/static/favicon.png" { "icon-picker-item selected" } else { "icon-picker-item" })
                                        title=(crate::i18n::t("admin.favicon_default")) {
                                        img src="/static/favicon.png" alt="" width="20" height="20";
                                        span { (crate::i18n::t("admin.icon_default_label")) }
                                    }
                                    // v0.0.34: the ICO stays pickable (same
                                    // drawing, BMP/DIB-encoded) for anyone
                                    // who prefers it — the v21->v22 step
                                    // only rewrites the stored default.
                                    button.icon-picker-item type="button" data-favicon="/static/favicon.ico"
                                        class=(if site.favicon_url == "/static/favicon.ico" { "icon-picker-item selected" } else { "icon-picker-item" })
                                        title=(crate::i18n::t("admin.favicon_ico")) {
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
                                p.muted { (crate::i18n::t("admin.favicon_help")) }
                                p id="site-favicon-status" class="muted" aria-live="polite" {}
                            }
                            label { (crate::i18n::t("admin.search_placeholder_label")) input name="search_placeholder" required maxlength="120" value=(site.search_placeholder); }
                            label { (crate::i18n::t("admin.prev_searches_label")) input type="number" name="search_history_limit" min="0" max="50" value=(site.search_history_limit); }
                            // v0.0.5 §2: the flyout close grace, in
                            // seconds (the stored value is ms —
                            // `SiteConfig.flyout_close_delay_ms`,
                            // default 600). app.ts reads it from the
                            // served page and uses it for the
                            // hover-close timer in both nav modes.
                            label { (crate::i18n::t("admin.flyout_label")) input type="number" name="flyout_close_delay_secs" min="0" max="2" step="0.1" value=(format!("{:.1}", site.flyout_close_delay_ms as f64 / 1000.0)); }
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
                                span.nav-position-label { (crate::i18n::t("admin.nav_position")) }
                                div.nav-cards role="radiogroup" aria-label=(crate::i18n::t("admin.nav_position")) {
                                    label.nav-card {
                                        input type="radio" name="navbar_position" value="top" checked[site.navbar_position != "left"];
                                        span.nav-card-body {
                                            strong { (crate::i18n::t("admin.pos_top")) }
                                            span { (crate::i18n::t("admin.pos_top_desc")) }
                                        }
                                    }
                                    label.nav-card {
                                        input type="radio" name="navbar_position" value="left" checked[site.navbar_position == "left"];
                                        span.nav-card-body {
                                            strong { (crate::i18n::t("admin.pos_left")) }
                                            span { (crate::i18n::t("admin.pos_left_desc")) }
                                        }
                                    }
                                }
                                p.muted { (crate::i18n::t("admin.nav_position_note")) }
                            }
                            // v0.0.15: the position can differ once a
                            // user logs in (Lock's convenience case:
                            // left for visitors, top when logged in).
                            // "Same as visitors" is the default and
                            // keeps the one-position behaviour.
                            div.nav-position {
                                span.nav-position-label { (crate::i18n::t("admin.nav_position_user")) }
                                div.nav-cards role="radiogroup" aria-label=(crate::i18n::t("admin.nav_position_user_aria")) {
                                    label.nav-card {
                                        input type="radio" name="navbar_position_user" value="" checked[site.navbar_position_user.is_empty()];
                                        span.nav-card-body {
                                            strong { (crate::i18n::t("admin.pos_same")) }
                                            span { (crate::i18n::t("admin.pos_same_desc")) }
                                        }
                                    }
                                    label.nav-card {
                                        input type="radio" name="navbar_position_user" value="top" checked[site.navbar_position_user == "top"];
                                        span.nav-card-body {
                                            strong { (crate::i18n::t("admin.pos_top")) }
                                            span { (crate::i18n::t("admin.pos_top_user_desc")) }
                                        }
                                    }
                                    label.nav-card {
                                        input type="radio" name="navbar_position_user" value="left" checked[site.navbar_position_user == "left"];
                                        span.nav-card-body {
                                            strong { (crate::i18n::t("admin.pos_left")) }
                                            span { (crate::i18n::t("admin.pos_left_user_desc")) }
                                        }
                                    }
                                }
                                p.muted { (crate::i18n::t("admin.nav_position_user_note")) }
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
                                legend { (crate::i18n::t("admin.search_matches_legend")) }
                                label.inline { input type="checkbox" name="search_match_label" checked[site.search_match_label]; (crate::i18n::t("admin.search_match_label_text")) }
                                label.inline { input type="checkbox" name="search_match_url" checked[site.search_match_url]; (crate::i18n::t("admin.search_match_url_text")) }
                                label.inline { input type="checkbox" name="search_match_tags" checked[site.search_match_tags]; (crate::i18n::t("admin.search_match_tags_text")) }
                                p.muted { (crate::i18n::t("admin.search_match_note")) }
                            }
                            // v0.0.39: the old per-login-state scope
                            // selects ("Bookmarks only" /
                            // "Administrative only" / "Both lists")
                            // are GONE. They could hide the public
                            // trees from the people who should find
                            // them — and the "administrative" choice
                            // for visitors leaked the admin tree
                            // into the logged-out index. Search now
                            // simply follows the navbar (see
                            // pages::search_visibility); the stored
                            // settings remain in the data file for
                            // compatibility but decide nothing.
                            fieldset {
                                legend { (crate::i18n::t("admin.search_searches_legend")) }
                                p {
                                    strong { (crate::i18n::t("admin.search_follows_strong")) }
                                    (crate::i18n::t("admin.search_follows_text"))
                                }
                                ul {
                                    li { (crate::i18n::t("admin.search_follows_li1")) }
                                    li { (crate::i18n::t("admin.search_follows_li2")) }
                                }
                                label.inline { input type="checkbox" name="search_scope_toggle" value="1" checked[site.search_scope_toggle]; (crate::i18n::t("admin.search_scope_toggle_text")) }
                                label.inline { input type="checkbox" name="show_search_scope_label" value="1" checked[site.show_search_scope_label]; (crate::i18n::t("admin.search_scope_label_text")) }
                            }
                            // v0.0.27 §7: "Open full Board by
                            // default". Site settings, not Pages &
                            // sections: Pages & sections answers
                            // v0.0.45: the old "Open full Board by
                            // default" checkbox is RETIRED — the
                            // home-page Button Board section now
                            // ALWAYS renders the full boards grouped
                            // per tree (there is no summary view to
                            // default to). The stored
                            // `buttonboard_open_full_default` field
                            // stays in SiteConfig for serde compat
                            // with old files/backups but is no longer
                            // written by this form.
                            // v0.0.67 (item 3): the two autosort
                            // MASTER switches. A tree displays
                            // sorted in a place only when that
                            // place's master AND the tree's own
                            // switch (rename modal / Trees table)
                            // are on. URLs first, then folders,
                            // each by title, every level; display
                            // only — manual order is never
                            // rewritten, so off restores it.
                            fieldset {
                                legend { (crate::i18n::t("admin.autosort_legend")) }
                                label.inline { input type="checkbox" name="autosort_navbar" value="1" checked[site.autosort_navbar]; (crate::i18n::t("admin.autosort_navbar_text")) }
                                label.inline { input type="checkbox" name="autosort" value="1" checked[site.autosort]; (crate::i18n::t("admin.autosort_buttonboard_text")) }
                                p.muted { (crate::i18n::t("admin.autosort_note")) }
                            }
                            // v0.0.67 (item 1): main hostname for
                            // the home link on short hostnames.
                            fieldset {
                                legend { (crate::i18n::t("admin.main_host_legend")) }
                                // v0.0.77: AD4_MAIN_HOST shown
                                // read-only when set on this
                                // copy. The input below still
                                // holds the SYNCED Manage value
                                // (that is what other copies
                                // use, and what saving this
                                // form writes); the env value
                                // wins only for this copy's
                                // appearance — v0.0.78: its
                                // navbar site title as well as
                                // its home link — and is never
                                // stored in the dataset or
                                // synced. The Site title field
                                // above likewise keeps the
                                // synced value.
                                @if let Some(env_host) = &st.cfg.main_host {
                                    @if crate::model::canonical_home_url(env_host).is_some() {
                                        p.muted data-main-host-env=(env_host.as_str()) {
                                            (crate::i18n::tf("admin.main_host_env_override", &[("host", env_host.as_str())]))
                                        }
                                    } @else {
                                        p.muted data-main-host-env-invalid=(env_host.as_str()) {
                                            (crate::i18n::tf("admin.main_host_env_invalid", &[("host", env_host.as_str())]))
                                        }
                                    }
                                }
                                label { (crate::i18n::t("admin.main_host_label")) input name="canonical_host" maxlength="120" placeholder="admindash4" value=(site.canonical_host); }
                                p.muted { (crate::i18n::t("admin.main_host_note")) }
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
                                legend { (crate::i18n::t("admin.ad_tools_legend")) }
                                label.inline { input type="checkbox" name="ad_tools_enabled" value="1" checked[st.ad.get().ad_tools_enabled]; (crate::i18n::t("admin.ad_tools_enable")) }
                                p.muted { (crate::i18n::t("admin.ad_tools_note")) }
                            }
                            // v0.0.66: the Enable Sync toggle, the
                            // AD/DNS master-switch pattern applied
                            // to sync. The flag itself is the ONE
                            // `enabled` in data/sync/config.json
                            // (sync.rs set_enabled) — not a dataset
                            // field — so it can never disagree
                            // with the Sync page, and it never
                            // syncs to another copy. Off by
                            // default; while off, /sync is greyed
                            // in the navbar and its fields are
                            // grey and unclickable.
                            fieldset {
                                legend { (crate::i18n::t("admin.sync_tools_legend")) }
                                label.inline { input type="checkbox" name="sync_enabled" value="1" checked[st.sync.config().enabled]; (crate::i18n::t("admin.sync_tools_enable")) }
                                p.muted { (crate::i18n::t("admin.sync_tools_note")) }
                                p { a href="/sync" { (crate::i18n::t("sync.heading")) " →" } }
                            }
                            p class="manage-form-error" id="manage-site-form-error" role="alert" hidden {}
                            div.actions {
                                span.actions-right {
                                    button.btn.primary type="submit" { (crate::i18n::t("admin.save_site_settings")) }
                                }
                            }
                        }
                        // v0.0.66: storage mode switch. Its own
                        // form (not part of the site form above):
                        // switching is a deliberate, confirmed
                        // act with its own safety backup, not a
                        // field that rides along with a site
                        // save. manage.ts asks the confirm.
                        form.stack method="post" action="/admin/storage/switch" data-storage-switch="1" {
                            fieldset {
                                legend { (crate::i18n::t("admin.storage_legend")) }
                                p.muted {
                                    (crate::i18n::tf("admin.storage_current", &[
                                        ("mode", storage_mode.as_str()),
                                        ("json", &storage_json_size.map(|n| n.to_string()).unwrap_or_else(|| "-".into())),
                                        ("sqlite", &storage_sqlite_size.map(|n| n.to_string()).unwrap_or_else(|| "-".into())),
                                        ("updated", storage_sqlite_updated.as_deref().unwrap_or("-")),
                                    ]))
                                }
                                label.inline {
                                    input type="radio" name="mode" value="json" checked[storage_mode == crate::store::StorageMode::Json];
                                    (crate::i18n::t("admin.storage_json"))
                                }
                                label.inline {
                                    input type="radio" name="mode" value="sqlite" checked[storage_mode == crate::store::StorageMode::Sqlite];
                                    (crate::i18n::t("admin.storage_sqlite"))
                                }
                                p.muted { (crate::i18n::t("admin.storage_note")) }
                                div.actions {
                                    span.actions-right {
                                        button.btn.primary type="submit" { (crate::i18n::t("admin.storage_switch")) }
                                    }
                                }
                            }
                        }
                    } @else {
                        p.muted { (crate::i18n::t("admin.site_name_admin_only")) }
                    }
                    // v0.0.6 §1: ONE "Theme" section — the two old
                    // sections ("Default theme for new visitors" in
                    // the site form above, and "Your theme (this
                    // browser)") are merged here. One picker does
                    // both jobs at once — v0.0.57 (item 5): picking
                    // a theme asks "are you sure you want to change
                    // theme" in the shared confirm modal, and the
                    // pick only applies when it is SAVED through
                    // the floating Save bar (manage.ts §1: the
                    // browser half POSTs /prefs/theme, the admin's
                    // site-default half POSTs /admin/theme, and the
                    // reload applies the new theme). Editors get
                    // the browser half only, and the paragraph below
                    // says so.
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
                            h2 { (crate::i18n::t("admin.theme_heading")) }
                        }
                        @if v.is_admin() {
                            p.muted {
                                (crate::i18n::t("admin.theme_note_admin_1")) code { "T" } (crate::i18n::t("admin.theme_note_admin_2"))
                            }
                            label.inline { input type="checkbox" name="allow_saved_theme" form="manage-site-form" checked[site.allow_saved_theme]; (crate::i18n::t("admin.allow_saved_theme_text")) }
                        } @else {
                            p.muted {
                                (crate::i18n::t("admin.theme_note_editor_1")) code { "T" } (crate::i18n::t("admin.theme_note_editor_2"))
                            }
                        }
                        // v0.0.57 (item 5): the picker is a
                        // dirty-tracked Manage field now
                        // (`data-manage-dirty`): picking a theme
                        // asks the shared confirm modal first and
                        // only applies when the floating Save bar
                        // (or the per-section save) saves it — see
                        // manage.ts §1. Before this it applied the
                        // moment it changed (app.ts setTheme +
                        // POST /admin/theme), with no prompt and no
                        // save step. The inline onchange stays as
                        // the no-JS fallback (app.ts removes it when
                        // it runs); without JS the form still posts
                        // and applies at once.
                        form #theme-form class="theme-picker" method="post" action="/prefs/theme" data-admin=(theme_admin) data-save-default="/admin/theme" data-manage-dirty="1" data-manage-label=(crate::i18n::t("admin.theme_heading")) {
                            label for="theme-picker" class="sr-only" { (crate::i18n::t("admin.theme_heading")) }
                            select #theme-picker name="theme" onchange="this.form.submit()" {
                                // v0.0.6 §1: the picker gains a
                                // "System" entry (v3.10 §2 had removed
                                // it) — it is the way back to
                                // OS-following, and the value an admin
                                // picks to save "system" as the site
                                // default. app.ts setTheme("system")
                                // already clears the saved choice.
                                option value="system" selected[theme_is_system] { (crate::i18n::t("admin.theme_system")) }
                                @for t in THEMES {
                                    option value=(t) selected[theme_selected == Some(t)] { (layout::theme_label(t)) }
                                }
                            }
                            input type="hidden" name="next" value="/admin/tree";
                            noscript { button.btn.small type="submit" { (crate::i18n::t("admin.apply")) } }
                            p class="manage-form-error" id="theme-form-error" role="alert" hidden {}
                        }
                    }
                }
                section.manage-section id="manage-pages" {
                    // Pages & sections (v0.0.3 §8b, v0.0.5;
                    // v0.0.45 redesign): the old "Applications"
                    // and "Page sections" sections merged into ONE
                    // table with ONE Save. Each row carries ONE
                    // 2x2 visibility grid over the app's
                    // `visibility` object (`apps[].visibility` in
                    // the single JSON file — see model.rs
                    // `AppVisibility`): rows are the PLACE
                    // (Homepage / Navbar), columns the AUDIENCE
                    // (Logged out / Logged in). The grid markup
                    // comes from `visibility_grid` below — the
                    // SAME helper renders the navbar eye modal's
                    // control, so the two can never drift.
                    //   * ALL FOUR OFF is OFF: the route 404s for
                    //     everyone and the app contributes nothing
                    //     to search. GRAYING (v0.0.49): admins see
                    //     a navbar row GRAYED exactly when BOTH
                    //     logged-out boxes are off — see
                    //     `AppVisibility::grayed`.
                    //   * Otherwise the route serves a viewer when
                    //     it is reachable FOR THEM: each box serves
                    //     only its own place + login state — so
                    //     RemoteShell, on for logged-in users only,
                    //     404s for anonymous visitors by URL too,
                    //     not just in the nav.
                    // One POST (POST /admin/apps, see update_apps
                    // below) saves every grid.
                    div.panel-head { h2 { (crate::i18n::t("admin.pages_sections")) } }
                    @if v.is_admin() {
                        p.muted {
                            (crate::i18n::t("admin.pages_intro"))
                        }
                        // v0.0.6 §3: fetch submit (manage.ts) — see
                        // the site form above. `data-manage-dirty`
                        // puts this table under the floating Save /
                        // Revert bar (§4).
                        form.stack id="manage-apps-form" method="post" action="/admin/apps" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.pages_sections")) data-manage-dirty="1" {
                            input type="hidden" name="app_order" id="manage-apps-order" value="";
                            p.muted { (crate::i18n::t("admin.pages_drag_note")) }
                            table.history {
                                tr { th { "" } th { (crate::i18n::t("admin.th_page")) } th { (crate::i18n::t("admin.th_kind")) } th { (crate::i18n::t("admin.th_route")) } th { (crate::i18n::t("admin.th_visibility")) } th { (crate::i18n::t("admin.th_what")) } }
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
                                        "copypasta" => crate::i18n::t("admin.app_desc_copypasta"),
                                        "remoteshell" => crate::i18n::t("admin.app_desc_remoteshell"),
                                        "board" => crate::i18n::t("admin.app_desc_board"),
                                        "widgets" => crate::i18n::t("admin.app_desc_widgets"),
                                        "kanban" => crate::i18n::t("admin.app_desc_kanban"),
                                        "links" => crate::i18n::t("admin.app_desc_links"),
                                        "buttonboard" => crate::i18n::t("admin.app_desc_buttonboard"),
                                        // v0.0.30: the cleaner has its own description now
                                        // (it used to fall through to the generic line).
                                        // All three boxes are off by default — check one
                                        // to show it. The boxes are DISABLED while the
                                        // master flag is off (see below): the page
                                        // cannot exist then, so a checked box would be
                                        // a lie — turn on “Active Directory / DNS tools”
                                        // in Site settings first.
                                        "dns-dhcp-cleaner" => crate::i18n::t("admin.app_desc_cleaner"),
                                        // v0.0.67 (item 2): Sync's boxes
                                        // only show/hide the navbar
                                        // entry; /sync is admin-only
                                        // whatever they say.
                                        "sync" => crate::i18n::t("admin.app_desc_sync"),
                                        _ => crate::i18n::t("admin.app_desc_generic"),
                                    };
                                    @let kind = match a.id.as_str() {
                                        "board" | "widgets" | "links" | "buttonboard" | "dns-dhcp-cleaner" => crate::i18n::t("admin.app_kind_section"),
                                        _ => crate::i18n::t("admin.app_kind_page"),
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
                                    // v0.0.49: the Manage list applies the
                                    // same graying rule as the navbar —
                                    // the ONE shared helper
                                    // (`AppVisibility::grayed`): a row is
                                    // grayed (.app-row-off) exactly when
                                    // BOTH logged-out boxes are off; the
                                    // logged-in boxes no longer matter.
                                    tr data-app-row=(a.id) class=(if a.visibility.grayed() { "app-row-off" } else { "" }) {
                                        td { span.app-drag title=(crate::i18n::t("admin.app_drag_title")) { (crate::layout::icon("grip-vertical")) } }
                                        td { strong { (a.name) } }
                                        td { (kind) }
                                        td { code { (crate::layout::app_route(&a)) } }
                                        td {
                                            (visibility_grid(&format!("vis_{}_", a.id), a.visibility, master_off, &a.name))
                                        }
                                        td {
                                            (desc)
                                            @if master_off {
                                                p.muted { strong { (crate::i18n::t("admin.master_off_strong")) } (crate::i18n::t("admin.master_off_text_table")) }
                                            }
                                        }
                                    }
                                }
                            }
                            p class="manage-form-error" id="manage-apps-form-error" role="alert" hidden {}
                            div.actions {
                                span.actions-right {
                                    button.btn.primary type="submit" { (crate::i18n::t("admin.save_pages_sections")) }
                                }
                            }
                        }
                        // v0.0.73 (item 2): role ACL — one row per
                        // webapp, one checkbox per group. Ticked =
                        // read/write, unticked = read only. The
                        // admin column is ticked and disabled:
                        // admins are always read/write everywhere,
                        // so this table can never lock every admin
                        // out. Saved by POST /admin/access into the
                        // `access` section; enforcement is the
                        // acl_guard middleware in main.rs.
                        h3 { (crate::i18n::t("admin.access_heading")) }
                        p.muted { (crate::i18n::t("admin.access_intro")) }
                        form.stack id="manage-access-form" method="post" action="/admin/access" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.access_heading")) data-manage-dirty="1" {
                            table.history {
                                tr {
                                    th { (crate::i18n::t("admin.th_page")) }
                                    th { (crate::i18n::t("admin.access_group_admin")) }
                                    th { (crate::i18n::t("admin.access_group_power")) }
                                    th { (crate::i18n::t("admin.access_group_none")) }
                                }
                                @for (app_id, label_key) in ACCESS_APPS {
                                    @let access_now = st.access.get();
                                    tr data-access-row=(app_id) {
                                        td { strong { (crate::i18n::t(label_key)) } }
                                        td {
                                            input type="checkbox" name=(format!("access_admin_{app_id}")) checked disabled
                                                aria-label=(crate::i18n::tf("admin.access_cell_aria", &[("app", &crate::i18n::t(label_key)), ("group", "admin")]));
                                            span.muted { (crate::i18n::t("admin.access_read_write")) }
                                        }
                                        td {
                                            input type="hidden" name=(format!("access_power_{app_id}_present")) value="1";
                                            input type="checkbox" name=(format!("access_power_{app_id}")) value="1" checked[access_now.can_write(Group::Power, app_id)]
                                                aria-label=(crate::i18n::tf("admin.access_cell_aria", &[("app", &crate::i18n::t(label_key)), ("group", "power user")]));
                                            span.muted { @if access_now.can_write(Group::Power, app_id) { (crate::i18n::t("admin.access_read_write")) } @else { (crate::i18n::t("admin.access_read_only")) } }
                                        }
                                        td {
                                            input type="hidden" name=(format!("access_none_{app_id}_present")) value="1";
                                            input type="checkbox" name=(format!("access_none_{app_id}")) value="1" checked[access_now.can_write(Group::None, app_id)]
                                                aria-label=(crate::i18n::tf("admin.access_cell_aria", &[("app", &crate::i18n::t(label_key)), ("group", "none")]));
                                            span.muted { @if access_now.can_write(Group::None, app_id) { (crate::i18n::t("admin.access_read_write")) } @else { (crate::i18n::t("admin.access_read_only")) } }
                                        }
                                    }
                                }
                            }
                            p.muted { (crate::i18n::t("admin.access_note")) }
                            div.actions {
                                span.actions-right {
                                    button.btn.primary type="submit" { (crate::i18n::t("admin.access_save")) }
                                }
                            }
                        }
                    } @else {
                        p.muted { (crate::i18n::t("admin.pages_admin_only")) }
                    }
                }
                // v0.0.58 (item 3): the whole Trees section is the
                // flash target for a whole-tree delete — the section
                // holds exactly the selected tree's editor, so the
                // red wash covers the tree being deleted.
                section.manage-section id="manage-tree" data-tree-flash=(sel.reg_id()) {
                    div.panel-head {
                        h2 { (crate::i18n::t("admin.bookmark_trees")) }
                    }
                    // v0.0.55 (item 5): "Expanded by default" —
                    // one checkbox per tree (registry trees plus
                    // the viewer's own My Bookmarks list), saved
                    // by POST /admin/trees/expand-defaults.
                    // Admin-only: this is a site setting, like the
                    // rename/clone controls below. Each row carries
                    // a hidden `<name>_present` marker (the
                    // login-only checkbox's trick) so an unticked
                    // box still submits — without it, unchecking
                    // a tree would silently keep it open.
                    // Top-nav mode is untouched: these details
                    // only render in the left navbar (layout.rs).
                    @if v.is_admin() {
                        // v0.0.56 (item 10): this form is dirty-
                        // tracked now — before this it had no
                        // data-manage-dirty / data-manage-fetch,
                        // so ticking a box never raised the
                        // floating Save bar at all.
                        form.stack method="post" action="/admin/trees/expand-defaults" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.expand_default_heading")) data-manage-dirty="1" {
                            h3 { (crate::i18n::t("admin.expand_default_heading")) }
                            p.muted { (crate::i18n::t("admin.expand_default_intro")) }
                            // v0.0.63 (item 2): two display-switch
                            // columns join the table, LEFT of
                            // "Expanded by default": Show in
                            // navbar, then Show in buttonboard.
                            // A tree with BOTH off is greyed
                            // (.tree-row-off, the disabled-webapp
                            // treatment) — the :has() rule in
                            // app.css greys it live as the boxes
                            // are ticked, before Save.
                            table.history {
                                tr { th { (crate::i18n::t("admin.expand_default_col_tree")) } th { (crate::i18n::t("admin.tree_col_navbar")) } th { (crate::i18n::t("admin.tree_col_buttonboard")) } th { (crate::i18n::t("admin.tree_col_autosort")) } th { (crate::i18n::t("admin.expand_default_col_expand")) } }
                                @for e in &registry {
                                    tr.tree-vis-row {
                                        td { (e.name) }
                                        td {
                                            input type="hidden" name=(format!("show_navbar_{}_present", e.id)) value="1";
                                            input.show-navbar type="checkbox" name=(format!("show_navbar_{}", e.id)) value="1" checked[e.show_in_navbar];
                                        }
                                        td {
                                            input type="hidden" name=(format!("show_buttonboard_{}_present", e.id)) value="1";
                                            input.show-buttonboard type="checkbox" name=(format!("show_buttonboard_{}", e.id)) value="1" checked[e.show_in_buttonboard];
                                        }
                                        td {
                                            input type="hidden" name=(format!("autosort_{}_present", e.id)) value="1";
                                            input type="checkbox" name=(format!("autosort_{}", e.id)) value="1" checked[e.autosort];
                                        }
                                        td {
                                            input type="hidden" name=(format!("expand_{}_present", e.id)) value="1";
                                            input type="checkbox" name=(format!("expand_{}", e.id)) value="1" checked[e.expand_by_default];
                                        }
                                    }
                                }
                                @let my_show = crate::bookmarks::default_list_show(&st.bookmarks.get(), v.name().unwrap_or(""));
                                tr.tree-vis-row {
                                    td { (crate::bookmarks::default_list_name(&st.bookmarks.get(), v.name().unwrap_or(""))) }
                                    td {
                                        input type="hidden" name="show_navbar_my-bookmarks_present" value="1";
                                        input.show-navbar type="checkbox" name="show_navbar_my-bookmarks" value="1" checked[my_show.0];
                                    }
                                    td {
                                        input type="hidden" name="show_buttonboard_my-bookmarks_present" value="1";
                                        input.show-buttonboard type="checkbox" name="show_buttonboard_my-bookmarks" value="1" checked[my_show.1];
                                    }
                                    td {
                                        input type="hidden" name="autosort_my-bookmarks_present" value="1";
                                        input type="checkbox" name="autosort_my-bookmarks" value="1" checked[(crate::bookmarks::default_list_autosort(&st.bookmarks.get(), v.name().unwrap_or("")))];
                                    }
                                    td {
                                        input type="hidden" name="expand_my-bookmarks_present" value="1";
                                        input type="checkbox" name="expand_my-bookmarks" value="1" checked[(crate::bookmarks::default_list_expand(&st.bookmarks.get(), v.name().unwrap_or("")))];
                                    }
                                }
                            }
                            button.btn.small.primary type="submit" { (crate::i18n::t("admin.expand_default_save")) }
                        }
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
                    div.tree-switch role="tablist" aria-label=(crate::i18n::t("admin.choose_tree_aria")) {
                        @for e in &registry {
                            @let esel = if e.id == model::TREE_ADMIN_ID { TreeSel::Administrative } else if e.id == model::TREE_BOOKMARKS_ID { TreeSel::Bookmarks } else { TreeSel::Clone(e.id.clone()) };
                            a.tree-switch-tab.admin[e.id == model::TREE_ADMIN_ID].active[!show_my && sel == esel] href=(format!("/admin/tree{}#manage-tree", esel.q())) role="tab" aria-selected=(!show_my && sel == esel) { (crate::i18n::tf("admin.tree_tab", &[("name", &e.name)])) }
                        }
                        a.tree-switch-tab.active[show_my] href="/admin/tree?tree=my#manage-tree" role="tab" aria-selected=(show_my) { (crate::i18n::t("admin.my_bookmarks_tree")) }
                    }
                    @if show_my {
                        p.muted {
                            (crate::i18n::t("admin.editing_my_1")) strong { "My Bookmarks" } (crate::i18n::t("admin.editing_my_2"))
                        }
                        (crate::bookmarks::manage_tree_section(&st, &v))
                        (cleanup_filter_form("my", "/admin/tree?tree=my#manage-tree", &cq, &ctag, filtering))
                        // v0.0.56 (item 6): the as-you-type filter
                        // swaps THIS region (manage.ts fetches the
                        // page and takes #manage-tree-list from it)
                        // — empty when no filter is active.
                        div id="manage-tree-list" {
                            @if filtering {
                                (cleanup_results(&st, &v, "my", &cq, &ctag))
                            }
                        }
                    } @else {
                        p.muted {
                            @if sel == TreeSel::Administrative {
                                (crate::i18n::t("admin.editing_the")) strong { (sel_name.clone()) } (crate::i18n::t("admin.editing_admin_suffix"))
                            } @else {
                                (crate::i18n::t("admin.editing_the")) strong { (sel_name.clone()) } (crate::i18n::t("admin.editing_public_suffix"))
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
                                // v0.0.57 (item 3): ONE button group
                                // — + New Tree, Rename tree, Clone
                                // tree and (clones only) Delete tree
                                // are four `btn small` buttons in one
                                // row, the same location and styling
                                // as + New Tree. The rename/clone
                                // inline forms and the Delete hover
                                // flyout are gone (v0.0.56 items 5/10
                                // had them scattered down the
                                // section): Rename and Clone open the
                                // SAME modals the navbar headers use
                                // (GET /admin/trees/{id}/rename and
                                // .../clone — no ?from=nav here, so
                                // the POST returns to Manage), with
                                // the item-1 live duplicate check in
                                // their name fields. Delete asks the
                                // shared confirm modal first (the
                                // same hx-on--confirm pattern as the
                                // per-item deletes) and the handler
                                // answers HX-Redirect + Undo toast,
                                // so the page reloads on the
                                // Bookmarks tab after. The modals'
                                // own dirty guard asks "Close without
                                // saving?" on outside-click with
                                // unsaved text, like every modal.
                                button.btn.small type="button" hx-get="/admin/trees/new" hx-target="#modal-body" { (crate::i18n::t("admin.new_tree_button")) }
                                button.btn.small type="button" hx-get=(format!("/admin/trees/{}/rename", sel.reg_id())) hx-target="#modal-body" { (crate::i18n::t("admin.rename_tree")) }
                                button.btn.small type="button" hx-get=(format!("/admin/trees/{}/clone", sel.reg_id())) hx-target="#modal-body" { (crate::i18n::t("admin.clone_tree")) }
                                // v0.0.73 (item 1): export this tree
                                // as a zip download / import a tree
                                // zip over it or as a new tree.
                                a.btn.small href=(format!("/admin/trees/{}/export", sel.reg_id())) download title=(crate::i18n::tf("admin.export_tree_title", &[("name", &sel_name)])) { (layout::icon("download")) (crate::i18n::t("admin.export_tree")) }
                                button.btn.small type="button" hx-get=(format!("/admin/trees/{}/import-form", sel.reg_id())) hx-target="#modal-body" title=(crate::i18n::t("admin.import_tree_title")) { (layout::icon("upload")) (crate::i18n::t("admin.import_tree")) }
                                @if !sel.is_builtin() {
                                    button.btn.small.danger type="button"
                                        hx-post=(format!("/admin/trees/{}/delete", sel.reg_id()))
                                        hx-on--confirm=[Some(ask_then_issue_flash(&crate::i18n::t("admin.delete_tree_q"), &crate::i18n::tf("admin.delete_tree_confirm", &[("name", &sel_name)]), Some(&sel.reg_id())))]
                                        title=(crate::i18n::t("admin.delete_tree_title")) { (crate::i18n::t("admin.delete_tree")) }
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
                        // v0.0.56 (item 6): the as-you-type filter
                        // swaps THIS region (manage.ts fetches the
                        // page and takes #manage-tree-list from it)
                        // — the full tree when no filter is active,
                        // the flat matches while filtering.
                        div id="manage-tree-list" {
                            @if !v.can_write("navbar") {
                                // v0.0.73: read-only navbar group —
                                // no edit affordances at all (the
                                // acl_guard refuses the POSTs too).
                                p.muted { (crate::i18n::t("admin.tree_read_only_note")) }
                                ul.tree {
                                    @for n in &tree { li { div.row { span.title { (n.title) } } } }
                                }
                            } @else if filtering {
                                (cleanup_results(&st, &v, q.tree.as_deref().unwrap_or(""), &cq, &ctag))
                            } @else {
                                (tree_markup(&tree, &sel))
                            }
                        }
                    }
                }
                // v0.0.51 (item 5): Tags — the shared Tag Editor
                // per tree, plus one site-wide editor. The
                // buttons open the app.ts modal scoped to that
                // tree (or all trees); renames there are
                // undoable and described in History like every
                // other edit.
                section.manage-section id="manage-tags" {
                    div.panel-head {
                        h2 { (crate::i18n::t("tags.manage_heading")) }
                    }
                    p.muted { (crate::i18n::t("tags.manage_intro")) }
                    div.tags-manage-list {
                        div.tags-manage-row {
                            span.tags-manage-name { (crate::i18n::t("tags.scope_all")) }
                            button.btn.small type="button" data-tag-editor data-tag-scope="all" { (layout::icon("tag")) (crate::i18n::t("tags.title_all")) }
                        }
                        @for e in &registry {
                            div.tags-manage-row {
                                span.tags-manage-name { (e.name) }
                                button.btn.small type="button" data-tag-editor data-tag-scope=(format!("tree:{}", e.id)) data-tag-label=(e.name) { (layout::icon("tag")) (crate::i18n::tf("tags.title_in", &[("name", &e.name)])) }
                            }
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
                        div.panel-head { h2 { (crate::i18n::t("admin.nav_users")) } }
                        p.muted { (crate::i18n::t("admin.users_admin_only")) }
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
                        div.panel-head { h2 { (crate::i18n::t("admin.nav_disk_usage")) } }
                        p.muted {
                            (crate::i18n::t("admin.disk_intro"))
                        }
                        div hx-get="/admin/disk" hx-trigger="load" hx-swap="innerHTML" {
                            p.muted { (crate::i18n::t("admin.disk_loading")) }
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
                    div.panel-head { h2 { (crate::i18n::t("admin.nav_shortcuts")) } }
                    p.muted {
                        (crate::i18n::t("admin.help_intro_1")) code { "?" } (crate::i18n::t("admin.help_intro_2")) a href="/help" { "/help" } (crate::i18n::t("admin.help_intro_3"))
                    }
                    (layout::shortcuts_table(&model::effective_shortcuts(&site.shortcuts)))
                    @if v.is_admin() {
                        p.muted {
                            (crate::i18n::t("admin.help_admin_note"))
                        }
                        table.history {
                            tr { th { (crate::i18n::t("admin.sc_key")) } th { (crate::i18n::t("admin.sc_action")) } th { (crate::i18n::t("admin.sc_label")) } th { (crate::i18n::t("admin.sc_on")) } th { "" } th { "" } }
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
                                        form id=(form_id) method="post" action=(format!("/admin/shortcuts/{}", s.id)) data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.sc_label_shortcut")) data-manage-dirty="1" {
                                            button.btn.small.primary type="submit" { (crate::i18n::t("admin.save")) }
                                            span class="manage-form-error" role="alert" hidden {}
                                        }
                                    }
                                    td {
                                        form method="post" action=(format!("/admin/shortcuts/{}/delete", s.id)) data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.sc_label_shortcut")) data-manage-ok=(crate::i18n::t("admin.sc_deleted_ok")) {
                                            button.btn.small.danger type="submit" title=(crate::i18n::tf("admin.delete_shortcut_title", &[("key", &s.key)])) { (crate::i18n::t("admin.delete")) }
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
                        form.stack id="shortcut-add-form" method="post" action="/admin/shortcuts" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.sc_new_label")) data-manage-dirty="1" {
                            h3 { (crate::i18n::t("admin.add_shortcut")) }
                            div.row {
                                label { (crate::i18n::t("admin.sc_key")) input name="key" size="10" placeholder="e.g. G" required; }
                                label { (crate::i18n::t("admin.sc_action"))
                                    select name="action" {
                                        @for (a, alabel) in model::SHORTCUT_ACTIONS {
                                            option value=(a) { (alabel) }
                                        }
                                    }
                                }
                                label { (crate::i18n::t("admin.sc_label_field")) input name="label" size="40"; }
                                label.inline { input type="checkbox" name="enabled" checked; (crate::i18n::t("admin.sc_on_text")) }
                            }
                            p class="manage-form-error" id="shortcut-add-error" role="alert" hidden {}
                            div.actions { span.actions-right { button.btn.primary type="submit" { (crate::i18n::t("admin.add_shortcut")) } } }
                        }
                        form method="post" action="/admin/shortcuts/reset" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.sc_label_shortcuts")) data-manage-ok=(crate::i18n::t("admin.sc_reset_ok")) {
                            div.actions { span.actions-right {
                                button.btn type="submit" title=(crate::i18n::t("admin.sc_reset_title")) { (crate::i18n::t("admin.reset_to_defaults")) }
                            } }
                        }
                    } @else {
                        p.muted { (crate::i18n::t("admin.shortcuts_admin_only")) }
                    }
                    p.muted {
                        (crate::i18n::t("admin.help_copypasta_1")) code { "c" } (crate::i18n::t("admin.help_copypasta_2"))
                    }
                }
                section.manage-section id="manage-backup" {
                    // ---- Backup (v3.2 §9, v3.3 §6, admin-only) ---------
                    // v0.0.56 (item 7): moved to the bottom, directly
                    // above Reset, and renamed "History & Backups".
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
                        div.panel-head { h2 { (crate::i18n::t("admin.nav_history_backups")) } }
                        p.muted {
                            (crate::i18n::t("admin.backup_intro"))
                        }
                        div.actions {
                            // div (not span) for the group: it holds a
                            // <form> (Backup now), and a form is flow
                            // content that cannot live inside a <span>.
                            div.actions-right {
                                a.btn.primary href="/admin/backup/download" { (crate::i18n::t("admin.download_backup")) }
                                // v0.0.50 (item 3+4): History and
                                // Backups are one page now — the
                                // history button Figa asked for
                                // beside these actions, and the
                                // backups button lands on the same
                                // page's Backups section.
                                a.btn href="/admin/history" { (crate::i18n::t("admin.view_all_history")) }
                                a.btn href="/admin/history#backups" { (crate::i18n::t("admin.view_all_backups")) }
                                // v0.0.6 §3: fetch submit (manage.ts)
                                // instead of a plain POST — on success
                                // it navigates to the redirect target
                                // (?backed_up=<folder> banner), on
                                // failure it shows the error inline and
                                // stays on the page. No confirm needed —
                                // making a backup changes nothing.
                                form method="post" action="/admin/backups/now" data-manage-fetch="1" data-manage-label=(crate::i18n::t("admin.backup_now")) data-manage-navigate="1" {
                                    button.btn type="submit" title=(crate::i18n::t("admin.backup_now_title")) { (crate::i18n::t("admin.backup_now")) }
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
                            label { (crate::i18n::t("admin.restore_from_label"))
                                input type="file" name="backup" accept=".zip" required;
                            }
                            div.actions {
                                span.actions-right {
                                    button.btn.danger type="submit" { (crate::i18n::t("admin.restore_from_button")) }
                                }
                            }
                            p.muted { (crate::i18n::t("admin.restore_zip_note")) }
                        }
                    }
                }
                // v0.0.66: the Sync section that lived here in
                // v0.0.65 is its own page now (/sync, sync.rs).
                // Manage keeps only the Enable Sync toggle and
                // the storage switch, both in Site settings.

                section.manage-section id="manage-reset" {
                    // ---- Resets (v0.0.29 item 6, admin-only; v0.0.37:
                    // THREE buttons, moved to the very END of the
                    // Manage page, each behind a DOUBLE confirm) ----
                    // Three plain POST forms (like the backup restore
                    // above): each asks the shared confirm modal TWICE
                    // — the delegated submit handler in app.ts
                    // (form[data-ask-reset-*]) — and each redirects
                    // back here with ?reset=… (banner), which reloads
                    // the whole page from the new data, so the trees
                    // above can never show the pre-reset state. The
                    // buttons are .danger: all three destroy data
                    // (undoable only from the backup taken first).
                    @if v.is_admin() {
                        div.panel-head { h2 { (crate::i18n::t("admin.nav_reset")) } }
                        p.muted {
                            (crate::i18n::t("admin.reset_intro"))
                        }
                        p.muted {
                            (crate::i18n::tf("admin.reset_counts", &[("a", &reset_counts.0.to_string()), ("b", &reset_counts.1.to_string()), ("c", &reset_counts.2.to_string())]))
                        }
                        div.actions {
                            div.actions-right {
                                form method="post" action="/admin/reset/seed" data-ask-reset-seed="1" {
                                    button.btn.danger type="submit" title=(crate::i18n::t("admin.reset_seed_title")) { (crate::i18n::t("admin.reset_seed_button")) }
                                }
                                form method="post" action="/admin/reset/erase-examples" data-ask-reset-erase="1" {
                                    button.btn.danger type="submit" title=(crate::i18n::t("admin.reset_erase_title")) { (crate::i18n::t("admin.reset_erase_button")) }
                                }
                                form method="post" action="/admin/reset/empty-trees" data-ask-reset-empty="1" {
                                    button.btn.danger type="submit" title=(crate::i18n::t("admin.reset_empty_title")) { (crate::i18n::t("admin.reset_empty_button")) }
                                }
                            }
                        }
                        p.muted {
                            (crate::i18n::t("admin.reset_seed_text"))
                        }
                        p.muted {
                            (crate::i18n::t("admin.reset_erase_text"))
                        }
                        p.muted {
                            (crate::i18n::t("admin.reset_empty_text"))
                        }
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
                    button #manage-floating-save type="button" class="btn primary" title=(crate::i18n::t("admin.floating_save_title")) { (layout::icon("save")) (crate::i18n::t("admin.save_with_space")) }
                    button #manage-floating-revert type="button" class="btn" title=(crate::i18n::t("admin.floating_revert_title")) { (layout::icon("undo-2")) (crate::i18n::t("admin.revert_with_space")) }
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
    /// v0.0.37: navbar "+" on a LINK — insert the new node directly
    /// after this sibling (same parent). Hidden form field written
    /// by `node_form` from the `?after=` query.
    after: Option<String>,
    kind: Option<String>,
    title: String,
    url: Option<String>,
    new_window: Option<String>,
    /// v0.0.52 (item 6): the "Open in iframe" checkbox
    /// (present = ticked). Only a URL item can carry it —
    /// `apply` stores it only when the save produced a
    /// link-kind node with a URL, and the kind invariant
    /// clears it otherwise.
    open_in_iframe: Option<String>,
    in_navbar: Option<String>,
    in_cards: Option<String>,
    tags: Option<String>,
    keywords: Option<String>,
    comments: Option<String>,
    secret: Option<String>,
    widget_id: Option<String>,
    /// Optional Lucide icon name for the sidebar (v3.1 §6).
    icon: Option<String>,
    /// v0.0.49 (item 7): the icon picker's manual-pick signal —
    /// the hidden `icon_manual` field the shared picker renders
    /// (layout.rs `icon_picker_kind`): "1" = the user
    /// deliberately picked/uploaded/cleared an icon in this
    /// modal session (the submitted icon wins); "0" = the
    /// picker was never touched (the server applies the kind
    /// default via `Node::apply_kind_icon_invariant`); absent
    /// (a hand-posted form) is treated as manual, so a
    /// submitted icon is never silently defaulted away.
    icon_manual: Option<String>,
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
    /// v0.0.50 (item 2): the form's validation rules, checked
    /// BEFORE any mutation (and, in the edit handler, before the
    /// undo stash): a title is always required, and a URL item
    /// MUST carry a URL. Before this, kind=link with an empty
    /// URL stored a Link node with `url: None` — which IS a
    /// folder in this model (v0.0.44) — so "add url01 as a URL,
    /// forget to type the URL" silently created a folder
    /// (Figa's repro). Kind now comes from the submitted Type,
    /// full stop: Type=URL with no URL is a 400, never a folder.
    fn validate(&self) -> anyhow::Result<()> {
        if self.title.trim().is_empty() {
            anyhow::bail!(crate::i18n::t("bookmarks.title_required"));
        }
        let url_type = !matches!(
            self.kind.as_deref(),
            Some("folder") | Some("divider") | Some("js")
        );
        if url_type && self.url.as_deref().unwrap_or("").trim().is_empty() {
            anyhow::bail!(crate::i18n::t("admin.url_required"));
        }
        Ok(())
    }

    fn apply(&self, n: &mut Node) -> anyhow::Result<()> {
        self.validate()?;
        let title = self.title.trim();
        n.title = title.to_string();
        n.kind = match self.kind.as_deref() {
            Some("divider") => NodeKind::Divider,
            Some("js") => NodeKind::Js,
            _ => NodeKind::Link,
        };
        // v0.0.44 (Fix 7): the form's "Folder" choice is a Link
        // node with NO url — the same model My Bookmarks uses.
        // Choosing Folder discards any typed URL.
        let folder = self.kind.as_deref() == Some("folder");
        let url = self.url.as_deref().unwrap_or("").trim();
        n.url = (!url.is_empty() && n.kind == NodeKind::Link && !folder).then(|| url.to_string());
        n.new_window = self.new_window.is_some();
        // v0.0.52 (item 6): iframe mode only ever lands on a
        // URL item (the invariant below re-checks); `new_window`
        // keeps its stored value — iframe mode takes precedence
        // at render time, so unticking it later restores the
        // previous tab behaviour.
        n.open_in_iframe = self.open_in_iframe.is_some();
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
        // v0.0.49 (item 7): the shared kind/icon invariant —
        // folder ⟹ no URL, and (only when the picker carried no
        // manual pick) folder ⟹ the "folder" icon, URL ⟹ no
        // icon. See `Node::apply_kind_icon_invariant`.
        let manual_icon = self.icon_manual.as_deref() != Some("0");
        n.apply_kind_icon_invariant(folder, manual_icon);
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

fn node_form(action: &str, n: Option<&Node>, parent: Option<&str>, widgets: &[Widget], tree_q: &str, new_expired: bool, placement: Option<&str>, after: Option<&str>, kind_default: Option<&str>, dup_titles: &str, dup_urls: &str, next_divider: &str) -> Markup {
    let blank = Node::new("");
    let x = n.unwrap_or(&blank);
    let editing = n.is_some();
    // v0.0.44 (Fix 7): the Type select speaks plainly — "Folder"
    // and "URL". An EDIT shows Folder for a link-kind node with
    // no URL (that IS a folder in this model) and URL otherwise;
    // a CREATE preselects the caller's level-based default
    // (Folder at a tree's top level, URL inside a folder).
    let (sel_folder, sel_link) = if editing {
        (
            x.kind == NodeKind::Link && x.url.is_none(),
            x.kind == NodeKind::Link && x.url.is_some(),
        )
    } else {
        let f = kind_default == Some("folder");
        (f, !f)
    };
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
        // v0.0.50 (item 2): data-node-form marks this as THE
        // node editor for app.ts's URL-required validation +
        // URL-row kind sync (the My Bookmarks editor carries the
        // same mark; one delegated handler covers both).
        // v0.0.72: data-next-divider is the tree's next free
        // hidden divider name (model::next_divider_title) —
        // app.ts prefills it, greyed, when a CREATE form's Type
        // is switched to Divider. On an EDIT, data-edit-kind
        // stamps the item's current Type word and
        // data-child-count its direct children, so app.ts can
        // warn before Save changes the type (item 2) and name
        // the real impact; a create carries neither stamp, so
        // it never warns.
        form.stack hx-post=(action) hx-target="#modal-body" hx-swap="none" data-ctrl-enter-submit data-node-form="1"
            data-next-divider=(next_divider)
            data-edit-kind=[editing.then_some(model::node_form_kind(x))]
            data-child-count=[editing.then_some(x.children.len().to_string())]
            data-widget-id=[editing.then_some(x.widget_id.as_deref()).flatten()]
            data-has-js-code=[(editing && !(x.html.is_empty() && x.css.is_empty() && x.js.is_empty())).then_some("1")] {
            h2 { @if editing { (crate::i18n::t("admin.form_edit_item")) } @else { (crate::i18n::t("admin.form_add_item")) } }
            // v3.8 §5: show when this item last changed (only for an
            // existing item with a stamp — old items load with "" until
            // they are next edited).
            @if editing && !x.updated_at.is_empty() {
                p.muted { (crate::i18n::tf("admin.last_changed", &[("time", &model::short_time(&x.updated_at))])) }
            }
            @if let Some(p) = parent { input type="hidden" name="parent" value=(p); }
            @if let Some(a) = after { input type="hidden" name="after" value=(a); }
            // v0.0.37: the navbar "+" states its placement in plain
            // text, so the user knows where the new item will land.
            @if !editing {
                @if let Some(note) = placement { p.muted data-placement-note { (note) } }
            }
            label { (crate::i18n::t("admin.type_label"))
                select name="kind" {
                    option value="folder" selected[sel_folder] { (crate::i18n::t("admin.type_folder")) }
                    option value="link" selected[sel_link] { (crate::i18n::t("admin.type_url")) }
                    option value="divider" selected[x.kind == NodeKind::Divider] { (crate::i18n::t("admin.type_divider")) }
                    option value="js" selected[x.kind == NodeKind::Js] { (crate::i18n::t("admin.type_js")) }
                }
            }
            // v0.0.56 (item 1): the title is unique among its
            // siblings, and so is the URL value — the live check
            // (app.ts `data-dup-titles` / `data-dup-urls`) flags a
            // duplicate in red as you type.
            // v0.0.72 (item 1): a DIVIDERnn title on a divider
            // is a hidden name (plain line, no label) — it
            // renders grey here too, so the form says the same
            // thing the navbar will. app.ts keeps the class in
            // step as the Type/title change, prefills the next
            // free name on a create switched to Divider, and
            // selects it all on focus so typing replaces it.
            label { (crate::i18n::t("admin.title_label")) input.divider-placeholder[x.kind == NodeKind::Divider && model::is_divider_placeholder(&x.title)] name="title" required autofocus data-dup-titles=(dup_titles) value=(x.title); }
            p.muted data-divider-hint hidden[x.kind != NodeKind::Divider] { (crate::i18n::t("admin.divider_name_hint")) }
            // v0.0.50 (item 2): the URL row follows the Type —
            // hidden (and its input disabled by app.ts) for a
            // Folder, which never carries a URL; marked
            // aria-required for a URL item, whose save is refused
            // without one (app.ts validates before the request,
            // NodeForm::validate re-checks on the server). The
            // error line below is the inline message app.ts
            // unhides on a blocked submit. No native `required`:
            // the browser's bubble would replace the app's own
            // message (the v0.0.31 lesson).
            label data-url-row hidden[sel_folder] { (crate::i18n::t("admin.url_label_full")) input name="url" data-dup-urls=(dup_urls) value=(x.url.as_deref().unwrap_or("")) placeholder="https://proxmox.lab.local:8006" aria-required=[if sel_link { Some("true") } else { None }]; }
            p.error data-url-error hidden { (crate::i18n::t("admin.url_required")) }
            // v0.0.52 (item 6): "Open in iframe" — URL items
            // only. The row follows the Type exactly like the
            // URL row (app.ts syncNodeFormUrlRow shows it only
            // for Type=URL; the server invariant clears the
            // flag on anything else). Sits directly under the
            // URL it modifies.
            div.checks data-iframe-row hidden[!sel_link] {
                label.inline { input type="checkbox" name="open_in_iframe" checked[x.open_in_iframe]; (crate::i18n::t("admin.open_iframe_text")) }
                span.muted { (crate::i18n::t("admin.open_iframe_hint")) }
            }
            // v0.0.30 §1 — field order (Lock's ask): Comments and
            // Secret sit up here, directly under the URL, and the
            // Launch-widget field sits BELOW the icon picker
            // (with the "Available widgets" list, which belongs to
            // it). Full order: Type, Title, URL, Comments,
            // Secret, Hashtags (v0.0.53), Icon picker, Launch
            // widget, … — the fields Lock edits most are no
            // longer buried at the bottom of the form, below the
            // JavaScript fields.
            label { (crate::i18n::t("admin.comments_label")) textarea name="comments" rows="2" { (x.comments) } }
            label { (crate::i18n::t("admin.secret_label")) input.secret-input name="secret" value=(x.secret); }
            // v0.0.53 (item 3): Hashtags moved ABOVE the icon
            // picker (Figa: "Its good to see hash tags early
            // on") — it used to sit far below, after the
            // checkboxes and the New! flag. Field order now:
            // Type, Title, URL, Comments, Secret, Hashtags,
            // Icon picker, Launch widget, … (the My Bookmarks
            // editor already had hashtags above its picker).
            label { (crate::i18n::t("admin.hashtags_label"))
                input name="tags"
                    value=(x.tags.iter().map(|t| if t.starts_with('#') { t.clone() } else { format!("#{t}") }).collect::<Vec<_>>().join(" "))
                    placeholder="#hash1 #hashtag2"
                    title=(crate::i18n::t("admin.hashtag_title"));
                span.muted style="display:block;margin-top:.25rem;font-size:.85em" {
                    (crate::i18n::t("admin.hashtags_examples"))
                }
            }
            // Icon picker (v3.4 §1, shared with user bookmarks since
            // v3.9 §3): see layout::icon_picker_kind. v0.0.45 — the
            // create default follows the Type: a FOLDER create
            // starts with the folder icon selected; a URL create
            // starts with NO icon. (This replaces the v3.14 §6
            // question-mark default for top-level items.)
            // v0.0.49 (item 7): the picker is kind-linked on
            // create AND edit forms at every entry point —
            // switching the Type select in the open modal moves
            // the picker selection until the user picks an icon
            // manually (the picker's `icon_manual` hidden field
            // tells the server which happened; see
            // `Node::apply_kind_icon_invariant`).
            (layout::icon_picker_kind(x.icon.as_deref().or(if !editing && kind_default == Some("folder") { Some("folder") } else { None }), x.custom_icon.as_deref(), !editing))
            // v0.0.30 §1: the Launch-widget field lives here, below
            // the icon picker (it used to sit above it, directly
            // under the URL, with Comments/Secret far below).
            label { (crate::i18n::t("admin.widget_label"))
                input name="widget_id" list="widget-ids" value=(x.widget_id.as_deref().unwrap_or("")) placeholder="e.g. clock001";
            }
            @if !widgets.is_empty() {
                p.muted { (crate::i18n::t("admin.available_widgets")) @for w in widgets { code { (w.id) } " (" (w.title) ") " } }
            }
            div.checks {
                label.inline { input type="checkbox" name="in_navbar" checked[x.in_navbar]; (crate::i18n::t("admin.in_navbar_text")) }
                label.inline { input type="checkbox" name="in_cards" checked[x.in_cards]; (crate::i18n::t("admin.in_cards_text")) }
                label.inline { input type="checkbox" name="new_window" checked[x.new_window]; (crate::i18n::t("admin.open_new_tab_text")) }
            }
            // v0.0.27 §10 — the MANUAL "New!" flag. Ticking this
            // box (and only this box) marks the item "new" for the
            // chosen duration; editing the URL or anything else
            // never sets it. While live, a tiny "new" badge shows
            // on the item in the navbar and on the ButtonBoard,
            // and the Manage list. When the time runs out the badge
            // disappears and this box comes back unticked.
            div.checks.new-flag {
                label.inline { input type="checkbox" name="is_new" checked[x.is_new_active()]; (crate::i18n::t("admin.mark_new_text")) }
                label.inline { (crate::i18n::t("admin.for_text"))
                    select name="new_duration_hours" {
                        @for (hours, label) in model::Node::NEW_DURATIONS {
                            option value=(hours) selected[x.new_duration_valid() == hours] { (label) }
                        }
                    }
                }
                @if let Some(until) = x.new_until_label() {
                    span.muted { (crate::i18n::tf("admin.new_until", &[("until", &until)])) }
                } @else if editing && (x.is_new || new_expired) {
                    // `new_expired` is set by edit_form when it just
                    // cleared an expired flag on load (see there) —
                    // without it the clear would erase the evidence
                    // and this branch could never fire.
                    span.muted { (crate::i18n::t("admin.new_expired_note")) }
                }
            }
            label { (crate::i18n::t("admin.keywords_label")) input name="keywords" value=(x.keywords.join(" ")); }
            // Only used when Type = JavaScript item. The code runs in an
            // UNSANDBOXED iframe in its own modal — it can fetch, post and
            // touch the page, so only paste code you have read.
            label { (crate::i18n::t("admin.js_html_label")) textarea name="html" rows="4" spellcheck="false" placeholder="<button id=\"go\">Ask the server</button> <pre id=\"out\">…</pre>" { (x.html) } }
            label { (crate::i18n::t("admin.js_css_label")) textarea name="css" rows="2" spellcheck="false" placeholder="button{padding:.4rem .8rem}" { (x.css) } }
            label { (crate::i18n::t("admin.js_js_label")) textarea name="js" rows="5" spellcheck="false" placeholder="document.getElementById('go').onclick = async () => { … }" { (x.js) } }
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
                        button.btn type="button" data-action="clone-item" data-url=(format!("/admin/nodes/{}/clone{tree_q}", x.id)) data-method="post" title=(crate::i18n::t("admin.clone_item_note")) { (layout::icon("copy")) (crate::i18n::t("admin.clone_with_space")) }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/admin/nodes/{}/delete{tree_q}", x.id)) data-method="post" title=(crate::i18n::t("admin.delete_item_title")) { (layout::icon("trash-2")) (crate::i18n::t("admin.delete_with_space")) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.save")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct NewQ {
    parent: Option<String>,
    after: Option<String>,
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
    // v0.0.37 placement text for the navbar "+": folder -> inside
    // it; link -> after it (its parent comes along in `parent`);
    // root header -> top level of the tree.
    // v0.0.44 (Fix 7): the default Type depends on the LEVEL —
    // Folder at a tree's top level (no parent), URL inside a
    // folder. The placement sentence names the defaulted type in
    // words; the dropdown can always be switched before saving.
    let kind_default = if parent.is_none() { "folder" } else { "link" };
    let type_word = if kind_default == "folder" { crate::i18n::t("admin.type_folder") } else { crate::i18n::t("admin.type_url") };
    let placement = {
        let tree = nodes_of(&st, &sel);
        let tree_name = sel.display_name(&st);
        if let Some(a) = q.after.as_deref().filter(|a| !a.is_empty()) {
            let after_title = model::find(&tree, a).map(|n| n.title.clone()).unwrap_or_default();
            Some(crate::i18n::tf("admin.placement_after", &[("title", &after_title), ("type", &type_word)]))
        } else if let Some(par) = parent.as_deref() {
            let folder_title = model::find(&tree, par).map(|n| n.title.clone()).unwrap_or_default();
            Some(crate::i18n::tf("admin.placement_inside", &[("title", &folder_title), ("type", &type_word)]))
        } else {
            Some(crate::i18n::tf("admin.placement_top", &[("tree", &tree_name), ("type", &type_word)]))
        }
    };
    // v0.0.56 (item 1): the sibling lists the live duplicate
    // check compares against (top level when no parent).
    let tree = nodes_of(&st, &sel);
    let dup_titles = crate::model::sibling_titles_json(&tree, parent.as_deref(), None);
    let dup_urls = crate::model::sibling_urls_json(&tree, parent.as_deref(), None);
    Ok(node_form(
        &format!("/admin/nodes{}", sel.q()),
        None,
        parent.as_deref(),
        &st.widgets.get().widgets,
        &sel.q(),
        false, // a brand-new item has no expired flag to explain
        placement.as_deref(),
        q.after.as_deref().filter(|a| !a.is_empty()),
        Some(kind_default),
        &dup_titles,
        &dup_urls,
        &crate::model::next_divider_title(&tree),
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
    // v0.0.56 (item 1): the sibling lists the live duplicate
    // check compares against — scoped to the node's CURRENT
    // parent, the node itself excluded.
    let parent = crate::model::parent_of(&tree, &id);
    let dup_titles = crate::model::sibling_titles_json(&tree, parent.as_deref(), Some(&id));
    let dup_urls = crate::model::sibling_urls_json(&tree, parent.as_deref(), Some(&id));
    Ok(node_form(
        &format!("/admin/nodes/{id}{}", sel.q()),
        Some(n),
        None,
        &st.widgets.get().widgets,
        &sel.q(),
        was_expired,
        None,
        None,
        None,
        &dup_titles,
        &dup_urls,
        &crate::model::next_divider_title(&tree),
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
    // v0.0.56 (item 1): sibling duplicates are refused — same
    // title or same URL under the same parent (top level when
    // no parent). The modal flags it live while typing; this
    // is the backstop. Checked BEFORE the undo stash, so a
    // rejected add leaves no orphan trash entry behind.
    {
        let tree = nodes_of(&st, &sel);
        if let Some(dup) = crate::model::find_node_dup(
            &tree,
            parent.as_deref(),
            &node.title,
            node.url.as_deref(),
            None,
            node.kind == model::NodeKind::Divider,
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
        // v0.0.72 (item 1): a divider saved with a DIVIDERnn
        // name that is already used in this tree (two add
        // forms open at once prefill the same next number)
        // is renumbered to the next free one — the save
        // still lands as a plain line, with a unique number,
        // instead of erroring or duplicating.
        if node.kind == model::NodeKind::Divider
            && crate::model::divider_placeholder_taken(&tree, &node.title, None)
        {
            node.title = crate::model::next_divider_title(&tree);
        }
    }
    let saved_title = node.title.clone();
    // v0.0.49 (item 7): the old v0.0.45 create-only safety net
    // (a created folder with no icon gets "folder") is GONE —
    // `NodeForm::apply` now enforces the full invariant on
    // create AND edit through `Node::apply_kind_icon_invariant`,
    // including respecting a deliberate manual "no icon" pick
    // on a folder, which the old net would have overridden.
    // v0.0.37: stash the new node BEFORE inserting it, as a
    // "tree-node-added" entry — the Undo toast after a "+" add
    // removes exactly this node again (trash.rs). The stash is
    // harmless for Manage adds too (the same Undo toast serves both).
    let token = crate::trash::stash(
        &st,
        "tree-node-added",
        &node.title,
        serde_json::to_value(&node)?,
        serde_json::json!({ "tree": sel.reg_id() }),
    )?;
    let after = f.after.clone().filter(|a| !a.trim().is_empty());
    update_nodes(&st, &sel, |nodes| {
        if let Some(after_id) = after.as_deref() {
            // Insert directly after the named sibling, in ITS
            // parent list (the form's parent already names it,
            // but locate is the authority).
            let path = model::locate(nodes, after_id)
                .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("admin.err_after_not_found")))?;
            let (last, parent_path) = path.split_last().unwrap();
            let mut parent_id = None;
            let mut cur: &[Node] = nodes;
            for &i in parent_path {
                match cur.get(i) {
                    Some(n) => { parent_id = Some(n.id.clone()); cur = &n.children; }
                    None => break,
                }
            }
            model::insert_at(nodes, parent_id.as_deref(), last + 1, node)
        } else {
            model::insert(nodes, parent.as_deref(), node)
        }
    })?;
    let mut headers = node_id_header(&id);
    headers.extend(crate::trash::undo_headers(&token, &saved_title));
    headers.insert("X-Ad4-Undo-Action", header::HeaderValue::from_static("add"));
    Ok((headers, fresh(&st, &sel)))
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
    // v0.0.50 (item 2): validate BEFORE the undo stash, so a
    // rejected edit (e.g. Type=URL with no URL) leaves no orphan
    // trash entry behind.
    f.validate()?;
    // v0.0.56 (item 1): same sibling-duplicate rule as create,
    // scoped to the node's CURRENT parent; the node itself is
    // excluded, so saving an unchanged title / URL passes.
    // v0.0.72 (item 1): a divider edit that lands on a
    // DIVIDERnn name another node already uses is renumbered
    // to the next free one (create's rule); keeping its own
    // number is untouched (the node itself is excluded).
    let renumber_to = {
        let tree = nodes_of(&st, &sel);
        let parent = crate::model::parent_of(&tree, &id);
        if let Some(dup) = crate::model::find_node_dup(
            &tree,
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
        (f.kind.as_deref() == Some("divider")
            && crate::model::divider_placeholder_taken(&tree, f.title.trim(), Some(&id)))
        .then(|| crate::model::next_divider_title(&tree))
    };
    // v0.0.39 undo sweep: an EDIT stashes the pre-edit node
    // (kind tree-node-edited) so the Undo toast can put the old
    // values back — before this, edits were the one tree action
    // with no undo at all.
    let old = {
        let tree = nodes_of(&st, &sel);
        model::find(&tree, &id)
            .cloned()
            .ok_or_else(|| AppError::not_found("item not found"))?
    };
    let token = crate::trash::stash(
        &st,
        "tree-node-edited",
        &old.title,
        serde_json::to_value(&old)?,
        serde_json::json!({ "tree": sel.reg_id() }),
    )?;
    update_nodes(&st, &sel, |nodes| {
        let n = model::find_mut(nodes, &id).ok_or_else(|| anyhow!("item not found"))?;
        f.apply(n)?;
        if let Some(t) = &renumber_to {
            n.title = t.clone();
        }
        Ok(())
    })?;
    let mut headers = node_id_header(&id);
    headers.extend(crate::trash::undo_headers_with_action(&token, &old.title, "edit"));
    Ok((headers, fresh(&st, &sel)))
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
    // v0.0.72 (item 1): cloning a plain-line divider suggests
    // the next free hidden name (DIVIDERnn), greyed like the
    // node editor — the copy stays a plain line with its own
    // number, never "DIVIDER03 (copy)". A labelled divider
    // keeps the "(copy)" suggestion.
    let plain_divider = node.kind == model::NodeKind::Divider
        && model::is_divider_placeholder(&node.title);
    let suggested = if plain_divider {
        model::next_divider_title(&tree)
    } else {
        model::unique_copy_title(siblings, &node.title)
    };
    let kids = node.children.len();
    // v0.0.57 (item 1): the rename field gets the live duplicate
    // check — the copy lands next to the original, so its name must
    // be unique among these siblings (the original's own title
    // counts: typing it back is a duplicate). The server refuses
    // it too (model.rs `clone_node`).
    // v0.0.72: a divider copy is exempt (v0.0.71's divider
    // title exemption), so its check list is empty.
    let dup_titles = if node.kind == model::NodeKind::Divider {
        "[]".to_string()
    } else {
        serde_json::to_string(
            &siblings
                .iter()
                .filter(|n| n.kind != model::NodeKind::Divider)
                .map(|n| n.title.as_str())
                .collect::<Vec<_>>(),
        )
        .unwrap_or_else(|_| "[]".to_string())
    };
    Ok(html! {
        form.stack hx-post=(format!("/admin/nodes/{id}/clone{}", sel.q())) hx-target="#tree" hx-swap="outerHTML" {
            h2 { (crate::i18n::tf("admin.clone_heading", &[("title", &node.title)])) }
            p.muted {
                (crate::i18n::t("admin.clone_note_start"))
                @if kids > 0 { (crate::i18n::tf("admin.clone_note_kids", &[("n", &kids.to_string())])) }
                (crate::i18n::t("admin.clone_note_end"))
            }
            label { (crate::i18n::t("admin.copy_name_label")) input.divider-placeholder[plain_divider] name="title" maxlength="200" required autofocus data-select-all data-divider-title=[(node.kind == model::NodeKind::Divider).then_some("1")] data-dup-titles=(dup_titles) value=(suggested); }
            @if node.kind == model::NodeKind::Divider {
                p.muted data-divider-hint { (crate::i18n::t("admin.divider_name_hint")) }
            }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.clone")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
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
    // v0.0.39 undo sweep: a clone now stashes too (the v0.0.38
    // report's known gap — node clone had NO undo). The stash is
    // the clone itself as a "tree-node-added" entry: undoing
    // removes exactly the copy.
    let copy = {
        let tree = nodes_of(&st, &sel);
        model::find(&tree, &new_id)
            .cloned()
            .ok_or_else(|| AppError::not_found("item not found"))?
    };
    let token = crate::trash::stash(
        &st,
        "tree-node-added",
        &copy.title,
        serde_json::to_value(&copy)?,
        serde_json::json!({ "tree": sel.reg_id() }),
    )?;
    let mut headers = node_id_header(&new_id);
    headers.extend(crate::trash::undo_headers_with_action(&token, &copy.title, "clone"));
    Ok((headers, fresh(&st, &sel)))
}

/// v0.0.40: stash a "tree-node-moved" undo for the node's
/// CURRENT location — shared by up / down / place / move_submit,
/// which all used to move nodes with no undo at all. `to_tree`
/// is where the node is ABOUT to be (the same tree for a plain
/// reorder); the restore arm puts it back at the stashed
/// parent/index in `sel`'s tree.
fn stash_node_move(
    st: &AppState,
    sel: &TreeSel,
    id: &str,
    to_tree: &str,
) -> Result<String, AppError> {
    let nodes = nodes_of(st, sel);
    let node = model::find(&nodes, id).ok_or_else(|| AppError::not_found("item not found"))?;
    let path = model::locate(&nodes, id).unwrap_or_default();
    let (parent_id, index) = match path.split_last() {
        Some((last, parent_path)) => {
            let mut pid = None;
            let mut cur: &[Node] = &nodes;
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
    Ok(crate::trash::stash(
        st,
        "tree-node-moved",
        &node.title,
        serde_json::json!({}),
        serde_json::json!({
            "node_id": id,
            "from_tree": sel.reg_id(),
            "to_tree": to_tree,
            "parent_id": parent_id,
            "index": index,
        }),
    )?)
}

async fn up(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    // v0.0.40: undoable (location stash, action "drag").
    let nodes = nodes_of(&st, &sel);
    let title = model::find(&nodes, &id).map(|n| n.title.clone()).unwrap_or_default();
    let token = stash_node_move(&st, &sel, &id, &sel.reg_id())?;
    update_nodes(&st, &sel, |nodes| model::shift(nodes, &id, -1))?;
    Ok((crate::trash::undo_headers_with_action(&token, &title, "drag"), fresh(&st, &sel)))
}

async fn down(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<TreeQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    // v0.0.40: undoable (location stash, action "drag").
    let nodes = nodes_of(&st, &sel);
    let title = model::find(&nodes, &id).map(|n| n.title.clone()).unwrap_or_default();
    let token = stash_node_move(&st, &sel, &id, &sel.reg_id())?;
    update_nodes(&st, &sel, |nodes| model::shift(nodes, &id, 1))?;
    Ok((crate::trash::undo_headers_with_action(&token, &title, "drag"), fresh(&st, &sel)))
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
            h2 { (crate::i18n::tf("admin.move_heading", &[("title", &node.title)])) }
            p.muted { (crate::i18n::t("admin.move_note")) }
            label { (crate::i18n::t("admin.move_to_label"))
                select name="dest" {
                    @for (tid, tname, folders) in &dest_trees {
                        optgroup label=(tname) {
                            option value=(format!("{tid}|")) { (crate::i18n::tf("admin.move_top_level", &[("name", &tname)])) }
                            @for (did, label) in folders { option value=(format!("{tid}|{did}")) { (label) } }
                        }
                    }
                    optgroup label="My Bookmarks" {
                        option value="my|" { (crate::i18n::t("admin.move_my_start")) @if has_children { (crate::i18n::t("admin.move_my_kids")) } (crate::i18n::t("admin.move_my_end")) }
                    }
                }
            }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.move_button")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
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
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let dest = f.dest.unwrap_or_default();
    let (dst_tree, dst_parent) = match dest.split_once('|') {
        Some((t, p)) => (t.to_string(), p.trim().to_string()),
        None => (dest.clone(), String::new()),
    };
    if dst_tree == "my" {
        // Into My Bookmarks: the node becomes a node in the
        // viewer's own DEFAULT list (per-user — it never leaks to
        // anyone else). v0.0.39: My Bookmarks are real trees now,
        // so a FOLDER moves whole, children and all — the old
        // flat-list refusal ("move its items one by one") is gone.
        // A divider has no meaning as a standalone personal item
        // and still refuses. The copy is detached with fresh ids.
        let owner = v
            .name()
            .map(|n| n.to_string())
            .ok_or_else(AppError::forbidden)?;
        let tree = nodes_of(&st, &sel);
        let node = model::find(&tree, &id)
            .cloned()
            .ok_or_else(|| AppError::not_found("item not found"))?;
        if node.kind == NodeKind::Divider {
            return Err(AppError::bad(crate::i18n::t("admin.err_divider_to_my")));
        }
        let copy = model::clone_detached(&node);
        // v0.0.40: undoable — stash the ORIGINAL site node plus
        // the copy's fresh id (kind "tree-node-to-my": undo
        // removes the My Bookmarks copy and puts the site node
        // back at its original parent/index).
        let (orig_parent_id, orig_index) = {
            let path = model::locate(&tree, &id).unwrap_or_default();
            match path.split_last() {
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
            }
        };
        let token = crate::trash::stash(
            &st,
            "tree-node-to-my",
            &node.title,
            serde_json::to_value(&node)?,
            serde_json::json!({
                "tree": sel.reg_id(),
                "parent_id": orig_parent_id,
                "index": orig_index,
                "my_user": owner,
                "my_list": "default",
                "my_node_id": copy.id,
            }),
        )?;
        let label = node.title.clone();
        update_nodes(&st, &sel, |nodes| {
            model::remove(nodes, &id)
                .map(|_| ())
                .ok_or_else(|| anyhow!("item not found"))
        })?;
        st.bookmarks.update(|file| {
            crate::bookmarks::push_node_pub(file, &owner, "", copy);
            Ok(())
        })?;
        return Ok((crate::trash::undo_headers_with_action(&token, &label, "drag"), fresh(&st, &sel)));
    }
    let dst_sel = match dst_tree.as_str() {
        "admin" => TreeSel::Administrative,
        "bookmarks" => TreeSel::Bookmarks,
        other => TreeSel::Clone(other.to_string()),
    };
    let parent = (!dst_parent.is_empty()).then_some(dst_parent.as_str());
    // v0.0.40: undoable — stash the current location before the
    // move (same-tree or cross-tree, the restore arm handles both).
    let move_label = model::find(&nodes_of(&st, &sel), &id).map(|n| n.title.clone()).unwrap_or_default();
    let move_token = stash_node_move(&st, &sel, &id, &dst_sel.reg_id())?;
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
                    anyhow::bail!(crate::i18n::t("admin.err_dest_folder"));
                }
            }
            let mut moved = moved;
            moved.updated_at = model::now_iso();
            // v0.0.73 (item 4): same cross-tree DIVIDERnn
            // renumber as the drag handler.
            let taken = model::placeholder_divider_titles(dst_nodes);
            let next_num =
                model::divider_placeholder_number(&model::next_divider_title(dst_nodes))
                    .unwrap_or(1);
            model::renumber_placeholder_dividers_taken(&mut moved, taken, next_num);
            model::insert(dst_nodes, parent, moved)
                .map_err(|e| anyhow!("{e:#}"))?;
            Ok(())
        })?;
    }
    Ok((crate::trash::undo_headers_with_action(&move_token, &move_label, "drag"), fresh(&st, &sel)))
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
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let sel = TreeSel::from_q(&q.tree);
    let parent = f.parent.filter(|p| !p.trim().is_empty());
    // v0.0.40: undoable (location stash, action "drag").
    let nodes = nodes_of(&st, &sel);
    let title = model::find(&nodes, &id).map(|n| n.title.clone()).unwrap_or_default();
    let token = stash_node_move(&st, &sel, &id, &sel.reg_id())?;
    update_nodes(&st, &sel, |nodes| {
        model::place(nodes, &id, parent.as_deref(), f.index)
    })?;
    Ok((crate::trash::undo_headers_with_action(&token, &title, "drag"), fresh(&st, &sel)))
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
    /// v0.0.37 (navbar drag): insert before this sibling id (or
    /// directly after it when `after` is true). The navbar only
    /// renders `in_navbar` rows, so a raw index computed there
    /// would count a different list than the server's — an anchor
    /// id is exact. When present, it overrides `index` (and the
    /// anchor's parent overrides `parent`).
    before: Option<String>,
    #[serde(default)]
    after: Option<bool>,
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
fn clone_title_for_drop(dst_nodes: &[Node], parent: Option<&str>, base: &str, kind: NodeKind) -> String {
    // v0.0.73 (item 4): a plain-line divider clone keeps its
    // placeholder name here — the renumber pass in the drag
    // handler gives it the next free DIVIDERnn, never
    // "DIVIDER02 (copy)" (the v0.0.72 Alt-drag hole).
    if kind == NodeKind::Divider && model::is_divider_placeholder(base) {
        return base.to_string();
    }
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
    let mut index = f.index.unwrap_or(usize::MAX);
    let mut parent = parent;
    let want_clone = f.clone.unwrap_or(false);
    // v0.0.37: resolve a navbar-drag anchor into (parent, index)
    // in post-removal coordinates (the contract `place` uses).
    if let Some(anchor) = f.before.as_deref().filter(|a| !a.is_empty()) {
        let dst_nodes_now = nodes_of(&st, &dst_sel);
        if let Some(apath) = model::locate(&dst_nodes_now, anchor) {
            let (alast, aparent_path) = apath.split_last().unwrap();
            let mut apid = None;
            let mut cur: &[Node] = &dst_nodes_now;
            for &i in aparent_path {
                match cur.get(i) {
                    Some(n) => { apid = Some(n.id.clone()); cur = &n.children; }
                    None => break,
                }
            }
            let mut idx = *alast + if f.after.unwrap_or(false) { 1 } else { 0 };
            if dst_sel == src_sel {
                if let Some(spath) = model::locate(&dst_nodes_now, &id) {
                    let (slast, sparent_path) = spath.split_last().unwrap();
                    if sparent_path == aparent_path && *slast < idx {
                        idx -= 1;
                    }
                }
            }
            parent = apid;
            index = idx;
        }
    }

    // Read the moving node first (needed for clones, and to fail
    // fast — before anything is written — when it does not exist).
    let src_tree = nodes_of(&st, &src_sel);
    let node = model::find(&src_tree, &id)
        .cloned()
        .ok_or_else(|| AppError::not_found("item not found"))?;

    // v0.0.37: stash the ORIGINAL location for the Undo toast —
    // a move stashes "tree-node-moved" (restore puts the node
    // back in its original tree/parent/slot); a clone-drag
    // stashes the future clone as "tree-node-added" once its id
    // is known (below, in the clone branches). The navbar drag
    // reads `undo_token` from the JSON answer; ButtonBoard
    // ignores the extra fields and keeps its current behaviour.
    let (orig_parent_id, orig_index) = {
        let path = model::locate(&src_tree, &id).unwrap_or_default();
        match path.split_last() {
            Some((last, parent_path)) => {
                let mut pid = None;
                let mut cur: &[Node] = &src_tree;
                for &i in parent_path {
                    match cur.get(i) {
                        Some(n) => { pid = Some(n.id.clone()); cur = &n.children; }
                        None => break,
                    }
                }
                (pid, *last)
            }
            None => (None, 0),
        }
    };
    let move_token = if want_clone {
        None
    } else {
        Some(crate::trash::stash(
            &st,
            "tree-node-moved",
            &node.title,
            serde_json::json!({}),
            serde_json::json!({
                "node_id": id,
                "from_tree": src_sel.reg_id(),
                "to_tree": dst_sel.reg_id(),
                "parent_id": orig_parent_id,
                "index": orig_index,
            }),
        )?)
    };

    if dst_sel == src_sel {
        if want_clone {
            let mut copy = model::clone_detached(&node);
            copy.title = clone_title_for_drop(&src_tree, parent.as_deref(), &copy.title, copy.kind);
            model::renumber_placeholder_dividers(&mut copy, &src_tree);
            let new_id = copy.id.clone();
            let copy_for_stash = model::clone_detached(&node);
            update_nodes(&st, &dst_sel, |nodes| {
                model::insert_at(nodes, parent.as_deref(), index, copy)
            })?;
            // v0.0.37: undo of a clone-drag removes the clone.
            let mut stash_node = copy_for_stash;
            stash_node.id = new_id.clone();
            let token = crate::trash::stash(&st, "tree-node-added", &stash_node.title, serde_json::to_value(&stash_node)?, serde_json::json!({ "tree": dst_sel.reg_id() }))?;
            return Ok(axum::Json(serde_json::json!({ "ok": true, "id": new_id, "undo_token": token, "undo_label": node.title, "undo_action": "add" })));
        }
        update_nodes(&st, &src_sel, |nodes| {
            model::place(nodes, &id, parent.as_deref(), index)
        })?;
        return Ok(axum::Json(serde_json::json!({ "ok": true, "id": id, "undo_token": move_token, "undo_label": node.title, "undo_action": "drag" })));
    }
    // Cross-tree: validate the destination BEFORE removing
    // anything, so a bad drop can never lose the node — and then
    // do the whole move in one whole-file write.
    let dst_tree = nodes_of(&st, &dst_sel);
    if let Some(pid) = parent.as_deref() {
        if model::find(&dst_tree, pid).is_none() {
            return Err(AppError::bad(crate::i18n::t("admin.err_dest_folder")));
        }
    }
    let new_id = if want_clone {
        let mut copy = model::clone_detached(&node);
        copy.title = clone_title_for_drop(&dst_tree, parent.as_deref(), &copy.title, copy.kind);
        model::renumber_placeholder_dividers(&mut copy, &dst_tree);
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
            let mut moved = model::remove(src, &id)
                .ok_or_else(|| anyhow!("item not found"))?;
            let dst = nodes_in_data(data, &dst_sel)?;
            // v0.0.73 (item 4): a cross-tree MOVE carrying a
            // DIVIDERnn into a tree that already uses that number
            // renumbers the moved placeholders, same as a clone.
            let taken = model::placeholder_divider_titles(dst);
            let next_num = model::divider_placeholder_number(&model::next_divider_title(dst))
                .unwrap_or(1);
            model::renumber_placeholder_dividers_taken(&mut moved, taken, next_num);
            model::insert_at(dst, parent.as_deref(), index, moved)
        })?;
        id.clone()
    };
    if want_clone {
        // v0.0.37: undo of a cross-tree clone-drag removes the clone.
        let mut stash_node = model::clone_detached(&node);
        stash_node.id = new_id.clone();
        let token = crate::trash::stash(&st, "tree-node-added", &stash_node.title, serde_json::to_value(&stash_node)?, serde_json::json!({ "tree": dst_sel.reg_id() }))?;
        return Ok(axum::Json(serde_json::json!({ "ok": true, "id": new_id, "undo_token": token, "undo_label": node.title, "undo_action": "add" })));
    }
    Ok(axum::Json(serde_json::json!({ "ok": true, "id": new_id, "undo_token": move_token, "undo_label": node.title, "undo_action": "drag" })))
}

/// v0.0.27 §11 — whole-tree admin. Tree rename/clone/delete are
/// admin-only (editors edit ITEMS, not the trees themselves); the
/// routes take the registry id ("bookmarks" / "admin" / a clone
/// id). Rename and clone are plain POSTs back to /admin/tree (the
/// nav reads the registry name, so the new name shows on the next
/// page load); delete answers HX-Redirect because its button is
/// an htmx post (see the tree section in `tree_page`).
/// v0.0.37: public wrappers for trash.rs — the undo of a navbar
/// "+" add / drag needs to address a tree by registry id and to
/// update its nodes, without duplicating TreeSel logic.
pub fn update_nodes_pub<R>(
    st: &AppState,
    tree_id: &str,
    f: impl FnOnce(&mut Vec<Node>) -> anyhow::Result<R>,
) -> anyhow::Result<R> {
    let sel = tree_sel_from_id(tree_id);
    update_nodes(st, &sel, f)
}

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

/// v0.0.38: the tree rename/clone forms are opened from the
/// navbar headers too (`?from=nav` on the GET, carried through
/// the POST as a hidden field). A nav-opened submit returns the
/// user to the page they were on (the Referer path) instead of
/// Manage, so the navbar they are looking at re-renders with the
/// change — no F5, no detour. Manage's own forms omit it and
/// keep their /admin/tree redirects.
#[derive(Deserialize, Default)]
struct NavFromQ {
    from: Option<String>,
}

fn from_nav(q: &NavFromQ) -> bool {
    q.from.as_deref() == Some("nav")
}

/// The path+query of the Referer header ("/" when absent or
/// unparseable) — where a nav-opened tree action returns to.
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

async fn tree_rename_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NavFromQ>,
) -> Result<Markup, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let name = sel.display_name(&st);
    let nav = from_nav(&q);
    Ok(html! {
        form.stack method="post" action=(format!("/admin/trees/{id}/rename")) {
            h2 { (crate::i18n::tf("admin.rename_tree_heading", &[("name", &name)])) }
            p.muted { (crate::i18n::t("admin.rename_tree_note")) }
            @if nav { input type="hidden" name="from" value="nav"; }
            // v0.0.41: data-select-all — the shared modal focus
            // helper in app.ts selects the whole current name
            // after focusing, so typing immediately replaces
            // it (same rename pattern as the kanban board and
            // column rename forms).
            // v0.0.57 (item 1): the live duplicate check — the
            // name must be unique across the registry, this
            // tree's own name excluded (saving it unchanged
            // passes). The server refuses it too
            // (model.rs `rename_tree_entry`).
            @let dup_titles_rename = serde_json::to_string(&registry_of(&st).iter().filter(|e| e.id != sel.reg_id()).map(|e| e.name.as_str()).collect::<Vec<_>>()).unwrap_or_else(|_| "[]".to_string());
            label { (crate::i18n::t("admin.tree_name_plain")) input name="name" maxlength="80" required autofocus data-select-all data-dup-titles=(dup_titles_rename) value=(name); }
            // v0.0.71 (item 2): edit this tree's ICON from the
            // rename modal — Lock: hovering the top-level tree
            // and clicking the pencil gave no way to edit the
            // tree icon (it could only be picked when the tree
            // was created, then never changed). The button
            // opens the shared Icon editor (layout.rs
            // icon_picker_tree — the new-tree picker's grid,
            // preselected with the current icon) INSIDE this
            // modal, so an unsaved name/autosort edit is never
            // thrown away by opening it; the icon saves with
            // the Rename submit below, and Undo restores the
            // old icon with the old name (trash.rs).
            @let tree_icon = registry_of(&st).iter().find(|e| e.id == sel.reg_id()).map(|e| e.icon_name().to_string()).unwrap_or_else(|| "bookmark".to_string());
            div.tree-icon-edit {
                button.btn type="button" data-tree-icon-toggle aria-expanded="false" aria-controls="tree-icon-editor" {
                    (layout::icon(&tree_icon)) (crate::i18n::t("admin.tree_icon_edit"))
                }
                div id="tree-icon-editor" hidden {
                    (layout::icon_picker_tree(Some(&tree_icon)))
                    p.muted { (crate::i18n::t("admin.tree_icon_note")) }
                }
            }
            // v0.0.67 (item 3): per-tree Autosort, right where
            // the hover pencil lands. The place masters in
            // Manage > Site settings must also be on.
            @let tree_autosort = registry_of(&st).iter().find(|e| e.id == sel.reg_id()).map(|e| e.autosort).unwrap_or(true);
            label.inline { input type="checkbox" name="autosort" value="1" checked[tree_autosort]; (crate::i18n::t("admin.tree_autosort_text")) }
            input type="hidden" name="autosort_present" value="1";
            p.muted { (crate::i18n::t("admin.tree_autosort_note")) }
            div.actions {
                span.actions-left {
                    // v0.0.51 (item 5): the Tag Editor for THIS
                    // tree only, bottom-left with the other
                    // tree-level actions (the shared app.ts
                    // modal, scoped to this registry id).
                    button.btn type="button" data-tag-editor data-tag-scope=(format!("tree:{}", sel.reg_id())) data-tag-label=(name) { (layout::icon("tag")) (crate::i18n::t("buttonboard.tag_editor")) }
                    // v0.0.38: a CLONED tree can be deleted from
                    // this same modal (Figa's ask: the header
                    // pencil's modal carries the delete, like a
                    // node's pencil modal does). Built-ins never
                    // get the button — they cannot be deleted,
                    // and tree_delete refuses them server-side
                    // too. The button asks the shared confirm
                    // first (ask_then_issue, the Manage pattern)
                    // and flashes the tree red first (v0.0.58
                    // item 3 — the rename modal is the navbar's
                    // delete-tree path).
                    @if !sel.is_builtin() {
                        button.btn.danger type="button"
                            hx-post=(format!("/admin/trees/{}/delete{}", sel.reg_id(), if nav { "?from=nav" } else { "" }))
                            hx-on--confirm=[Some(ask_then_issue_flash(&crate::i18n::t("admin.delete_tree_q"), &crate::i18n::tf("admin.delete_tree_confirm", &[("name", &name)]), Some(&sel.reg_id())))]
                            title=(crate::i18n::t("admin.delete_tree_title")) { (layout::icon("trash-2")) (crate::i18n::t("admin.delete_tree_with_space")) }
                    } @else {
                        // v0.0.39 (Figa's polish): a built-in tree
                        // explains why there is no Delete button,
                        // instead of silently lacking one.
                        em.muted { (crate::i18n::tf("admin.builtin_tree_no_delete", &[("name", &name)])) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.rename")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    })
}

#[derive(Deserialize)]
struct TreeNameForm {
    name: Option<String>,
    autosort: Option<String>,
    autosort_present: Option<String>,
    /// v0.0.71 (item 2): the rename modal's icon picker field.
    /// Absent (the clone form, a hand-posted rename) = keep
    /// the current icon; present-but-empty = clear it back to
    /// the built-in fallback (bookmark/shield).
    icon: Option<String>,
    /// v0.0.38: "nav" when the form was opened from a navbar
    /// header (see NavFromQ).
    from: Option<String>,
}

async fn tree_rename(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    headers: HeaderMap,
    Form(f): Form<TreeNameForm>,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let old_name = sel.display_name(&st);
    let old_autosort = registry_of(&st)
        .iter()
        .find(|e| e.id == sel.reg_id())
        .map(|e| e.autosort)
        .unwrap_or(true);
    let old_icon: Option<String> = registry_of(&st)
        .iter()
        .find(|e| e.id == sel.reg_id())
        .and_then(|e| e.icon.clone());
    let name = f.name.unwrap_or_default();
    let base = if f.from.as_deref() == Some("nav") {
        back_to(&headers)
    } else {
        format!("/admin/tree{}#manage-tree", sel.q())
    };
    // v0.0.44: the rename runs BEFORE the undo stash now, because
    // a user error (a duplicate or empty name) must NOT surface
    // as AppError's bare text page — this is a plain form post,
    // so the browser would land on the error body (Figa's
    // white-page report). Redirect back with `?error=` instead;
    // app.ts toasts it and nothing has changed.
    let autosort_present = f.autosort_present.is_some();
    let autosort_on = f.autosort.is_some();
    // v0.0.71 (item 2): the icon pick, validated like every
    // other icon write (a Lucide name shape, or empty to
    // clear). An invalid name is the same ?error= toast as a
    // duplicate tree name — nothing has changed yet.
    let icon_pick: Option<Option<String>> = match f.icon.as_deref() {
        None => None,
        Some(raw) if raw.trim().is_empty() => Some(None),
        Some(raw) if layout::valid_icon_name(raw.trim()) => {
            Some(Some(raw.trim().to_string()))
        }
        Some(_) => {
            return Ok(Redirect::to(&crate::trash::error_redirect(
                &base,
                &crate::i18n::t("admin.tree_icon_invalid"),
            ))
            .into_response());
        }
    };
    if let Err(e) = update_registry(&st, |reg| {
        model::rename_tree_entry(reg, &sel.reg_id(), &name)?;
        // v0.0.67 (item 3): the rename modal's Autosort box
        // saves with the name (only when the form carried it).
        if autosort_present {
            if let Some(e) = reg.iter_mut().find(|e| e.id == sel.reg_id()) {
                e.autosort = autosort_on;
            }
        }
        // v0.0.71 (item 2): and the icon, in the same write.
        if let Some(icon) = &icon_pick {
            if let Some(e) = reg.iter_mut().find(|e| e.id == sel.reg_id()) {
                e.icon = icon.clone();
            }
        }
        Ok(())
    }) {
        return Ok(
            Redirect::to(&crate::trash::error_redirect(&base, &format!("{e:#}")))
                .into_response(),
        );
    }
    // v0.0.39 undo sweep: a tree RENAME stashes the old name
    // (kind tree-renamed) and the redirect carries the Undo
    // toast — renames were one of the tree actions with no undo.
    let token = crate::trash::stash(
        &st,
        "tree-renamed",
        &old_name,
        serde_json::json!({ "id": sel.reg_id(), "old_name": old_name, "old_autosort": old_autosort, "old_icon": old_icon }),
        serde_json::json!({}),
    )?;
    // v0.0.40: land with the renamed tree's nav section
    // highlighted (hl=section:<registry id>).
    let target = crate::trash::with_hl(
        &crate::trash::undo_redirect_with_action(&base, &token, &old_name, "rename"),
        &format!("section:{}", sel.reg_id()),
    );
    Ok(Redirect::to(&target).into_response())
}

async fn tree_clone_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NavFromQ>,
) -> Result<Markup, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let registry = registry_of(&st);
    let name = sel.display_name(&st);
    let suggested = model::unique_tree_name(&registry, &name);
    let count = nodes_of(&st, &sel).len();
    // v0.0.57 (item 1): the live duplicate check — the name must
    // be unique across the whole registry (the source tree's own
    // name counts: typing it back is a duplicate). The server
    // refuses it too (model.rs `clone_tree_entry`).
    let dup_titles = serde_json::to_string(
        &registry.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(),
    )
    .unwrap_or_else(|_| "[]".to_string());
    Ok(html! {
        form.stack method="post" action=(format!("/admin/trees/{id}/clone")) {
            h2 { (crate::i18n::tf("admin.clone_tree_heading", &[("name", &name)])) }
            p.muted { (crate::i18n::tf("admin.clone_tree_note", &[("n", &count.to_string())])) }
            @if from_nav(&q) { input type="hidden" name="from" value="nav"; }
            label { (crate::i18n::t("admin.new_tree_name_label")) input name="name" maxlength="80" autofocus data-select-all data-dup-titles=(dup_titles) value=(suggested); }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { "Clone tree" }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    })
}

async fn tree_clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    headers: HeaderMap,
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
    // v0.0.56 (item 2/5): the clone also keeps the source
    // tree's sidebar icon (same lookup as the visibility).
    let src_icon = registry_of(&st)
        .iter()
        .find(|e| e.id == sel.reg_id())
        .and_then(|e| e.icon.clone())
        .unwrap_or_else(|| "bookmark".to_string());
    // v0.0.63 (item 2): the clone also inherits the source
    // tree's "show in navbar / buttonboard" switches.
    let src_show = registry_of(&st)
        .iter()
        .find(|e| e.id == sel.reg_id())
        .map(|e| (e.show_in_navbar, e.show_in_buttonboard, e.autosort))
        .unwrap_or((true, true, true));
    // v0.0.44: same white-page guard as tree_rename — a duplicate
    // clone name redirects back with `?error=` (a toast), never
    // AppError's bare text body.
    let new_id = match update_registry(&st, |reg| {
        model::clone_tree_entry(reg, &src_nodes, &src_name, src_admin_only, Some(&src_icon), f.name.as_deref(), src_show)
    }) {
        Ok(id) => id,
        Err(e) => {
            let base = if f.from.as_deref() == Some("nav") {
                back_to(&headers)
            } else {
                "/admin/tree#manage-tree".to_string()
            };
            return Ok(
                Redirect::to(&crate::trash::error_redirect(&base, &format!("{e:#}")))
                    .into_response(),
            );
        }
    };
    // v0.0.39 undo sweep: a tree CLONE stashes the new entry
    // (kind tree-added) so the Undo toast can remove the clone —
    // clones were another tree action with no undo.
    let entry = registry_of(&st)
        .into_iter()
        .find(|e| e.id == new_id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.tree_not_found")))?;
    let label = entry.name.clone();
    let token = crate::trash::stash(
        &st,
        "tree-added",
        &label,
        serde_json::to_value(&entry)?,
        serde_json::json!({}),
    )?;
    let base = if f.from.as_deref() == Some("nav") {
        back_to(&headers)
    } else {
        format!("/admin/tree?tree=clone:{new_id}#manage-tree")
    };
    // v0.0.40: land with the NEW tree's nav section highlighted
    // (hl=section:<new id>) — the clone renders closed, and the
    // highlight + scroll is how the user sees where it landed.
    let target = crate::trash::with_hl(
        &crate::trash::undo_redirect_with_action(&base, &token, &label, "clone"),
        &format!("section:{new_id}"),
    );
    Ok(Redirect::to(&target).into_response())
}

/// v0.0.56 (items 2/5): the "+ New Tree" modal — a brand-new,
/// empty top-level tree. The icon is REQUIRED (unlike the URL /
/// Folder node forms, which default one): the picker starts with
/// nothing selected, the client blocks the save until one is
/// picked (app.ts `form[data-new-tree-form]`), and the POST
/// refuses an empty icon as the backstop. The name is unique
/// across the registry — the live check (app.ts
/// `data-dup-titles`) flags a duplicate in red as you type, and
/// the POST refuses it too. Opened from Manage > Trees (and from
/// the navbar tree headers' Clone flow, `?from=nav` returns to the
/// page the user was on, like the rename/clone modals) — v0.0.57
/// (item 2) removed the Message Board page's "+ New Tree" button
/// that v0.0.56 had added there by mistake.
async fn tree_new_form(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<NavFromQ>,
) -> Result<Markup, AppError> {
    need_admin(&v)?;
    let registry = registry_of(&st);
    let dup_titles = serde_json::to_string(
        &registry.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(),
    )
    .unwrap_or_else(|_| "[]".to_string());
    Ok(html! {
        form.stack method="post" action="/admin/trees" data-new-tree-form {
            h2 { (crate::i18n::t("admin.new_tree_heading")) }
            @if from_nav(&q) { input type="hidden" name="from" value="nav"; }
            label { (crate::i18n::t("admin.new_tree_name_label")) input name="name" maxlength="80" required autofocus data-select-all data-dup-titles=(dup_titles); }
            // The icon picker (layout.rs `icon_picker_kind`):
            // search grid + upload, writing the Lucide name into
            // the hidden `icon` field. No default — nothing is
            // selected until the user picks one.
            p { strong { (crate::i18n::t("admin.new_tree_icon_label")) } }
            (crate::layout::icon_picker_tree(None))
            p.error data-new-tree-icon-error hidden { (crate::i18n::t("admin.new_tree_no_icon")) }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.save")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    })
}

#[derive(Deserialize)]
struct NewTreeForm {
    name: Option<String>,
    icon: Option<String>,
    from: Option<String>,
}

async fn tree_new(
    State(st): State<AppState>,
    v: Viewer,
    headers: HeaderMap,
    Form(f): Form<NewTreeForm>,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let name = f.name.as_deref().unwrap_or("");
    let icon = f.icon.as_deref().unwrap_or("");
    // v0.0.44: the same white-page guard as tree_rename /
    // tree_clone — a refused create (blank name, duplicate
    // name, no icon) redirects back with `?error=` (a toast),
    // never AppError's bare text body.
    let new_id = match update_registry(&st, |reg| model::add_tree_entry(reg, name, icon)) {
        Ok(id) => id,
        Err(e) => {
            let base = if f.from.as_deref() == Some("nav") {
                back_to(&headers)
            } else {
                "/admin/tree#manage-tree".to_string()
            };
            return Ok(
                Redirect::to(&crate::trash::error_redirect(&base, &format!("{e:#}")))
                    .into_response(),
            );
        }
    };
    // v0.0.39 undo sweep (same shape as tree_clone): the new
    // entry is stashed (kind tree-added) so the Undo toast can
    // remove the fresh tree again.
    let entry = registry_of(&st)
        .into_iter()
        .find(|e| e.id == new_id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.tree_not_found")))?;
    let label = entry.name.clone();
    let token = crate::trash::stash(
        &st,
        "tree-added",
        &label,
        serde_json::to_value(&entry)?,
        serde_json::json!({}),
    )?;
    let base = if f.from.as_deref() == Some("nav") {
        back_to(&headers)
    } else {
        format!("/admin/tree?tree=clone:{new_id}#manage-tree")
    };
    let target = crate::trash::with_hl(
        &crate::trash::undo_redirect_with_action(&base, &token, &label, "add"),
        &format!("section:{new_id}"),
    );
    Ok(Redirect::to(&target).into_response())
}

async fn tree_delete(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<NavFromQ>,
    headers: HeaderMap,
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
            return Err(AppError::not_found(crate::i18n::t("admin.tree_not_found")));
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
    // v0.0.38: deleted from a navbar header's rename modal, the
    // user returns to the page they were on (with the Undo
    // toast); from Manage, to the tree editor as before.
    let base = if from_nav(&q) { back_to(&headers) } else { "/admin/tree".to_string() };
    let mut h = HeaderMap::new();
    h.insert(
        "HX-Redirect",
        header::HeaderValue::from_str(&crate::trash::undo_redirect(&base, &token, &entry.name))
            .map_err(|_| AppError::bad(crate::i18n::t("admin.bad_redirect")))?,
    );
    Ok((h, "").into_response())
}

// ---------------------------------------------------------------------------
// v0.0.73 (item 2): POST /admin/access — save the role-ACL matrix.
// Admin-only (the matrix itself is never editable by the groups it
// restricts). One checkbox per (group, webapp): ticked = read/write,
// unticked = read only; the hidden `_present` markers distinguish
// "unticked" from "this form did not carry the row" (a hand-posted
// partial form leaves the other rows alone). Undoable: the previous
// matrix stashes as kind "access-config".
// ---------------------------------------------------------------------------
async fn access_save(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<HashMap<String, String>>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let prev = st.access.get().as_ref().clone();
    let token = crate::trash::stash(
        &st,
        "access-config",
        &crate::i18n::t("admin.access_heading"),
        serde_json::to_value(&prev)?,
        serde_json::json!({}),
    )?;
    st.access.update(|access| {
        for (app_id, _) in ACCESS_APPS {
            for (group, prefix) in [(Group::Power, "power"), (Group::None, "none")] {
                if f.contains_key(&format!("access_{prefix}_{app_id}_present")) {
                    access.set(
                        group,
                        app_id,
                        f.contains_key(&format!("access_{prefix}_{app_id}")),
                    );
                }
            }
        }
        Ok(())
    })?;
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/admin/tree#manage-pages",
        &token,
        &crate::i18n::t("admin.access_heading"),
        "edit",
    ))
    .into_response())
}

// ---------------------------------------------------------------------------
// v0.0.73 (item 1): tree export / import.
//
// Export format (a zip, so it can grow attachments later without
// changing the shape):
//   tree.json  — { "format": "admindash4-tree", "format_version": 1,
//                  "schema_version": 37, "exported_from_version": "0.0.74",
//                  "exported_at": "<rfc3339>",
//                  "tree": { name, icon, admin_only,
//                            expand_by_default, show_in_navbar,
//                            show_in_buttonboard, autosort,
//                            nodes: [ …the Node tree, verbatim… ] } }
//   README.txt — what this file is, in plain words.
// The tree's display switches travel with it; importing AS A NEW
// tree applies them, importing OVER a tree keeps the target's
// switches (and name/icon, unless the import form's "use the
// file's name and icon" box is ticked) and replaces only the
// contents — the least surprising reading of "import over".
// Node secrets travel too (they are part of the tree) — the export
// button's title and the README both say so.
// ---------------------------------------------------------------------------

/// The registry entry + nodes for an export/import target id, or
/// None when the id names no tree.
fn tree_entry_and_nodes(st: &AppState, id: &str) -> Option<(model::TreeEntry, Vec<Node>)> {
    let sel = tree_sel_from_id(id);
    let entry = registry_of(st).into_iter().find(|e| e.id == sel.reg_id())?;
    Some((entry, nodes_of(st, &sel)))
}

/// GET /admin/trees/{id}/export — download the selected tree as a
/// zip (admin-only: a tree can carry node secrets).
async fn tree_export(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let (entry, nodes) = tree_entry_and_nodes(&st, &id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.tree_not_found")))?;
    let payload = serde_json::json!({
        "format": "admindash4-tree",
        "format_version": 1,
        "schema_version": crate::schema::current_version(crate::schema::AD4_STEPS),
        "exported_from_version": st.cfg.version,
        "exported_at": model::now_iso(),
        "tree": {
            "name": entry.name,
            "icon": entry.icon,
            "admin_only": entry.admin_only,
            "expand_by_default": entry.expand_by_default,
            "show_in_navbar": entry.show_in_navbar,
            "show_in_buttonboard": entry.show_in_buttonboard,
            "autosort": entry.autosort,
            "nodes": nodes,
        }
    });
    let readme = format!(
        "admindash4 tree export\n======================\n\nTree: {}\nExported from admindash4 {} at {}.\n\ntree.json holds the whole tree (every item, folder and divider,\nincluding any item secrets — treat this zip like the data file).\nImport it from Manage > Bookmark trees > Import tree zip:\neither over the selected tree (contents replaced, Undo offered)\nor as a new tree.\n",
        entry.name, st.cfg.version, model::now_iso()
    );
    let mut w = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    use std::io::Write as _;
    w.start_file("tree.json", opts)
        .map_err(|e| AppError::bad(e.to_string()))?;
    w.write_all(serde_json::to_string_pretty(&payload)?.as_bytes())
        .map_err(|e| AppError::bad(e.to_string()))?;
    w.start_file("README.txt", opts)
        .map_err(|e| AppError::bad(e.to_string()))?;
    w.write_all(readme.as_bytes())
        .map_err(|e| AppError::bad(e.to_string()))?;
    let bytes = w
        .finish()
        .map_err(|e| AppError::bad(e.to_string()))?
        .into_inner();
    let slug: String = entry
        .name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect::<String>()
        .trim_matches('-')
        .to_string();
    let stamp = chrono::Utc::now().format("%Y%m%d-%H%M%S");
    let filename = format!(
        "admindash4-tree-{}-{stamp}.zip",
        if slug.is_empty() { "tree" } else { &slug }
    );
    let disposition =
        header::HeaderValue::from_str(&format!("attachment; filename=\"{filename}\""))
            .map_err(|_| AppError::bad(crate::i18n::t("admin.err_download_filename")))?;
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

/// GET /admin/trees/{id}/import-form — the import modal: pick the
/// zip, choose over-the-selected-tree or as-a-new-tree, and (for
/// import-over) whether the file's name/icon replace the target's.
/// The submit asks the shared confirm modal first when "over" is
/// chosen (app.ts `form[data-ask-import-tree]`), naming the tree
/// that will be replaced.
async fn tree_import_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    need_admin(&v)?;
    let (entry, nodes) = tree_entry_and_nodes(&st, &id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.tree_not_found")))?;
    Ok(html! {
        form.stack method="post" action=(format!("/admin/trees/{id}/import"))
            enctype="multipart/form-data" data-ask-import-tree=(entry.name) {
            h2 { (crate::i18n::t("admin.import_tree_heading")) }
            p.muted { (crate::i18n::tf("admin.import_tree_note", &[("name", &entry.name), ("n", &nodes.len().to_string())])) }
            label { (crate::i18n::t("admin.import_tree_file"))
                input type="file" name="tree_zip" accept=".zip,application/zip" required;
            }
            label.inline { input type="radio" name="mode" value="over" checked; (crate::i18n::tf("admin.import_tree_over", &[("name", &entry.name)])) }
            label.inline { input type="radio" name="mode" value="new"; (crate::i18n::t("admin.import_tree_new")) }
            label.inline { input type="checkbox" name="use_file_name_icon" value="1"; (crate::i18n::t("admin.import_tree_use_name_icon")) }
            p.muted { (crate::i18n::t("admin.import_tree_undo_note")) }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.import_tree_submit")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    })
}

/// One parsed + validated tree export, ready to apply. Validation
/// is total and happens BEFORE any write: a corrupt zip, a wrong
/// format, a newer schema, an invalid icon or an over-deep tree is
/// refused with a clear message and nothing changes.
struct ImportedTree {
    name: String,
    icon: Option<String>,
    admin_only: bool,
    expand_by_default: bool,
    show_in_navbar: bool,
    show_in_buttonboard: bool,
    autosort: bool,
    nodes: Vec<Node>,
}

fn parse_tree_zip(bytes: &[u8]) -> Result<ImportedTree, String> {
    use std::io::Read as _;
    let mut archive = zip::ZipArchive::new(std::io::Cursor::new(bytes))
        .map_err(|_| crate::i18n::t("admin.import_err_not_zip"))?;
    let mut text = String::new();
    {
        let mut f = archive
            .by_name("tree.json")
            .map_err(|_| crate::i18n::t("admin.import_err_no_tree_json"))?;
        if f.size() > 20 * 1024 * 1024 {
            return Err(crate::i18n::t("admin.import_err_too_big"));
        }
        f.read_to_string(&mut text)
            .map_err(|_| crate::i18n::t("admin.import_err_not_zip"))?;
    }
    let v: serde_json::Value = serde_json::from_str(&text)
        .map_err(|_| crate::i18n::t("admin.import_err_bad_json"))?;
    if v.get("format").and_then(|x| x.as_str()) != Some("admindash4-tree")
        || v.get("format_version").and_then(|x| x.as_u64()) != Some(1)
    {
        return Err(crate::i18n::t("admin.import_err_format"));
    }
    let schema = v.get("schema_version").and_then(|x| x.as_u64()).unwrap_or(0) as u32;
    let current = crate::schema::current_version(crate::schema::AD4_STEPS);
    if schema > current {
        return Err(crate::i18n::tf(
            "admin.import_err_schema",
            &[("found", &schema.to_string()), ("current", &current.to_string())],
        ));
    }
    let tree = v
        .get("tree")
        .ok_or_else(|| crate::i18n::t("admin.import_err_format"))?;
    let name = tree
        .get("name")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if name.is_empty() || name.chars().count() > 80 {
        return Err(crate::i18n::t("admin.import_err_name"));
    }
    let icon = match tree.get("icon") {
        None | Some(serde_json::Value::Null) => None,
        Some(x) => {
            let raw = x.as_str().unwrap_or("").trim().to_string();
            if raw.is_empty() {
                None
            } else if layout::valid_icon_name(&raw) {
                Some(raw)
            } else {
                return Err(crate::i18n::t("admin.tree_icon_invalid"));
            }
        }
    };
    let flag = |key: &str, default: bool| {
        tree.get(key).and_then(|x| x.as_bool()).unwrap_or(default)
    };
    let mut nodes: Vec<Node> = serde_json::from_value(
        tree.get("nodes").cloned().unwrap_or(serde_json::json!([])),
    )
    .map_err(|_| crate::i18n::t("admin.import_err_nodes"))?;
    sanitize_imported_nodes(&mut nodes)?;
    Ok(ImportedTree {
        name,
        icon,
        admin_only: flag("admin_only", false),
        expand_by_default: flag("expand_by_default", false),
        show_in_navbar: flag("show_in_navbar", true),
        show_in_buttonboard: flag("show_in_buttonboard", true),
        autosort: flag("autosort", true),
        nodes,
    })
}

/// Make imported nodes safe + collision-free, in place:
///   * every id is regenerated (an import can never collide with
///     or shadow an existing node id);
///   * depth and count are capped (a hostile or corrupt file
///     cannot build an unbounded tree);
///   * node icons must be valid Lucide names, custom icons must
///     be local /uploads/icons/ paths — anything else is dropped;
///   * duplicate DIVIDERnn placeholders are renumbered fresh;
///   * duplicate sibling titles (non-divider) get the clone
///     naming ("X (copy)") instead of refusing the whole import.
fn sanitize_imported_nodes(nodes: &mut Vec<Node>) -> Result<(), String> {
    fn walk(nodes: &mut [Node], depth: usize, count: &mut usize) -> Result<(), String> {
        if depth > model::MAX_DEPTH {
            return Err(crate::i18n::t("admin.import_err_too_deep"));
        }
        // Duplicate sibling titles -> unique copy names.
        let mut seen: Vec<String> = Vec::new();
        for n in nodes.iter_mut() {
            *count += 1;
            if *count > 10_000 {
                return Err(crate::i18n::t("admin.import_err_too_big"));
            }
            n.id = model::new_id();
            if let Some(icon) = &n.icon {
                if !layout::valid_icon_name(icon.trim()) {
                    n.icon = None;
                }
            }
            if let Some(custom) = &n.custom_icon {
                if !custom.starts_with("/uploads/icons/") || custom.contains("..") {
                    n.custom_icon = None;
                }
            }
            if n.kind != NodeKind::Divider && !n.title.trim().is_empty() {
                if seen.iter().any(|t| t.eq_ignore_ascii_case(n.title.trim())) {
                    let siblings: Vec<Node> = seen
                        .iter()
                        .map(|t| Node::new(t.clone()))
                        .collect();
                    n.title = model::unique_copy_title(&siblings, n.title.trim());
                }
                seen.push(n.title.trim().to_string());
            }
            walk(&mut n.children, depth + 1, count)?;
        }
        Ok(())
    }
    let mut count = 0usize;
    walk(nodes, 1, &mut count)?;
    // DIVIDERnn uniqueness inside the imported tree: the first
    // use of each number keeps it, later duplicates renumber.
    fn renumber_dupes(nodes: &mut [Node], taken: &mut std::collections::HashSet<String>, root: &[Node]) {
        for n in nodes.iter_mut() {
            if n.kind == NodeKind::Divider && model::is_divider_placeholder(&n.title) {
                let want = n.title.trim().to_uppercase();
                if taken.contains(&want) {
                    let mut probe = n.clone();
                    probe.children.clear();
                    model::renumber_placeholder_dividers_taken(
                        &mut probe,
                        taken.clone(),
                        model::divider_placeholder_number(&model::next_divider_title(root))
                            .unwrap_or(1),
                    );
                    n.title = probe.title;
                }
                taken.insert(n.title.trim().to_uppercase());
            }
            renumber_dupes(&mut n.children, taken, root);
        }
    }
    let root_snapshot = nodes.clone();
    renumber_dupes(nodes, &mut std::collections::HashSet::new(), &root_snapshot);
    Ok(())
}

/// POST /admin/trees/{id}/import — apply a tree zip over the
/// selected tree or as a new tree (admin-only). Both paths are
/// undoable from the toast: import-over stashes the replaced
/// contents (kind "tree-imported-over"), import-as-new stashes the
/// new entry (kind "tree-added", like clone/new).
async fn tree_import(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    mut mp: Multipart,
) -> Result<Response, AppError> {
    need_admin(&v)?;
    let sel = tree_sel_from_id(&id);
    let base = format!("/admin/tree{}#manage-tree", sel.q());
    let fail = |msg: String| {
        Redirect::to(&crate::trash::error_redirect(&base, &msg)).into_response()
    };
    let (entry, old_nodes) = match tree_entry_and_nodes(&st, &id) {
        Some(x) => x,
        None => return Ok(fail(crate::i18n::t("admin.tree_not_found"))),
    };
    let mut bytes: Option<Vec<u8>> = None;
    let mut mode = "over".to_string();
    let mut use_file_name_icon = false;
    loop {
        match mp.next_field().await {
            Ok(Some(field)) => match field.name() {
                Some("tree_zip") => match field.bytes().await {
                    Ok(b) => bytes = Some(b.to_vec()),
                    Err(e) => {
                        return Ok(fail(crate::i18n::tf(
                            "admin.upload_failed",
                            &[("e", &e.to_string())],
                        )))
                    }
                },
                Some("mode") => {
                    if let Ok(t) = field.text().await {
                        mode = t;
                    }
                }
                Some("use_file_name_icon") => {
                    use_file_name_icon = field.text().await.is_ok();
                }
                _ => {}
            },
            Ok(None) => break,
            Err(e) => {
                return Ok(fail(crate::i18n::tf(
                    "admin.upload_failed",
                    &[("e", &e.to_string())],
                )))
            }
        }
    }
    let Some(bytes) = bytes.filter(|b| !b.is_empty()) else {
        return Ok(fail(crate::i18n::t("admin.import_err_no_file")));
    };
    // Validate completely before writing anything.
    let imported = match parse_tree_zip(&bytes) {
        Ok(t) => t,
        Err(msg) => return Ok(fail(msg)),
    };
    if mode == "new" {
        // As a new tree: the file's name (made unique like a
        // clone when taken), icon and display switches travel.
        let registry = registry_of(&st);
        let name = if registry
            .iter()
            .any(|e| e.name.eq_ignore_ascii_case(&imported.name))
        {
            model::unique_tree_name(&registry, &imported.name)
        } else {
            imported.name.clone()
        };
        let new_entry = model::TreeEntry {
            id: model::new_id(),
            name: name.clone(),
            builtin: false,
            nodes_key: String::new(),
            nodes: imported.nodes,
            admin_only: imported.admin_only,
            expand_by_default: imported.expand_by_default,
            show_in_navbar: imported.show_in_navbar,
            show_in_buttonboard: imported.show_in_buttonboard,
            autosort: imported.autosort,
            icon: Some(
                imported
                    .icon
                    .clone()
                    .unwrap_or_else(|| "bookmark".to_string()),
            ),
        };
        let new_id = new_entry.id.clone();
        if let Err(e) = update_registry(&st, |reg| {
            reg.push(new_entry);
            Ok(())
        }) {
            return Ok(fail(format!("{e:#}")));
        }
        let entry_now = registry_of(&st)
            .into_iter()
            .find(|e| e.id == new_id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.tree_not_found")))?;
        let token = crate::trash::stash(
            &st,
            "tree-added",
            &name,
            serde_json::to_value(&entry_now)?,
            serde_json::json!({}),
        )?;
        let target = crate::trash::with_hl(
            &crate::trash::undo_redirect_with_action(
                &format!("/admin/tree?tree=clone:{new_id}#manage-tree"),
                &token,
                &name,
                "add",
            ),
            &format!("section:{new_id}"),
        );
        return Ok(Redirect::to(&target).into_response());
    }
    // Import over: contents replaced; name/icon/switches stay the
    // target's unless the form asked for the file's name + icon.
    if use_file_name_icon
        && registry_of(&st)
            .iter()
            .any(|e| e.id != entry.id && e.name.eq_ignore_ascii_case(&imported.name))
    {
        return Ok(fail(crate::i18n::tf(
            "admin.import_err_name_taken",
            &[("name", &imported.name)],
        )));
    }
    let token = crate::trash::stash(
        &st,
        "tree-imported-over",
        &entry.name,
        serde_json::json!({
            "tree_id": entry.id,
            "name": entry.name,
            "icon": entry.icon,
            "nodes": old_nodes,
        }),
        serde_json::json!({}),
    )?;
    let imported_nodes = imported.nodes;
    let result = st.data.update(|data| {
        let nodes = nodes_in_data(data, &sel)?;
        *nodes = imported_nodes;
        if use_file_name_icon {
            model::ensure_tree_registry(&mut data.tree.trees);
            if let Some(e) = data.tree.trees.iter_mut().find(|e| e.id == entry.id) {
                e.name = imported.name.clone();
                e.icon = imported.icon.clone();
            }
        }
        Ok(())
    });
    if let Err(e) = result {
        return Ok(fail(format!("{e:#}")));
    }
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        &base,
        &token,
        &entry.name,
        "edit",
    ))
    .into_response())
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
            label { (crate::i18n::t("admin.filter_items_label")) input type="search" name="cq" value=(cq) placeholder=(crate::i18n::t("admin.filter_items_placeholder")); }
            label { (crate::i18n::t("admin.hashtag_label_short")) input name="ctag" value=(ctag) placeholder="#example"; }
            button.btn.small type="submit" { (crate::i18n::t("admin.filter_button")) }
            // v0.0.56 (item 6): the Clear link is ALWAYS rendered
            // (hidden when no filter is active) so the as-you-type
            // filter can show it the moment the first character
            // lands, without a page reload. manage.ts toggles it.
            a.btn.small data-filter-clear href=(clear_href) hidden[!filtering] { (crate::i18n::t("admin.clear_filter")) }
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
        // v0.0.39: My Bookmarks are Node trees — the cleanup
        // walks the viewer's own lists exactly like a site tree
        // (folders included), with the list name leading the
        // breadcrumb.
        let me = v.name().unwrap_or("");
        let file = st.bookmarks.get();
        let mut rows = vec![];
        for (_list_id, name, nodes) in crate::bookmarks::my_trees(&file, me) {
            let mut flat = vec![];
            model::flatten(&nodes, &mut vec![], &mut flat);
            for f in flat {
                if cleanup_node_matches(f.node, cq, ctag) {
                    let mut crumbs = vec![name.clone()];
                    crumbs.extend(f.crumbs.iter().map(|c| c.to_string()));
                    rows.push((
                        crumbs.join(" › "),
                        f.node.title.clone(),
                        f.node.url.clone().unwrap_or_default(),
                        f.node.tags.clone(),
                        f.node.id.clone(),
                    ));
                }
            }
        }
        rows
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
                    (crate::i18n::t("admin.cleanup_none"))
                } @else {
                    (crate::i18n::tf(if count == 1 { "admin.cleanup_count_one" } else { "admin.cleanup_count_many" }, &[("n", &count.to_string())]))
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
                                        button.mini.danger type="submit" title=(crate::i18n::t("admin.delete_item_title"))
                                            hx-on--confirm=[Some(ask_then_issue(&crate::i18n::t("admin.delete_item_q"), &crate::i18n::tf("admin.delete_item_confirm", &[("title", title)])))] { (crate::i18n::t("admin.delete_x")) }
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
                        hx-on--confirm=[Some(ask_then_issue(&crate::i18n::t("admin.delete_all_q"), &crate::i18n::tf("admin.delete_all_confirm", &[("n", &count.to_string())])))] {
                        (crate::i18n::tf("admin.delete_all_button", &[("n", &count.to_string())]))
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

/// v0.0.40: collect the cleanup matches as undo entries
/// ({node, parent_id, index} — plus "list" for My Bookmarks).
/// A matching node's subtree travels WITH it, so the walk does
/// not descend into a match (its children are not separate
/// entries — restoring the parent brings them all back).
fn collect_cleanup_entries(
    nodes: &[Node],
    parent_id: Option<&str>,
    cq: &str,
    ctag: &str,
    out: &mut Vec<serde_json::Value>,
) {
    for (i, n) in nodes.iter().enumerate() {
        if cleanup_node_matches(n, cq, ctag) {
            out.push(serde_json::json!({
                "node": n,
                "parent_id": parent_id,
                "index": i,
            }));
        } else {
            collect_cleanup_entries(&n.children, Some(&n.id), cq, ctag, out);
        }
    }
}

/// POST /admin/nodes/cleanup — delete every item the filter
/// matches in the selected tree (or, for "my", the viewer's own
/// matching bookmarks). Returns the refreshed results block.
/// v0.0.40: the bulk delete is UNDOABLE now — every match is
/// stashed (one trash entry for the whole sweep) before removal.
async fn cleanup_all(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<CleanupForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    need_edit(&v)?;
    let tree_key = f.tree.clone().unwrap_or_default();
    let cq = f.cq.clone().unwrap_or_default();
    let ctag = f.ctag.clone().unwrap_or_default();
    let (token, label) = if tree_key == "my" {
        let owner = v
            .name()
            .map(|n| n.to_string())
            .ok_or_else(AppError::forbidden)?;
        let mut entries: Vec<serde_json::Value> = vec![];
        {
            let file = st.bookmarks.get();
            for (lid, _name, nodes) in crate::bookmarks::my_trees(&file, &owner) {
                let before = entries.len();
                collect_cleanup_entries(&nodes, None, &cq, &ctag, &mut entries);
                for e in &mut entries[before..] {
                    e["list"] = serde_json::json!(lid);
                }
            }
        }
        let count = entries.len();
        let token = crate::trash::stash(
            &st,
            "cleanup-my-nodes",
            &crate::i18n::tf("admin.cleanup_bookmarks_label", &[("n", &count.to_string())]),
            serde_json::json!({ "entries": entries }),
            serde_json::json!({ "my_user": owner }),
        )?;
        st.bookmarks.update(|file| {
            // v0.0.39: remove matching nodes (any depth) from the
            // viewer's own lists only.
            for list in file
                .lists
                .iter_mut()
                .filter(|l| l.username.eq_ignore_ascii_case(&owner))
            {
                crate::bookmarks::remove_matching(&mut list.nodes, &|n: &Node| {
                    cleanup_node_matches(n, &cq, &ctag)
                });
            }
            Ok(())
        })?;
        (token, crate::i18n::tf("admin.cleanup_bookmarks_label", &[("n", &count.to_string())]))
    } else {
        let sel = TreeSel::from_q(&Some(tree_key.clone()));
        let nodes = nodes_of(&st, &sel);
        let mut entries: Vec<serde_json::Value> = vec![];
        collect_cleanup_entries(&nodes, None, &cq, &ctag, &mut entries);
        let count = entries.len();
        let token = crate::trash::stash(
            &st,
            "cleanup-nodes",
            &crate::i18n::tf("admin.cleanup_items_label", &[("n", &count.to_string())]),
            serde_json::json!({ "entries": entries }),
            serde_json::json!({ "tree": sel.reg_id() }),
        )?;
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
        (token, format!("{count} items"))
    };
    Ok((
        crate::trash::undo_headers_with_action(&token, &label, "delete"),
        cleanup_results(&st, &v, &tree_key, &cq, &ctag),
    ))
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
        // v0.0.39: the cleanup's My Bookmarks delete is a node
        // delete in the viewer's own trees — same "my-node"
        // stash as the navbar delete, so Undo works identically.
        let owner = v
            .name()
            .map(|n| n.to_string())
            .ok_or_else(AppError::forbidden)?;
        let (node, list_id, parent_id, index) = {
            let file = st.bookmarks.get();
            let mut found = None;
            for (lid, _name, nodes) in crate::bookmarks::my_trees(&file, &owner) {
                if let Some(path) = model::locate(&nodes, &id) {
                    let node = model::find(&nodes, &id).unwrap().clone();
                    let (last, parent_path) = path.split_last().unwrap();
                    let mut pid = None;
                    let mut cur: &[Node] = &nodes;
                    for &i in parent_path {
                        match cur.get(i) {
                            Some(n) => {
                                pid = Some(n.id.clone());
                                cur = &n.children;
                            }
                            None => break,
                        }
                    }
                    found = Some((node, lid, pid, *last));
                    break;
                }
            }
            found.ok_or_else(|| AppError::not_found(crate::i18n::t("admin.bookmark_not_found")))?
        };
        let label = node.title.clone();
        let token = crate::trash::stash(
            &st,
            "my-node",
            &label,
            serde_json::to_value(&node)?,
            serde_json::json!({
                "username": owner, "list": list_id,
                "parent_id": parent_id, "index": index,
            }),
        )?;
        crate::bookmarks::remove_node_by_id(&st, &owner, &list_id, &id)?;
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
    /// v0.0.40: the "Searching: …" label opt-in (same None = off
    /// checkbox rule as every other box in this form).
    pub show_search_scope_label: Option<String>,
    /// v0.0.45: the v0.0.27 "Open full Board by default" form
    /// field is gone with its checkbox (the home section always
    /// renders the full boards now). Old clients may still submit
    /// the name; serde ignores unknown fields, as before.
    /// v0.0.29 §1: the AD / DNS master switch. A checkbox in the
    /// Site settings form (same None = off rule), but the value
    /// itself lives in the `ad` section (`AdFile::ad_tools_enabled`),
    /// not in `SiteConfig` — update_site writes it to `st.ad`
    /// alongside the site save below.
    pub ad_tools_enabled: Option<String>,
    /// v0.0.66: the Enable Sync toggle. Same checkbox rule;
    /// the value lives in data/sync/config.json, written via
    /// sync::SyncCore::set_enabled in update_site.
    pub sync_enabled: Option<String>,
    /// v0.0.67 (item 3): autosort masters (None = off).
    pub autosort: Option<String>,
    pub autosort_navbar: Option<String>,
    /// v0.0.67 (item 1): main hostname text field.
    pub canonical_host: Option<String>,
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
        Some(v) => Err(AppError::bad(crate::i18n::tf("admin.err_unknown_scope", &[("v", v)]))),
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
        Some(other) => Err(AppError::bad(crate::i18n::tf("admin.err_navbar_position_user", &[("other", &format!("{other:?}"))]))),
    }
}

fn parse_navbar_position(value: Option<&str>, current: &str) -> Result<String, AppError> {
    match value {
        None => Ok(current.to_string()),
        Some("top") => Ok("top".to_string()),
        Some("left") => Ok("left".to_string()),
        Some(other) => Err(AppError::bad(crate::i18n::tf("admin.err_navbar_position", &[("other", &format!("{other:?}"))]))),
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
            AppError::bad(crate::i18n::t("admin.err_flyout_delay"))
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
        Err(AppError::bad(crate::i18n::t("admin.err_favicon_choice")))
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
        return Err(AppError::bad(crate::i18n::t("admin.err_site_title_empty")));
    }
    if title.chars().count() > 80 {
        return Err(AppError::bad(crate::i18n::t("admin.err_site_title_long")));
    }
    let placeholder = f.search_placeholder.as_deref().map(str::trim).unwrap_or("");
    if placeholder.is_empty() {
        return Err(AppError::bad(crate::i18n::t("admin.err_placeholder_empty")));
    }
    if placeholder.chars().count() > 120 {
        return Err(AppError::bad(crate::i18n::t("admin.err_placeholder_long")));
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
    // v0.0.67 (item 1): validate the main hostname before the
    // save — empty is fine (unset), anything set must parse as
    // a host (model::canonical_home_url), never a path/URL with
    // credentials that would send the brand link elsewhere.
    let canonical_host = f.canonical_host.as_deref().map(str::trim).unwrap_or("").to_string();
    if !canonical_host.is_empty() && crate::model::canonical_home_url(&canonical_host).is_none() {
        return Err(AppError::bad(crate::i18n::t("admin.err_main_host")));
    }
    let search_scope_toggle = f.search_scope_toggle.is_some();
    let show_search_scope_label = f.show_search_scope_label.is_some();
    // v0.0.45: `buttonboard_open_full_default` is no longer read
    // from this form (the checkbox is retired — see the form).
    // v0.0.40: the site save is undoable — stash the whole
    // previous site config AND the AD section (the form writes
    // the master switch there too) as one "site-config" entry.
    let site_token = crate::trash::stash(
        &st,
        "site-config",
        &crate::i18n::t("admin.site_settings"),
        serde_json::json!({
            "site": serde_json::to_value(current.as_ref())?,
            "ad": serde_json::to_value(st.ad.get().as_ref())?,
        }),
        serde_json::json!({}),
    )?;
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
        s.autosort = f.autosort.is_some();
        s.autosort_navbar = f.autosort_navbar.is_some();
        s.canonical_host = canonical_host;
        s.show_search_scope_label = show_search_scope_label;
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
    // v0.0.66: the Enable Sync toggle — the one flag in
    // data/sync/config.json. Preserves peers/token/identity.
    // (Not part of the site-config Undo stash above: that stash
    // restores dataset sections, and this flag deliberately
    // lives outside the dataset so it cannot sync.)
    st.sync.set_enabled(f.sync_enabled.is_some())?;
    // v0.0.40: the redirect carries the undo token — Manage's
    // submitManageForm follows it for this form and offers Undo.
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/admin/tree?renamed=1",
        &site_token,
        &crate::i18n::t("admin.site_settings"),
        "edit",
    ))
    .into_response())
}

/// POST /admin/storage/switch — v0.0.66 storage mode switch
/// (JSON <-> SQLite). Admin-only. The store takes a safety
/// backup, copies the current dataset into the target store
/// (replacing the older copy there), and only then flips
/// data/storage/mode.json — see store::switch_storage_mode for
/// the exact semantics. Redirects back to Manage with a banner
/// either way; a failure changes nothing.
#[derive(Deserialize)]
struct StorageSwitchForm {
    mode: String,
}

async fn storage_switch(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<StorageSwitchForm>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let Some(target) = crate::store::StorageMode::parse(&f.mode) else {
        return Err(AppError::bad("unknown storage mode"));
    };
    let store = st.data.clone();
    let result = tokio::task::spawn_blocking(move || store.switch_storage_mode(target)).await;
    let (key, msg) = match result {
        Ok(Ok(msg)) => ("storage_msg", msg),
        Ok(Err(e)) => ("storage_error", format!("{e:#}")),
        Err(_) => ("storage_error", "the storage switch did not finish".to_string()),
    };
    let encoded: String = msg
        .bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            _ => format!("%{b:02X}"),
        })
        .collect();
    Ok(Redirect::to(&format!("/admin/tree?{key}={encoded}#manage-site")).into_response())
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
        other => Err(AppError::bad(crate::i18n::tf("admin.err_unknown_theme", &[("other", &format!("{other:?}")), ("themes", &THEMES.join(", "))]))),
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
    // v0.0.40: undoable — stash the previous site config (kind
    // "site-config"); the token rides in the JSON answer.
    let prev = st.site.get().as_ref().clone();
    let token = crate::trash::stash(
        &st,
        "site-config",
        &crate::i18n::t("admin.site_settings"),
        serde_json::to_value(&prev)?,
        serde_json::json!({}),
    )?;
    st.site.update(|s| {
        s.default_theme = default_theme;
        Ok(())
    })?;
    Ok(Json(
        serde_json::json!({ "ok": true, "default_theme": saved, "undo_token": token, "undo_label": &crate::i18n::t("admin.site_settings"), "undo_action": "edit" }),
    ))
}

/// v0.0.42: THE app-order write — sort `apps` to match `order`
/// (comma-list of ids from a drag) and renumber `order` to match.
/// Used by BOTH the Manage "Pages & sections" save (update_apps)
/// and the navbar drag endpoint (apps_reorder) so the two can
/// never disagree about what an order means: the array order and
/// the `order` fields are the same data the homepage panels and
/// both navs read.
pub(crate) fn apply_app_order(apps: &mut [model::AppEntry], order: &[String]) {
    // v0.0.71 (item 3 audit): the navbar app drag submits only
    // the apps it renders, exactly like the tree drag — the
    // old sort pushed every unsubmitted (hidden) app to the
    // END. Merge instead (model::merge_partial_order): the
    // submitted slots refill in the submitted order, hidden
    // apps keep their slot. The Manage table submits every
    // app, so its full order is unchanged. Ids match
    // case-insensitively, as before; unknown ids in the list
    // are dropped by the merge (the Manage form's list is
    // built from the same registry, so this only ever trims
    // a hand-posted list).
    let current: Vec<String> = {
        let mut sorted: Vec<&model::AppEntry> = apps.iter().collect();
        sorted.sort_by_key(|a| a.order);
        sorted.iter().map(|a| a.id.clone()).collect()
    };
    let submitted: Vec<String> = order
        .iter()
        .filter_map(|id| current.iter().find(|c| c.eq_ignore_ascii_case(id)).cloned())
        .collect();
    let merged = model::merge_partial_order(&current, &submitted)
        .unwrap_or_else(|| current.clone());
    apps.sort_by_key(|a| {
        merged
            .iter()
            .position(|id| id.eq_ignore_ascii_case(&a.id))
            .unwrap_or(usize::MAX)
    });
    for (i, a) in apps.iter_mut().enumerate() {
        a.order = i;
    }
}

/// POST /admin/apps — save the "Pages & sections" table (v0.0.5).
/// Admin-only; a plain form back to /admin/tree. One POST saves all
/// the 2x2 visibility grid for every app (v0.0.45): checkboxes
/// that are unchecked submit nothing, so a slot is on exactly when
/// its `vis_<id>_homepage_anon` / `_homepage_user` / `_navbar_anon`
/// / `_navbar_user` key is present. Saved in the single JSON file
/// (`apps[].visibility`) through the whole-file store, so it is
/// snapshotted + backed up like any other change.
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
    // v0.0.40: undoable — stash the previous apps array (kind
    // "apps-config"). (The per-user panel-order clear below is a
    // side effect the undo does not replay — those were drags
    // against the old arrangement; noted in the changelog.)
    let apps_token = crate::trash::stash(
        &st,
        "apps-config",
        &crate::i18n::t("admin.pages_sections"),
        serde_json::to_value(&st.data.get().apps)?,
        serde_json::json!({}),
    )?;
    st.data.update(|data| {
        for a in &mut data.apps {
            if master_off && a.id == "dns-dhcp-cleaner" {
                continue;
            }
            a.visibility = model::AppVisibility {
                homepage_anon: f.contains_key(&format!("vis_{}_homepage_anon", a.id)),
                homepage_user: f.contains_key(&format!("vis_{}_homepage_user", a.id)),
                navbar_anon: f.contains_key(&format!("vis_{}_navbar_anon", a.id)),
                navbar_logged_in: f.contains_key(&format!("vis_{}_navbar_user", a.id)),
            };
        }
        if !order.is_empty() {
            apply_app_order(&mut data.apps, &order);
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
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/admin/tree",
        &apps_token,
        &crate::i18n::t("admin.pages_sections"),
        "edit",
    ))
    .into_response())
}

/// v0.0.45: THE visibility control — one 2x2 grid (rows: place,
/// Homepage / Navbar; columns: audience, Logged out / Logged in)
/// rendered by BOTH the Manage "Pages & sections" table and the
/// navbar eye modal, so the two surfaces can never drift again.
/// `prefix` namespaces the four checkbox names: Manage uses
/// `vis_<app id>_` (all apps in one form), the eye modal uses
/// `vis_` (one app per form). Checkbox names are
/// `{prefix}homepage_anon`, `{prefix}homepage_user`,
/// `{prefix}navbar_anon`, `{prefix}navbar_user` — update_apps and
/// app_visibility_save parse exactly these. `disabled` renders
/// the master-gated state (DNS/DHCP Cleaner while the AD-tools
/// flag is off): disabled inputs submit nothing and the save
/// handlers preserve the stored row, and the `.master-gated`
/// label class keeps the manage.ts §5 click-through toast.
pub(crate) fn visibility_grid(
    prefix: &str,
    vis: model::AppVisibility,
    disabled: bool,
    app_name: &str,
) -> Markup {
    let t = crate::i18n::t;
    let cell = |slot: &str, on: bool, place: String, audience: String| {
        html! {
            label.inline.master-gated[disabled] {
                input type="checkbox" name=(format!("{prefix}{slot}")) checked[on] disabled[disabled]
                    aria-label=(crate::i18n::tf("admin.vis_cell_aria", &[("name", app_name), ("place", &place), ("audience", &audience)]));
            }
        }
    };
    let (home, nav) = (t("admin.vis_place_homepage"), t("admin.vis_place_navbar"));
    let (out, inn) = (t("admin.vis_audience_out"), t("admin.vis_audience_in"));
    html! {
        div.vis-grid {
            table.vis-grid-table {
                tr {
                    th.vis-corner { "" }
                    th { (out) }
                    th { (inn) }
                }
                tr {
                    th { (home) }
                    td { (cell("homepage_anon", vis.homepage_anon, home.clone(), out.clone())) }
                    td { (cell("homepage_user", vis.homepage_user, home.clone(), inn.clone())) }
                }
                tr {
                    th { (nav) }
                    td { (cell("navbar_anon", vis.navbar_anon, nav.clone(), out.clone())) }
                    td { (cell("navbar_user", vis.navbar_logged_in, nav.clone(), inn.clone())) }
                }
            }
            p.muted.vis-grid-note { (t("admin.vis_gray_note")) }
        }
    }
}

/// v0.0.44 (v0.0.45: 2x2 grid): GET /admin/apps/{id}/visibility-form
/// — the modal the navbar eye button (layout.rs `vis_eye`) opens.
/// It edits ONE app's visibility through the SAME `visibility_grid`
/// control the Manage "Pages & sections" table renders, writing the
/// same `AppVisibility` fields update_apps writes — there is no
/// second visibility store. The DNS/DHCP Cleaner row is disabled
/// while the AD-tools master flag is off, mirroring the Manage table
/// (whose disabled boxes submit nothing and whose save preserves
/// the stored row — app_visibility_save does the same).
async fn app_visibility_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let data = st.data.get();
    let a = data
        .apps
        .iter()
        .find(|a| a.id.eq_ignore_ascii_case(&id))
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.app_not_exist")))?;
    let master_off = a.id == "dns-dhcp-cleaner" && !st.ad.get().ad_tools_enabled;
    Ok(html! {
        form.stack hx-post=(format!("/admin/apps/{}/visibility", a.id)) hx-target="#modal-body" hx-swap="none" data-refresh-navs="1" {
            h2 { (crate::i18n::tf("admin.visibility_heading", &[("name", &a.name)])) }
            p.muted { (crate::i18n::t("admin.visibility_note")) }
            (visibility_grid("vis_", a.visibility, master_off, &a.name))
            @if master_off {
                p.muted { strong { (crate::i18n::t("admin.master_off_strong")) } (crate::i18n::t("admin.master_off_text_form")) }
            }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("admin.save")) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    })
}

/// v0.0.44: POST /admin/apps/{id}/visibility — the eye modal's
/// save. Writes the same `apps[].visibility` fields through the
/// whole-file store as update_apps (checkbox present = on, the
/// form convention the Manage table uses), stashes the previous
/// apps array under the same "apps-config" undo kind, and answers
/// with the shared undo headers — app.ts's afterRequest hook
/// closes the modal, shows the Undo toast and (via the form's
/// `data-refresh-navs`) refreshes both navs so the row's grayed
/// state updates in place.
async fn app_visibility_save(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<HashMap<String, String>>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let data = st.data.get();
    let app = data
        .apps
        .iter()
        .find(|a| a.id.eq_ignore_ascii_case(&id))
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.app_not_exist")))?;
    let (app_id, app_name) = (app.id.clone(), app.name.clone());
    // Same master-flag guard as update_apps: while the AD tools
    // are off the cleaner's boxes are disabled (submit nothing),
    // so a save must preserve its stored row, never zero it.
    let master_off = app_id == "dns-dhcp-cleaner" && !st.ad.get().ad_tools_enabled;
    let token = crate::trash::stash(
        &st,
        "apps-config",
        &crate::i18n::tf("admin.app_visibility_label", &[("name", &app_name)]),
        serde_json::to_value(&data.apps)?,
        serde_json::json!({}),
    )?;
    if !master_off {
        let vis = model::AppVisibility {
            homepage_anon: f.contains_key("vis_homepage_anon"),
            homepage_user: f.contains_key("vis_homepage_user"),
            navbar_anon: f.contains_key("vis_navbar_anon"),
            navbar_logged_in: f.contains_key("vis_navbar_user"),
        };
        st.data.update(|data| {
            if let Some(a) = data
                .apps
                .iter_mut()
                .find(|a| a.id.eq_ignore_ascii_case(&app_id))
            {
                a.visibility = vis;
            }
            Ok(())
        })?;
    }
    let mut res = Response::new(axum::body::Body::empty());
    *res.status_mut() = StatusCode::OK;
    res.headers_mut().extend(crate::trash::undo_headers_with_action(
        &token,
        &crate::i18n::tf("admin.app_visibility_label", &[("name", &app_name)]),
        "edit",
    ));
    Ok(res)
}

/// v0.0.42: split a comma-joined id list (the drag endpoints'
/// one form field) into trimmed, non-empty ids.
fn split_id_list(raw: &str) -> Vec<String> {
    raw.split(',')
        .map(|x| x.trim().to_string())
        .filter(|x| !x.is_empty())
        .collect()
}

/// POST /admin/trees/expand-defaults — the Manage > Trees
/// "Expanded by default (left navbar)" table (v0.0.55 item 5).
/// Admin-only. One checkbox per registry tree plus the
/// viewer's own My Bookmarks list; each row carries a hidden
/// `<name>_present` marker so an unticked box still submits
/// (the login-only checkbox's trick — without it, unchecking
/// a tree would silently keep it open). The previous settings
/// are stashed for Undo ("trees-expand-defaults"), and the
/// redirect lands back on the Trees section with the undo
/// token, like the site-settings save. The setting only
/// drives the left navbar's initial state (layout.rs) —
///
/// top-nav mode never renders these details.
async fn trees_expand_defaults(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<HashMap<String, String>>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    let me = v.name().unwrap_or("").to_string();
    let registry = registry_of(&st);
    // v0.0.63 (item 2): the stash carries all three
    // switches per tree plus the My Bookmarks pair, and
    // ctx names the owner — the undo handler in trash.rs
    // (which this round also had to ADD: the kind was
    // stashed since v0.0.55 but never handled, so Undo on
    // this save always failed) restores exactly this.
    let my_prev = crate::bookmarks::default_list_show(&st.bookmarks.get(), &me);
    let prev: serde_json::Value = serde_json::json!({
        "trees": registry.iter().map(|e| serde_json::json!({
            "id": e.id,
            "expand_by_default": e.expand_by_default,
            "show_in_navbar": e.show_in_navbar,
            "show_in_buttonboard": e.show_in_buttonboard,
            "autosort": e.autosort,
        })).collect::<Vec<_>>(),
        "my_bookmarks": crate::bookmarks::default_list_expand(&st.bookmarks.get(), &me),
        "my_show_in_navbar": my_prev.0,
        "my_show_in_buttonboard": my_prev.1,
        "my_autosort": crate::bookmarks::default_list_autosort(&st.bookmarks.get(), &me),
    });
    let token = crate::trash::stash(
        &st,
        "trees-expand-defaults",
        &crate::i18n::t("admin.expand_default_heading"),
        prev,
        serde_json::json!({ "username": me }),
    )?;
    st.data.update(|data| {
        model::ensure_tree_registry(&mut data.tree.trees);
        for e in data.tree.trees.iter_mut() {
            if f.contains_key(&format!("expand_{}_present", e.id)) {
                e.expand_by_default = f.contains_key(&format!("expand_{}", e.id));
            }
            if f.contains_key(&format!("show_navbar_{}_present", e.id)) {
                e.show_in_navbar = f.contains_key(&format!("show_navbar_{}", e.id));
            }
            if f.contains_key(&format!("show_buttonboard_{}_present", e.id)) {
                e.show_in_buttonboard =
                    f.contains_key(&format!("show_buttonboard_{}", e.id));
            }
            if f.contains_key(&format!("autosort_{}_present", e.id)) {
                e.autosort = f.contains_key(&format!("autosort_{}", e.id));
            }
        }
        Ok(())
    })?;
    if f.contains_key("expand_my-bookmarks_present") {
        let want = f.contains_key("expand_my-bookmarks");
        let _ = st.bookmarks.update(|file| {
            crate::bookmarks::set_default_list_expand(file, &me, want);
            Ok(())
        });
    }
    if f.contains_key("show_navbar_my-bookmarks_present")
        || f.contains_key("show_buttonboard_my-bookmarks_present")
    {
        let want_nav = f.contains_key("show_navbar_my-bookmarks");
        let want_bb = f.contains_key("show_buttonboard_my-bookmarks");
        let _ = st.bookmarks.update(|file| {
            crate::bookmarks::set_default_list_show(file, &me, want_nav, want_bb);
            Ok(())
        });
    }
    if f.contains_key("autosort_my-bookmarks_present") {
        let want = f.contains_key("autosort_my-bookmarks");
        let _ = st.bookmarks.update(|file| {
            crate::bookmarks::set_default_list_autosort(file, &me, want);
            Ok(())
        });
    }
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/admin/tree#manage-tree",
        &token,
        &crate::i18n::t("admin.expand_default_heading"),
        "edit",
    ))
    .into_response())
}

/// POST /admin/trees/reorder — the navbar tree-section drag
/// (v0.0.42). The body is one `order` field: the visible
/// registry tree ids in their new relative order. The registry Vec's order IS the nav
/// order (layout.rs renders the sections by walking it), so this
/// is the only write — no parallel order store.
/// v0.0.71 (item 3) ROOT CAUSE: the submitted list is the
/// VISIBLE trees only — the navbar cannot submit a tree it
/// does not render, and Administrative is hidden from the
/// navbar by default — but this endpoint used to demand the
/// submitted set equal the whole registry. So with Bookmarks
/// cloned to Tree1 + Tree2, dragging Tree2 above Tree1
/// submitted [bookmarks, tree2, tree1] against a registry of
/// [bookmarks, admin, tree1, tree2] and ALWAYS got "that
/// tree order is out of date", F5 or not (reproduced in
/// Chromium: POST /admin/trees/reorder → 400). The fix is
/// model::merge_partial_order: submitted slots refill in the
/// submitted order, hidden trees keep their slot; only an
/// empty/duplicate/unknown-id submission is still the stale
/// 400. Editor-gated like every other tree mutation (the
/// node drag uses need_edit too). Undoable: the previous id
/// order is stashed as "trees-order" and the toast's
/// confirm-modal Undo re-sorts by it.
async fn trees_reorder(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<HashMap<String, String>>,
) -> Result<axum::Json<serde_json::Value>, AppError> {
    need_edit(&v)?;
    let order = split_id_list(f.get("order").map(String::as_str).unwrap_or(""));
    if order.is_empty() {
        return Err(AppError::bad(crate::i18n::t("admin.err_no_tree_order")));
    }
    let mut registry = st.data.get().tree.trees.clone();
    model::ensure_tree_registry(&mut registry);
    let prev_ids: Vec<String> = registry.iter().map(|t| t.id.clone()).collect();
    let Some(merged) = model::merge_partial_order(&prev_ids, &order) else {
        return Err(AppError::bad(
            crate::i18n::t("admin.err_tree_order_stale"),
        ));
    };
    let token = crate::trash::stash(
        &st,
        "trees-order",
        &crate::i18n::t("admin.tree_order_label"),
        serde_json::json!({ "ids": prev_ids }),
        serde_json::json!({}),
    )?;
    st.data.update(|data| {
        model::ensure_tree_registry(&mut data.tree.trees);
        data.tree.trees.sort_by_key(|t| {
            merged.iter().position(|id| id == &t.id).unwrap_or(usize::MAX)
        });
        Ok(())
    })?;
    Ok(axum::Json(serde_json::json!({
        "ok": true,
        "undo_token": token,
        "undo_label": &crate::i18n::t("admin.tree_order_label"),
        "undo_action": "drag",
    })))
}

/// POST /admin/apps/reorder — the navbar webapp drag (v0.0.42).
/// One `app_order` field, exactly the field the Manage
/// "Pages & sections" form submits, applied by the SAME helper
/// (`apply_app_order`) through the same store — the navbar drag
/// and the Manage table are two hands on one order, never two
/// stores. Admin-only, like update_apps. Undoable through the
/// same "apps-config" stash update_apps uses.
async fn apps_reorder(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<HashMap<String, String>>,
) -> Result<axum::Json<serde_json::Value>, AppError> {
    require_admin(&v)?;
    let order = split_id_list(
        f.get("app_order")
            .or_else(|| f.get("order"))
            .map(String::as_str)
            .unwrap_or(""),
    );
    if order.is_empty() {
        return Err(AppError::bad(crate::i18n::t("admin.err_no_app_order")));
    }
    let token = crate::trash::stash(
        &st,
        "apps-config",
        &crate::i18n::t("admin.pages_sections"),
        serde_json::to_value(&st.data.get().apps)?,
        serde_json::json!({}),
    )?;
    st.data.update(|data| {
        apply_app_order(&mut data.apps, &order);
        Ok(())
    })?;
    // Same side effect as update_apps: per-user panel orders were
    // drags against the old arrangement, so they are cleared.
    let _ = st.prefs.update(|file| {
        for u in &mut file.prefs {
            u.panel_order.clear();
        }
        Ok(())
    });
    Ok(axum::Json(serde_json::json!({
        "ok": true,
        "undo_token": token,
        "undo_label": &crate::i18n::t("admin.pages_sections"),
        "undo_action": "drag",
    })))
}

/// GET /admin/nav-order — the current tree + app id orders as
/// JSON. The Manage page polls nothing: when a navbar reorder
/// lands while Manage is open, manage.ts hears `ad4:changed` and
/// fetches THIS to re-order its already-rendered rows/tabs to
/// match (form values untouched — see manage.ts).
async fn nav_order(
    State(st): State<AppState>,
    v: Viewer,
) -> Result<axum::Json<serde_json::Value>, AppError> {
    need_edit(&v)?;
    let data = st.data.get();
    let mut registry = data.tree.trees.clone();
    model::ensure_tree_registry(&mut registry);
    let trees: Vec<&str> = registry.iter().map(|t| t.id.as_str()).collect();
    let mut apps = data.apps.clone();
    apps.sort_by_key(|a| a.order);
    let app_ids: Vec<&str> = apps.iter().map(|a| a.id.as_str()).collect();
    Ok(axum::Json(serde_json::json!({ "trees": trees, "apps": app_ids })))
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
    // v0.0.40: CREATE gets an undo (kind "shortcut-new").
    let new_id = row.id.clone();
    let label = format!("{} → {}", row.key, row.action);
    let token = crate::trash::stash(
        &st,
        "shortcut-new",
        &label,
        serde_json::json!({ "id": new_id }),
        serde_json::json!({}),
    )?;
    st.site.update(|s| {
        s.shortcuts = model::effective_shortcuts(&s.shortcuts);
        s.shortcuts.push(row);
        Ok(())
    })?;
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action("/admin/tree#manage-help", &token, &label, "add")).into_response())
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
            crate::i18n::t("admin.shortcut_gone_note"),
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
    // v0.0.40: EDIT gets an undo (kind "shortcut-edited" — the
    // previous row goes back whole).
    let prev = existing.iter().find(|s| s.id == id).cloned().unwrap();
    let label = format!("{} → {}", prev.key, prev.action);
    let token = crate::trash::stash(
        &st,
        "shortcut-edited",
        &label,
        serde_json::to_value(&prev)?,
        serde_json::json!({}),
    )?;
    st.site.update(|s| {
        if let Some(slot) = s.shortcuts.iter_mut().find(|s| s.id == id) {
            *slot = row;
        }
        Ok(())
    })?;
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action("/admin/tree#manage-help", &token, &label, "edit")).into_response())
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
            return Err(AppError::not_found(crate::i18n::t("admin.shortcut_not_found")));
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
            p { strong { (p.mount) } " — " (crate::i18n::tf("admin.disk_partition_line", &[("used", &crate::disk::human_bytes(p.used)), ("total", &crate::disk::human_bytes(p.total)), ("pct", &used_pct.to_string()), ("free", &crate::disk::human_bytes(p.free))])) }
            div.disk-bar role="img" aria-label=(crate::i18n::tf("admin.disk_aria_used", &[("pct", &used_pct.to_string())])) {
                div.disk-bar-fill style=(format!("width: {}%", used_pct.min(100))) {}
            }
        } @else {
            p.muted { (crate::i18n::t("admin.disk_partition_unavailable")) }
        }
        @if report.entries.is_empty() {
            p.muted { (crate::i18n::t("admin.disk_data_empty")) }
        } @else {
            ul.disk-list {
                @for e in &report.entries {
                    @let pct = (e.size as f64 / largest as f64 * 100.0).round() as u64;
                    li {
                        span.disk-name { (e.name) @if e.is_dir { "/" } }
                        div.disk-bar.small role="img" aria-label=(crate::i18n::tf("admin.disk_entry_aria", &[("name", &e.name), ("size", &crate::disk::human_bytes(e.size))])) {
                            div.disk-bar-fill style=(format!("width: {}%", pct.max(1).min(100))) {}
                        }
                        span.disk-size { (crate::disk::human_bytes(e.size)) }
                    }
                }
            }
            p.muted { (crate::i18n::t("admin.disk_note")) }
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
                h2 { (crate::i18n::t("admin.nav_users")) }
                span.actions {
                    button.btn.primary type="button" hx-get="/admin/users/new" hx-target="#modal-body" { (crate::i18n::t("admin.add_user")) }
                }
            }
            p.muted {
                (crate::i18n::t("admin.users_intro_1"))
                @if ad.enabled && !ad.domain.is_empty() {
                    (crate::i18n::tf("admin.users_intro_ad_on", &[("domain", &ad.domain)]))
                } @else {
                    (crate::i18n::t("admin.users_intro_ad_is")) @if ad.domain.is_empty() { (crate::i18n::t("admin.not_configured")) } @else { (crate::i18n::t("admin.disabled_word")) } (crate::i18n::t("admin.users_intro_ad_off_1"))
                    @if !ad.domain.is_empty() { (crate::i18n::tf("admin.domain_paren", &[("domain", &ad.domain)])) }
                    (crate::i18n::t("admin.users_intro_ad_off_2"))
                }
                (crate::i18n::t("admin.users_intro_2"))
                // v0.0.3 §9: AD is configuration in Manage only now —
                // there is no AD link in the top nav or the sidebar,
                // so this is the way in: the domain, service account
                // and connection test live on /admin/ad.
                a href="/admin/ad" { (crate::i18n::t("admin.ad_settings_link")) }
            }
            table.history {
                tr { th { (crate::i18n::t("admin.th_username")) } th { (crate::i18n::t("admin.th_role_source")) } th { "AD" } th {} }
                @for u in &local_users.users {
                    tr {
                        td { code { (u.username) } }
                        td { (u.group().display()) (crate::i18n::t("admin.local_account_suffix")) }
                        td { span.muted { (crate::i18n::t("admin.not_ad_joined")) } }
                        td {
                            span.actions {
                                button.mini type="button" title=(crate::i18n::tf("admin.edit_user_title", &[("name", &u.username)]))
                                    hx-get=(format!("/admin/users/{}/edit", u.username)) hx-target="#modal-body" { "✎" }
                                button.mini type="button" title=(crate::i18n::tf("admin.clone_user_title", &[("name", &u.username)]))
                                    hx-get=(format!("/admin/users/{}/clone", u.username)) hx-target="#modal-body" { "⧉" }
                                button.mini type="button" title=(crate::i18n::tf("admin.delete_user_title", &[("name", &u.username)]))
                                    hx-delete=(format!("/admin/users/{}", u.username)) hx-target="#users" hx-swap="outerHTML"
                                    hx-on--confirm=[Some(ask_then_issue(&crate::i18n::t("admin.delete_user_q"), &crate::i18n::tf("admin.delete_user_confirm", &[("name", &u.username)])))]
                                    hx-on--response-error=(ERROR_TOAST) { "✕" }
                            }
                        }
                    }
                }
                @for du in &domain_users.domain_users {
                    tr {
                        td { code { (du.username) } @if let Some(dn) = &du.display_name { " (" (dn) ")" } @if du.disabled { span.chip.off { (crate::i18n::t("admin.user_disabled_chip")) } } }
                        td { (crate::i18n::t("admin.domain_account_desc")) }
                        td {
                            @if ad.enabled && !ad.domain.is_empty() {
                                strong { (crate::i18n::tf("admin.ad_joined", &[("domain", &ad.domain)])) } (crate::i18n::t("admin.ad_joined_suffix"))
                            } @else {
                                span.muted { (crate::i18n::t("admin.domain_user_prefix")) @if ad.domain.is_empty() { (crate::i18n::t("admin.not_configured")) } @else { (crate::i18n::t("admin.disabled_word")) } (crate::i18n::t("admin.auto_login_off")) }
                            }
                        }
                        td {}
                    }
                }
            }
            @if local_users.users.is_empty() && domain_users.domain_users.is_empty() {
                p.muted { (crate::i18n::t("admin.no_users")) }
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
        return Err(AppError::bad(crate::i18n::t("admin.err_username_empty")));
    }
    if !name
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == '.')
    {
        return Err(AppError::bad(crate::i18n::t("admin.err_username_chars")));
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
        .ok_or_else(|| AppError::bad(crate::i18n::t("admin.err_role")))
}

/// v0.0.73: the user form's group select. A hand-posted old form
/// carrying only `role` still works (editor -> power, user ->
/// none), so nothing that posts to these endpoints breaks.
fn parse_group(group: &Option<String>, role: &Option<String>) -> Result<Group, AppError> {
    if let Some(g) = group.as_deref().and_then(Group::parse) {
        return Ok(g);
    }
    Ok(Group::from_role(parse_role(role)?))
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
    group: Group,
    submit_label: &str,
    // The username being edited (`Some` only for the edit form).
    // When set, the footer also shows Clone (opens the clone form)
    // and Delete (v3.6) for that account.
    existing: Option<&str>,
    // v0.0.57 (item 1): the usernames the live duplicate check
    // compares against, as a JSON array (the account being edited
    // excluded, so saving an unchanged name passes). The server
    // refuses a colliding name too (`user_exists`, case-insensitive).
    dup_usernames: &str,
) -> Markup {
    html! {
        // hx-on--response-error: a 400 (validation / refusal) leaves
        // the modal open and toasts the server's message — see
        // ERROR_TOAST above. On success app.ts closes #modal.
        form.stack hx-post=(action) hx-target="#users" hx-swap="outerHTML" hx-on--response-error=(ERROR_TOAST) {
            h2 { (heading) }
            @if let Some(n) = note { p.muted { (n) } }
            label { (crate::i18n::t("admin.username_label")) input name="username" required autofocus data-select-all data-dup-titles=(dup_usernames) value=(username_value) readonly[username_readonly]; }
            @if show_password {
                label { (crate::i18n::t("admin.password_label")) input type="password" name="password" required[password_required] placeholder=(password_placeholder) autocomplete="new-password"; }
            }
            label { (crate::i18n::t("admin.group_label"))
                select name="group" {
                    @for (value, label) in [("admin", "admin"), ("power", "power user"), ("none", "none")] {
                        option value=(value) selected[group.label() == value] { (label) }
                    }
                }
            }
            p.muted { (crate::i18n::t("admin.password_note")) }
            div.actions {
                span.actions-left {
                    @if let Some(u) = existing {
                        // Clone opens the clone form (a new username is
                        // needed, so it is a form, not an instant action).
                        // v0.0.57 (item 1): the button MUST carry
                        // hx-swap="innerHTML" explicitly — it sits
                        // inside the edit form, whose
                        // hx-swap="outerHTML" it would otherwise
                        // inherit, and the clone form would then
                        // REPLACE #modal-body instead of landing
                        // inside it (the dialog stayed open with no
                        // #modal-body at all, so the clone form was
                        // unreachable — the live dup check on it was
                        // wired but nobody could ever see it).
                        button.btn type="button" hx-get=(format!("/admin/users/{u}/clone")) hx-target="#modal-body" hx-swap="innerHTML" title=(crate::i18n::t("admin.clone_user_form_title")) { (layout::icon("copy")) (crate::i18n::t("admin.clone_with_space")) }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/admin/users/{u}")) data-method="delete" title=(crate::i18n::t("admin.delete_this_user")) { (layout::icon("trash-2")) (crate::i18n::t("admin.delete_with_space")) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (submit_label) }
                    button.btn type="button" data-action="close-modal" { (crate::i18n::t("admin.cancel")) }
                }
            }
        }
    }
}

#[derive(Deserialize)]
struct UserForm {
    username: Option<String>,
    group: Option<String>,
    password: Option<String>,
    role: Option<String>,
}

async fn user_new_form(State(st): State<AppState>, v: Viewer) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let dup_usernames = serde_json::to_string(
        &st.users.get().users.iter().map(|u| u.username.as_str()).collect::<Vec<_>>(),
    )
    .unwrap_or_else(|_| "[]".to_string());
    Ok(user_form(
        "/admin/users",
        &crate::i18n::t("admin.add_user_heading"),
        None,
        "",
        false,
        true,
        true,
        "",
        Group::None,
        &crate::i18n::t("admin.add_user_heading"),
        None,
        &dup_usernames,
    ))
}

async fn user_create(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<UserForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_admin(&v)?;
    let username = f.username.unwrap_or_default().trim().to_string();
    let password = f.password.unwrap_or_default();
    let group = parse_group(&f.group, &f.role)?;
    let role = group.role();
    validate_username(&username)?;
    if password.trim().is_empty() {
        return Err(AppError::bad(crate::i18n::t("admin.err_needs_password")));
    }
    if user_exists(&st, &username) {
        return Err(AppError::bad(crate::i18n::tf("admin.err_user_exists", &[("name", &format!("{username:?}"))])));
    }
    // v0.0.40: CREATE gets an undo (kind "user-new" — undo
    // removes the account; the clone handler below shares it).
    let token = crate::trash::stash(
        &st,
        "user-new",
        &username,
        serde_json::json!({ "username": username }),
        serde_json::json!({}),
    )?;
    let label = username.clone();
    st.users.update(|file| {
        file.users.push(UserRec {
            username,
            password: password.trim().to_string(),
            role,
            group: Some(group),
        });
        Ok(())
    })?;
    Ok((crate::trash::undo_headers_with_action(&token, &label, "add"), users_fresh(&st)))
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
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.user_not_found")))?;
    // v0.0.57 (item 1): the live duplicate list for the username
    // field — every other account (this one excluded, so saving an
    // unchanged name passes).
    let dup_usernames = serde_json::to_string(
        &users.users.iter().filter(|x| x.username != username).map(|x| x.username.as_str()).collect::<Vec<_>>(),
    )
    .unwrap_or_else(|_| "[]".to_string());
    Ok(user_form(
        &format!("/admin/users/{username}"),
        &crate::i18n::tf("admin.edit_user_heading", &[("username", &username)]),
        // v3.4 §5b: the username IS editable now (v3.3 locked it).
        // Renaming updates data/admindash4.json; a rename that would
        // collide with another account is refused with a 400, and
        // renaming the account you are logged in as keeps your
        // session — you stay logged in under the new name.
        Some(
            crate::i18n::t("admin.edit_user_note"),
        ),
        &u.username,
        false,
        true,
        false,
        &crate::i18n::t("admin.password_placeholder_keep"),
        u.group(),
        &crate::i18n::t("admin.save"),
        Some(&username),
        &dup_usernames,
    ))
}

async fn user_update(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
    Form(f): Form<UserForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_admin(&v)?;
    let group = parse_group(&f.group, &f.role)?;
    let role = group.role();
    // v3.4 §5b: the username IS editable now. The form carries the
    // (possibly new) username; the path still identifies the record
    // being edited. Same validation as create, and a rename that
    // would collide with another account (case-insensitive, like
    // create) is refused with a 400. Renaming to the same name in a
    // different case is the same account, not a collision.
    let new_name = f.username.unwrap_or_default().trim().to_string();
    validate_username(&new_name)?;
    if !new_name.eq_ignore_ascii_case(&username) && user_exists(&st, &new_name) {
        return Err(AppError::bad(crate::i18n::tf("admin.err_user_exists", &[("name", &format!("{new_name:?}"))])));
    }
    let users = st.users.get();
    let target = users
        .users
        .iter()
        .find(|u| u.username == username)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.user_not_found")))?;
    // Renaming + demoting the last admin in one save would leave
    // zero admins — the same guard as delete, applied to the role
    // change (v3.3 only guarded delete).
    if target.group() == Group::Admin
        && group != Group::Admin
        && users.users.iter().filter(|u| u.group() == Group::Admin).count() <= 1
    {
        return Err(AppError::bad(crate::i18n::t("admin.err_demote_last_admin")));
    }
    let new_password = f.password.unwrap_or_default();
    let new_password = if new_password.trim().is_empty() {
        None
    } else {
        Some(new_password.trim().to_string())
    };
    let renamed = new_name != username;
    // v0.0.40: EDIT gets an undo — stash the whole previous
    // record (kind "user-edited"; ctx carries the post-edit
    // username so the restore finds a renamed account).
    let prev_rec = target.clone();
    let token = crate::trash::stash(
        &st,
        "user-edited",
        &username,
        serde_json::to_value(&prev_rec)?,
        serde_json::json!({ "new_username": new_name }),
    )?;
    let label = username.clone();
    st.users.update(|file| {
        let u = file
            .users
            .iter_mut()
            .find(|u| u.username == username)
            .ok_or_else(|| anyhow!(crate::i18n::t("admin.user_not_found")))?;
        u.username = new_name.clone();
        if let Some(p) = new_password {
            u.password = p;
        }
        u.role = role;
        u.group = Some(group);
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
    Ok((crate::trash::undo_headers_with_action(&token, &label, "edit"), users_fresh(&st)))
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
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.user_not_found")))?;
    // Refuse to delete yourself while logged in as that user.
    if Some(username.as_str()) == v.name() {
        return Err(AppError::bad(crate::i18n::t("admin.err_delete_self")));
    }
    // Refuse to delete the last admin.
    if target.group() == Group::Admin
        && users.users.iter().filter(|u| u.group() == Group::Admin).count() <= 1
    {
        return Err(AppError::bad(crate::i18n::t("admin.err_delete_last_admin")));
    }
    // v0.0.30 §undo-delete: the user record (username, password,
    // role) stashes whole, so Undo restores the login exactly —
    // the password is plaintext in this homelab's store by design
    // (see the Users CRUD header), and the trash entry is guarded
    // by the same unguessable token as every other undo.
    // v0.0.73: deleting revokes the account's live sessions at
    // once (and the Viewer extractor's fresh group lookup would
    // refuse them anyway); undoing the delete restores the login,
    // but not the old sessions — they log in again. Their My
    // Bookmarks lists are KEPT (keyed by username): undo, or
    // re-creating the same username, brings them back; deleting
    // the lists with the account would make Undo lie.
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
            anyhow::bail!(crate::i18n::t("admin.user_not_found"));
        }
        Ok(())
    })?;
    st.sessions.remove_user(&username);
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
        .ok_or_else(|| AppError::not_found(crate::i18n::t("admin.user_not_found")))?;
    // v0.0.57 (item 1): the live duplicate list for the username
    // field — every account (the prefilled "{username}-copy" is
    // unique by construction, a typed collision is flagged live;
    // the server refuses it too, `user_clone`).
    let dup_usernames = serde_json::to_string(
        &users.users.iter().map(|x| x.username.as_str()).collect::<Vec<_>>(),
    )
    .unwrap_or_else(|_| "[]".to_string());
    Ok(user_form(
        &format!("/admin/users/{username}/clone"),
        &crate::i18n::t("admin.clone_user_heading"),
        Some(crate::i18n::tf("admin.clone_user_note", &[("name", &username), ("role", u.group().display())])),
        &format!("{username}-copy"),
        false,
        false,
        false,
        "",
        u.group(),
        &crate::i18n::t("admin.clone_user_heading"),
        None,
        &dup_usernames,
    ))
}

async fn user_clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(username): Path<String>,
    Form(f): Form<UserForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_admin(&v)?;
    let new_name = f.username.unwrap_or_default().trim().to_string();
    let group = parse_group(&f.group, &f.role)?;
    let role = group.role();
    validate_username(&new_name)?;
    if user_exists(&st, &new_name) {
        return Err(AppError::bad(crate::i18n::tf("admin.err_user_exists", &[("name", &format!("{new_name:?}"))])));
    }
    if !st.users.get().users.iter().any(|u| u.username == username) {
        return Err(AppError::not_found(crate::i18n::t("admin.user_not_found")));
    }
    // v0.0.40: CLONE gets an undo (kind "user-new").
    let token = crate::trash::stash(
        &st,
        "user-new",
        &new_name,
        serde_json::json!({ "username": new_name }),
        serde_json::json!({}),
    )?;
    let label = new_name.clone();
    st.users.update(|file| {
        let src = file
            .users
            .iter()
            .find(|u| u.username == username)
            .ok_or_else(|| anyhow!(crate::i18n::t("admin.user_not_found")))?
            .clone();
        file.users.push(UserRec {
            username: new_name,
            password: src.password,
            role,
            group: Some(group),
        });
        Ok(())
    })?;
    Ok((crate::trash::undo_headers_with_action(&token, &label, "clone"), users_fresh(&st)))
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
            .map_err(|_| AppError::bad(crate::i18n::t("admin.err_download_filename")))?;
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
                        Err(e) => return Ok(restore_err(crate::i18n::tf("admin.upload_failed", &[("e", &e.to_string())]))),
                    }
                }
            }
            Ok(None) => break,
            Err(e) => return Ok(restore_err(crate::i18n::tf("admin.upload_failed", &[("e", &e.to_string())]))),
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
/// (v3.3 §6), instead of waiting for the next mutation. Admin-only.
/// Making a backup changes nothing, so no confirm modal is asked.
///
/// v0.0.42 — the landing is fixed. Until now the ONLY answer was
/// a 303 to /admin/tree?backed_up=…, and the Manage page's button
/// is a fetch form (manage.ts, redirect:"manual"): an opaque
/// redirect's URL is unreadable, so manage.ts navigated to the
/// form's own action and the browser landed on
/// /admin/backups/now itself — a POST-only route, i.e. a dead
/// page (Figa's report). Now the answer depends on the caller:
///   * a FETCH caller (Sec-Fetch-Mode: cors, or an explicit
///     X-Requested-With) gets 200 JSON {ok, name, next} and
///     manage.ts shows the toast and navigates to `next`;
///   * a PLAIN form POST (the unified page's own button) gets a
///     303 to the same `next`.
/// v0.0.50 (item 4): `next` is the unified History & backups
/// page's Backups section, and the snapshot is stamped
/// "Manual backup created." so it appears in the History list
/// as a row that says what it is (store.rs
/// snapshot_system_recorded_described).
async fn backup_now(
    State(st): State<AppState>,
    v: Viewer,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    // v0.0.28: the recorded snapshot also writes the stamp into
    // `backup_meta` in the single file (store.rs).
    let path = st.data.snapshot_system_recorded_described(&crate::describe::HistoryText::from_key("admin.manual_backup_desc"))?;
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let next = format!("/admin/history?backed_up={}#backups", url_encode(&name));
    let is_fetch = headers
        .get("sec-fetch-mode")
        .and_then(|h| h.to_str().ok())
        .map(|m| m == "cors")
        .unwrap_or(false)
        || headers.contains_key("x-requested-with");
    if is_fetch {
        Ok(axum::Json(serde_json::json!({ "ok": true, "name": name, "next": next }))
            .into_response())
    } else {
        Ok(Redirect::to(&next).into_response())
    }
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
// `dns_dhcp`, copypasta, kanban, user_prefs,
// domain_users, widget_history, backup_meta. v0.0.49 (item 2f)
// exception: the reset also restores the RemoteShell seeded
// examples — `remoteshell.groups` + `remoteshell.saved_commands`
// (plus any missing seed hosts, merged in) — while the rest of
// the remoteshell section (timeout, jobs, key path, user hosts)
// stays untouched.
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
    // v0.0.49 (item 2f, additive — the ONE RemoteShell change in
    // this reset): restore the seeded RemoteShell examples. The
    // seed's saved-command set is not stored literally — it is
    // what the lazy migration derives from the seed's legacy
    // `groups` — so run that same migration over a copy of the
    // seed section and adopt its groups + saved commands. The
    // hosts the migrated commands point at are merged in by
    // (hostname, method, username): an existing matching host is
    // reused (the command is repointed at it), a missing one is
    // added. Everything else RemoteShell — the run timeout, the
    // job history, the ssh key path, and every user-saved host
    // that is not a seed host — is untouched, as before.
    {
        let mut seed_rs = seed.remoteshell.clone();
        crate::apps::remoteshell::migrate_legacy_groups(&mut seed_rs);
        data.remoteshell.groups = seed_rs.groups;
        let mut restored: Vec<crate::model::SavedCommand> = Vec::new();
        for mut c in seed_rs.saved_commands {
            if !c.target_host.is_empty() {
                if let Some(sh) = seed_rs.hosts.iter().find(|h| h.id == c.target_host) {
                    c.target_host = match data.remoteshell.hosts.iter().find(|h| {
                        h.hostname == sh.hostname && h.method == sh.method && h.username == sh.username
                    }) {
                        Some(existing) => existing.id.clone(),
                        None => {
                            data.remoteshell.hosts.push(sh.clone());
                            sh.id.clone()
                        }
                    };
                }
            }
            restored.push(c);
        }
        data.remoteshell.saved_commands = restored;
    }
    // v0.0.38 (Figa's ask): a reset to defaults also restores the
    // default tree NAMES — the seed registry already carries
    // them, and forcing them here makes the guarantee explicit
    // rather than incidental. Clone trees are gone with the
    // seed registry, as before.
    restore_default_tree_names(data);
    Ok(())
}

/// v0.0.38: the two built-in trees are present (registry
/// repaired if a hand edit lost an entry) and named "Bookmarks"
/// / "Administrative" again. Cloned trees are NOT touched.
fn restore_default_tree_names(data: &mut AdmindashData) {
    model::ensure_tree_registry(&mut data.tree.trees);
    for e in &mut data.tree.trees {
        if e.id == crate::model::TREE_BOOKMARKS_ID {
            e.name = "Bookmarks".to_string();
        } else if e.id == crate::model::TREE_ADMIN_ID {
            e.name = "Administrative".to_string();
        }
    }
}

/// (b) Empty the three trees and nothing else. The built-in
/// registry entries carry `nodes: []` by construction (their
/// nodes live in the `tree` / `admin_tree` keys — see
/// `model::TreeFile`), but a hand edit could have put nodes
/// there, so they are cleared too for consistency. Clone trees
/// keep their nodes: only the three named lists are emptied.
/// v0.0.38: the default trees also get their NAMES back
/// ("Bookmarks" / "Administrative" — a rename is undone by this
/// reset; cloned trees keep their names and nodes), and My
/// Bookmarks returns to its factory state: every user's cloned
/// lists (and the default list's rename override, which lives
/// in the same vec) go with the bookmarks.
fn apply_empty_trees(data: &mut AdmindashData) {
    data.tree.nodes.clear();
    data.admin_tree.nodes.clear();
    data.admin_bookmarks.bookmarks.clear();
    data.admin_bookmarks.lists.clear();
    restore_default_tree_names(data);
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
    // v0.0.51 (item 2): described + "before" semantics, so the
    // History row says what this snapshot guards.
    st.data.snapshot_system_recorded_described_semantics(&crate::describe::HistoryText::from_key("desc.reset_safety_seed"), "before")?;
    st.data.update(|data| apply_reset_to_seed(data))?;
    Ok(Redirect::to("/admin/tree?reset=seed#manage-reset").into_response())
}

/// v0.0.37: is this tag list the seeded-example marker? An item
/// is a seeded example when its tags contain `example` or
/// `#example` (the seed writes them without the '#'; hand edits
/// and the tag UI may add it).
fn has_example_tag(tags: &[String]) -> bool {
    tags.iter().any(|t| {
        let t = t.trim().trim_start_matches('#');
        t.eq_ignore_ascii_case("example")
    })
}

/// v0.0.37 (c): remove ONLY the seeded #example example data,
/// preserving everything else — user-created items and the trees'
/// structure (a folder that held only examples stays, emptied of
/// those children; a folder that IS tagged #example goes with its
/// whole subtree, like the seed's own example folders).
fn apply_erase_examples(data: &mut AdmindashData) {
    fn strip(nodes: &mut Vec<Node>) {
        nodes.retain(|n| !has_example_tag(&n.tags));
        for n in nodes.iter_mut() {
            strip(&mut n.children);
        }
    }
    strip(&mut data.tree.nodes);
    strip(&mut data.admin_tree.nodes);
    for e in &mut data.tree.trees {
        strip(&mut e.nodes);
    }
    // v0.0.39: My Bookmarks are node trees in the lists — the
    // same recursive strip as the site trees.
    for l in &mut data.admin_bookmarks.lists {
        strip(&mut l.nodes);
    }
    data.posts.posts.retain(|p| !has_example_tag(&p.tags));
    data.widgets.widgets.retain(|w| !has_example_tag(&w.tags));
    for board in &mut data.kanban.boards {
        for col in &mut board.columns {
            col.cards.retain(|c| !has_example_tag(&c.tags));
        }
    }
    for col in &mut data.kanban.columns {
        col.cards.retain(|c| !has_example_tag(&c.tags));
    }
    // CopyPasta: the shipped seed contains NO example items
    // (its seed list is empty) and CopyItem carries no tags, so
    // there is nothing identifiable as a seed example to erase.
    // v0.0.49 (item 2f, additive): RemoteShell saved commands —
    // the seeded examples are the lazy-migrated legacy groups,
    // tagged `example` since v0.0.49 — erase by the same rule.
    // User-saved commands (no example tag) are kept, as are the
    // saved hosts the examples pointed at (they are shared
    // infrastructure, not example data per se).
    data.remoteshell.saved_commands.retain(|c| !has_example_tag(&c.tags));
    data.tags.retain(|t| {
        !t.trim().trim_start_matches('#').eq_ignore_ascii_case("example")
    });
}

/// POST /admin/reset/erase-examples — admin-only. Backup first,
/// then erase only the seeded #example items, then redirect back.
async fn reset_erase_examples(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    st.data.snapshot_system_recorded_described_semantics(&crate::describe::HistoryText::from_key("desc.reset_safety_erase"), "before")?;
    st.data.update(|data| {
        apply_erase_examples(data);
        Ok(())
    })?;
    Ok(Redirect::to("/admin/tree?reset=erase#manage-reset").into_response())
}

/// POST /admin/reset/empty-trees — admin-only. Backup first,
/// then empty the three trees, then a redirect back to Manage.
async fn reset_empty_trees(State(st): State<AppState>, v: Viewer) -> Result<Response, AppError> {
    require_admin(&v)?;
    st.data.snapshot_system_recorded_described_semantics(&crate::describe::HistoryText::from_key("desc.reset_safety_empty"), "before")?;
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

/// v0.0.50 (item 4): the Backups SECTION of the unified
/// History & backups page. Before this release the Backups
/// page and the History page were two windows onto the same
/// snapshot store: History listed every snapshot as a change
/// (description + minidiff + Restore), Backups listed the
/// same snapshots again as files (size/type + Download /
/// Restore / Delete). Figa asked whether they were the same
/// thing — they were — so there is now ONE snapshot listing
/// (the History table, whose rows gained Download + Delete
/// beside Restore) and this section carries only what was
/// genuinely file-centric: the store's stats, Backup now,
/// the whole-data ZIP download, and Restore-from-ZIP upload.
/// The snapshot files themselves are the History rows above;
/// the note at the bottom says so and links back up.
fn backups_section_markup(backups: &[backup::BackupEntry]) -> Markup {
    let total_size: u64 = backups.iter().map(|b| b.size_bytes).sum();
    let newest = backups.first().map(|b| human_timestamp(&b.timestamp));
    let oldest = backups.last().map(|b| human_timestamp(&b.timestamp));
    html! {
        section id="backups" {
            div.panel-head {
                h2 { (crate::i18n::t("admin.backups_heading")) }
                span.actions {
                    a.btn href="#history" { (crate::i18n::t("admin.history")) }
                    a.btn href="/admin/tree" { (crate::i18n::t("admin.back_to_manage")) }
                }
            }
            p.muted {
                (crate::i18n::t("admin.backups_intro"))
            }
            table.history {
                tr { th { (crate::i18n::t("admin.th_total_backups")) } th { (crate::i18n::t("admin.th_total_size")) } th { (crate::i18n::t("admin.th_oldest")) } th { (crate::i18n::t("admin.th_newest")) } }
                tr {
                    td { (backups.len()) }
                    td { (format_bytes(total_size)) }
                    td { @if let Some(o) = &oldest { (o) } @else { span.muted { "—" } } }
                    td { @if let Some(n) = &newest { (n) } @else { span.muted { "—" } } }
                }
            }
            div.actions {
                div.actions-right {
                    form method="post" action="/admin/backups/now" {
                        button.btn.primary type="submit" title=(crate::i18n::t("admin.backup_now_title")) { (crate::i18n::t("admin.backup_now")) }
                    }
                    a.btn href="/admin/backup/download" { (crate::i18n::t("admin.download_backup")) }
                }
            }
            // Restore from a ZIP the user saved earlier — the
            // same plain multipart form Manage carries (the
            // shared confirm modal is asked by the delegated
            // submit handler in app.ts, form[data-ask-backup];
            // the handler snapshots the current state first and
            // lands on Manage with its restored/error banner).
            form.stack method="post" action="/admin/backup/restore" enctype="multipart/form-data" data-ask-backup="1" {
                label { (crate::i18n::t("admin.restore_from_label"))
                    input type="file" name="backup" accept=".zip" required;
                }
                div.actions {
                    span.actions-right {
                        button.btn.danger type="submit" { (crate::i18n::t("admin.restore_from_button")) }
                    }
                }
                p.muted { (crate::i18n::t("admin.restore_zip_note")) }
            }
            p.muted {
                (crate::i18n::t("admin.backups_files_note")) " "
                a href="#history" { (crate::i18n::t("admin.backups_files_link")) }
            }
        }
    }
}

#[derive(Deserialize, Default)]
struct BackupsQuery {
    restored: Option<String>,
    restore_error: Option<String>,
    /// v0.0.42: the folder a "Backup now" just wrote — the
    /// unified page banners it and highlights its row.
    backed_up: Option<String>,
}

/// GET /admin/backups — v0.0.50 (item 4): the Backups page
/// merged into the unified History & backups page, so this
/// route only redirects (303) to its #backups section. The
/// query rides along (backed_up / restored / restore_error
/// banners live on the unified page now), so every old link
/// and bookmark lands where its banner and row highlight are.
async fn backups_redirect(Query(q): Query<BackupsQuery>) -> Redirect {
    let mut target = String::from("/admin/history");
    let mut sep = '?';
    if let Some(name) = &q.backed_up {
        target.push_str(&format!("{sep}backed_up={}", url_encode(name)));
        sep = '&';
    }
    if q.restored.as_deref() == Some("1") {
        target.push_str(&format!("{sep}restored=1"));
        sep = '&';
    }
    if let Some(e) = &q.restore_error {
        target.push_str(&format!("{sep}restore_error={}", url_encode(e)));
    }
    target.push_str("#backups");
    Redirect::to(&target)
}

/// DELETE /admin/backups/{name} — delete one backup (admin-only).
/// Removes the folder or zip and writes NO new backup
/// (backup::delete_backup never snapshots). v0.0.50 (item 4):
/// returns the fresh #history-tables fragment (the unified
/// page's one snapshot listing), which htmx swaps in place.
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
            crate::trash::undo_headers(&token, &crate::i18n::tf("trash.backup_label", &[("name", &name)])),
            history_tables_fresh(&st, true),
        )),
        Err(_) => {
            backup::delete_backup(&st.cfg.data_dir, name.trim()).map_err(|e| {
                if e.to_string() == "backup not found" {
                    AppError::not_found("backup not found")
                } else {
                    AppError::bad(format!("{e:#}"))
                }
            })?;
            Ok((HeaderMap::new(), history_tables_fresh(&st, true)))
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
            .map_err(|_| AppError::bad(crate::i18n::t("admin.err_download_filename")))?;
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

/// v0.0.50 (item 4): ONE restore-a-snapshot path, shared by
/// the two restore routes below (they used to carry two
/// near-identical copies of this validation + restore, one
/// per old page). Validates the bare snapshot name, then
/// restores through the store (which snapshots the current
/// state first, so the restore can itself be undone).
/// Invalid-name / not-found stay bare errors — they mean the
/// URL itself was bad, not that a real backup failed to
/// restore; a restore failure comes back as Err(String) for
/// the caller to banner via ?restore_error=.
fn restore_snapshot_by_name(st: &AppState, name: &str) -> Result<Result<(), String>, AppError> {
    let name = name.trim();
    if name.contains('/')
        || name.contains('\\')
        || name.contains("..")
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '.' || c == '-')
    {
        return Err(AppError::bad(crate::i18n::t("admin.invalid_backup_name")));
    }
    let restored = if name.ends_with(".zip") {
        let path = st.cfg.data_dir.join("backups").join(name);
        let bytes = std::fs::read(&path).map_err(|_| AppError::not_found("backup not found"))?;
        st.data.restore_backup_zip(&bytes)
    } else {
        // Folder backup: 404 only when the folder itself is
        // missing; a validation failure inside it is a real
        // restore failure, not a 404.
        let path = st.cfg.data_dir.join("backups").join(name);
        if !path.is_dir() {
            return Err(AppError::not_found("backup not found"));
        }
        st.data.restore_backup_folder(name)
    };
    Ok(restored.map(|_| ()).map_err(|e| format!("{e:#}")))
}

/// POST /admin/backups/{name}/restore — restore one backup
/// (admin-only). v0.0.50 (item 4): lands on the unified
/// page's Backups section; the restore itself is the shared
/// restore_snapshot_by_name. The confirm modal is asked by
/// the delegated submit handler in app.ts
/// (form[data-ask-system-restore]).
async fn backup_restore_one(
    State(st): State<AppState>,
    v: Viewer,
    Path(name): Path<String>,
) -> Result<Response, AppError> {
    require_admin(&v)?;
    match restore_snapshot_by_name(&st, &name)? {
        Ok(()) => Ok(Redirect::to("/admin/history?restored=1#backups").into_response()),
        Err(e) => Ok(Redirect::to(&format!(
            "/admin/history?restore_error={}#backups",
            url_encode(&e)
        ))
        .into_response()),
    }
}

#[derive(Deserialize, Default)]
struct HistoryQuery {
    restored: Option<String>,
    restore_error: Option<String>,
    /// v0.0.50 (item 4): the folder a "Backup now" just wrote
    /// (carried over from the old Backups page's query) — the
    /// unified page banners it and highlights its History row.
    backed_up: Option<String>,
}

/// v0.0.41: ONE minidiff line for the History tables. The changed
/// content is wrapped in `.diff-hl` (light-yellow highlight in
/// panels.css) so the eye lands on it while scrolling: for a
/// `file.json: + <changed line>` line the `file.json: + ` prefix
/// stays plain and only the changed part is highlighted; a line
/// without that prefix (`file.json: removed`, `file.json: new
/// file (… lines)`, `file.json: changed`) is highlighted whole.
fn minidiff_line_markup(line: &str) -> Markup {
    html! {
        code {
            @if let Some(idx) = line.find(": + ") {
                (&line[..idx + 4]) span.diff-hl { (&line[idx + 4..]) }
            } @else {
                span.diff-hl { (line) }
            }
        }
        br;
    }
}

/// v0.0.41: the two History tables (system backups + per-file
/// tree snapshots), shared by `history_page` and
/// `history_fragment` — they used to each carry ~200 lines of
/// duplicated maud markup and had already drifted once, so there
/// is now exactly ONE rendering of them. The page wraps this in
/// the shell; the fragment returns it bare for the in-place
/// `ad4:changed` refresh.
fn history_tables_markup(
    backups: &[backup::BackupEntry],
    snaps: &[String],
    snap_descriptions: &HashMap<String, crate::describe::HistoryText>,
    is_admin: bool,
    highlight: Option<&str>,
) -> Markup {
    html! {
        div id="history-tables" {
            @if backups.is_empty() { p.muted { (crate::i18n::t("admin.history_no_backups")) } }
            table.history {
                tr { th { (crate::i18n::t("admin.th_backup")) } th { (crate::i18n::t("admin.th_files")) } th { (crate::i18n::t("admin.th_size")) } th { (crate::i18n::t("admin.th_what_changed")) } th {} }
                @for b in backups {
                    tr class=[(highlight == Some(b.name.as_str())).then_some("backup-fresh")] {
                        td { code { (b.timestamp) } br; span.muted { (b.name) } br; span.muted { (crate::i18n::t("admin.th_app_version")) ": " (b.app_version) } }
                        td { (b.file_count) }
                        td { (format!("{:.1} KB", b.size_bytes as f64 / 1024.0)) }
                        td {
                            // v0.0.39: the plain-language
                            // description FIRST — it says in
                            // words what happened; the minidiff
                            // below stays for anyone who wants
                            // the raw lines.
                            @if b.description.is_empty() {
                                p.history-desc.muted { (crate::i18n::t("admin.history_no_desc")) }
                            } @else {
                                // v0.0.77: ONLY the viewing
                                // browser's language (old
                                // bilingual sync entries are
                                // split inside render()).
                                p.history-desc { strong { (b.description.render()) } }
                            }
                            // v0.0.41: backups written by a
                            // mutation hold the state from BEFORE
                            // the described change (semantics
                            // "before"), so Restore undoes it.
                            // Anything else with a description
                            // (a manual “Backup now”, a reset
                            // pre-backup, or a legacy backup from
                            // ≤v0.0.40) was taken AFTER the change
                            // it names — say so plainly, so nobody
                            // expects Restore to undo it.
                            @if b.semantics != "before" && !b.description.is_empty() {
                                p.history-desc.muted { (crate::i18n::t("admin.history_after_note")) }
                            }
                            @if b.minidiff.is_empty() { span.muted { "—" } }
                            @else {
                                @for line in &b.minidiff { (minidiff_line_markup(line)) }
                            }
                        }
                        td {
                            @if is_admin {
                                // v0.0.50 (item 4): this row IS the
                                // snapshot file (the old Backups
                                // page listed the same folders a
                                // second time), so its file
                                // actions live here beside Restore:
                                // Download (a zip of this one
                                // snapshot) and Delete (trash +
                                // Undo, swapping #history-tables).
                                div.actions {
                                    div.actions-right {
                                        // Plain form (full-page POST
                                        // back here). The shared
                                        // confirm modal is asked by
                                        // the delegated submit handler
                                        // in app.ts
                                        // (form[data-ask-system-restore]).
                                        // The button label says what
                                        // kind of backup this row is.
                                        form method="post" action="/admin/history/restore-backup" data-ask-system-restore="1" {
                                            input type="hidden" name="name" value=(b.name);
                                            @if b.is_folder {
                                                button.btn.small type="submit" { (crate::i18n::t("admin.restore_folder")) }
                                            } @else {
                                                button.btn.small type="submit" { (crate::i18n::t("admin.restore_zip")) }
                                            }
                                        }
                                        a.btn.small href=(format!("/admin/backups/{}/download", b.name)) title=(crate::i18n::tf("admin.download_backup_title", &[("name", &b.name)])) { (crate::i18n::t("admin.download_short")) }
                                        button.btn.small.danger type="button" title=(crate::i18n::tf("admin.delete_backup_title", &[("name", &b.name)]))
                                            hx-delete=(format!("/admin/backups/{}", b.name)) hx-target="#history-tables" hx-swap="outerHTML"
                                            hx-on--confirm=[Some(ask_then_issue(&crate::i18n::t("admin.delete_backup_q"), &crate::i18n::tf("admin.delete_backup_confirm", &[("name", &b.name)])))]
                                            hx-on--response-error=(ERROR_TOAST) { (crate::i18n::t("admin.delete_x")) }
                                    }
                                }
                            } @else { span.muted { (crate::i18n::t("admin.admin_only")) } }
                        }
                    }
                }
            }
            h2 { (crate::i18n::t("admin.history_per_file")) }
            p.muted { (crate::i18n::t("admin.history_per_file_note")) }
            @if snaps.is_empty() { p.muted { (crate::i18n::t("admin.history_no_snaps")) } }
            table.history {
                tr { th { (crate::i18n::t("admin.th_snapshot")) } th { (crate::i18n::t("admin.th_what_changed")) } th {} }
                @for s in snaps {
                    tr {
                        td { code { (s) } }
                        td {
                            @if let Some(d) = snap_descriptions.get(s) {
                                span.history-desc { (d.render()) }
                            } @else {
                                span.history-desc.muted { (crate::i18n::t("admin.history_snap_no_desc")) }
                            }
                        }
                        td {
                            @if is_admin {
                                // Plain form (full-page POST back to
                                // /admin/tree). The shared confirm
                                // modal is asked by the delegated
                                // submit handler in app.ts
                                // (form[data-ask-restore]) — no
                                // inline handler on the form.
                                form method="post" action="/admin/history/restore" data-ask-restore="1" {
                                    input type="hidden" name="name" value=(s);
                                    button.btn.small type="submit" { (crate::i18n::t("admin.restore")) }
                                }
                            } @else { span.muted { (crate::i18n::t("admin.admin_only")) } }
                        }
                    }
                }
            }
        }
    }
}

/// v0.0.50 (item 4): the #history-tables fragment re-rendered
/// from live state — shared by the fragment endpoint and the
/// backup-delete swap, so both always render the same tables.
fn history_tables_fresh(st: &AppState, is_admin: bool) -> Markup {
    let backups = backup::list_backups(&st.cfg.data_dir);
    let snaps = st.tree.history();
    let snap_descriptions = st.data.history_descriptions();
    history_tables_markup(&backups, &snaps, &snap_descriptions, is_admin, None)
}

/// GET /admin/history — v0.0.50 (item 4): the unified
/// History & backups page. History and Backups were always
/// two windows onto the same snapshot store (every mutation
/// writes a BEFORE snapshot with a description + minidiff;
/// "Backup now" writes an exact one), so they are one page
/// now, History first — Figa's favourite view leads:
///   * History: the change list exactly as before
///     (descriptions, minidiffs, Restore per row = the quick
///     undo, live refresh), and each row now also carries
///     its snapshot file's Download + Delete;
///   * Backups (admin-only section below): the file
///     operations — Backup now, whole-data ZIP download,
///     Restore-from-ZIP upload, and the store's stats.
/// The old /admin/backups route redirects here (#backups).
/// Gate unchanged: editors (can_edit) see History with
/// Restore admin-only per row; the Backups section and the
/// per-row file actions render for admins only, exactly the
/// old Backups page's gate.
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
    // v0.0.39: per-snapshot plain-language descriptions.
    let snap_descriptions = st.data.history_descriptions();
    layout::shell(
        &st,
        &v,
        Shell { title: &crate::i18n::t("admin.history_backups_heading"), current: "/admin/history", search_index: None, async_css: false, frame_page: false },
        html! {
            main.wide {
                div.panel-head { h1 { (crate::i18n::t("admin.history_backups_heading")) } span.actions { a.btn href="#history" { (crate::i18n::t("admin.history")) } @if v.is_admin() { a.btn href="#backups" { (crate::i18n::t("admin.backups_heading")) } } a.btn href="/admin/tree" { (crate::i18n::t("admin.back_to_manage")) } } }
                @if q.restored.as_deref() == Some("1") {
                    div.banner { strong { (crate::i18n::t("admin.banner_restored")) } (crate::i18n::t("admin.banner_restored_text_history")) }
                }
                // v0.0.6 §14 — a failed restore redirects back here
                // with ?restore_error=… (its banner) instead of a
                // bare error page.
                @if let Some(e) = &q.restore_error {
                    div.banner.error { strong { (crate::i18n::t("admin.restore_failed")) } (e) (crate::i18n::t("admin.nothing_changed")) }
                }
                @if let Some(name) = &q.backed_up {
                    div.banner { strong { (crate::i18n::t("admin.banner_backup_written")) } (crate::i18n::tf("admin.banner_written_text", &[("name", name)])) }
                }
                p.muted {
                    (crate::i18n::t("admin.history_backups_explainer"))
                }
                section id="history" {
                    div.panel-head { h2 { (crate::i18n::t("admin.history")) } @if v.is_admin() { span.actions { a.btn href="#backups" { (crate::i18n::t("admin.backups_heading")) } } } }
                    p.muted {
                        (crate::i18n::t("admin.history_intro"))
                    }
                    // v0.0.40: the two tables live in
                    // #history-tables, which the page re-fetches
                    // in place when an `ad4:changed` event fires
                    // (a navbar CRUD while sitting on this page)
                    // — see history_fragment and the listener in
                    // app.ts. The tables themselves are rendered
                    // by the shared history_tables_markup (also
                    // used by the fragment and the backup-delete
                    // swap), so they can never drift apart.
                    (history_tables_markup(&backups, &snaps, &snap_descriptions, v.is_admin(), q.backed_up.as_deref()))
                }
                @if v.is_admin() {
                    (backups_section_markup(&backups))
                }
            }
        },
    )
    .into_response()
}

/// GET /admin/history/fragment — v0.0.40: just the
/// `#history-tables` block of the history page, for the page's
/// own event-driven refresh (app.ts dispatches `ad4:changed`
/// after navbar CRUD; the history page listens and swaps this
/// fragment in — no polling). Same gate as the page. The
/// restore forms inside are plain forms whose confirm +
/// submit handling is document-delegated in app.ts, so a
/// swapped-in row's Restore works immediately.
async fn history_fragment(State(st): State<AppState>, v: Viewer) -> Response {
    if !v.can_edit() {
        return AppError::forbidden().into_response();
    }
    // v0.0.41: rendered by the same shared markup as the page
    // itself (via history_tables_fresh), so the fragment is by
    // construction identical to the page's tables.
    history_tables_fresh(&st, v.is_admin()).into_response()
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

/// POST /admin/history/restore-backup — restore a whole system
/// backup (§10): a v3.3 folder (restore from the folder) or a
/// legacy v3.2 `.zip` (restore from the zip bytes). v0.0.50
/// (item 4): the validation + restore is the shared
/// restore_snapshot_by_name (the two old pages each carried a
/// copy); this route keeps its History-row landing.
async fn history_restore_backup(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<RestoreBackupForm>,
) -> Result<Redirect, AppError> {
    require_admin(&v)?;
    match restore_snapshot_by_name(&st, &f.name)? {
        Ok(()) => Ok(Redirect::to("/admin/history?restored=1")),
        Err(e) => Ok(Redirect::to(&format!(
            "/admin/history?restore_error={}",
            url_encode(&e)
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
            main_host: None,
            default_site_board: None,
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
        // v0.0.40: shortcut create is undoable, so the redirect
        // now carries the undo token (it used to be the bare
        // "/admin/tree#manage-help"). Assert the new contract:
        // same target + fragment, with undo params in between.
        let loc = res.headers().get("location").and_then(|v| v.to_str().ok()).unwrap_or("");
        assert!(
            loc.starts_with("/admin/tree?undo=") && loc.contains("&undo_action=add") && loc.ends_with("#manage-help"),
            "shortcut create must redirect to the tree with an undo token, got: {loc}"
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
            main_host: None,
            default_site_board: None,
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
        // v0.0.40: same undo-carrying redirect as the "d" test
        // above (was the bare "/admin/tree#manage-help").
        let loc = res.headers().get("location").and_then(|v| v.to_str().ok()).unwrap_or("");
        assert!(
            loc.starts_with("/admin/tree?undo=") && loc.contains("&undo_action=add") && loc.ends_with("#manage-help"),
            "shortcut create must redirect to the tree with an undo token, got: {loc}"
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
            main_host: None,
            default_site_board: None,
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
        // v0.0.38: renamed built-ins + a renamed default bookmark
        // list and one cloned list — "reset to empty trees" must
        // restore the default names and clear the lists, while
        // the clone tree above keeps name and nodes.
        for e in v["tree"]["trees"].as_array_mut().unwrap() {
            if e["id"] == "bookmarks" { e["name"] = serde_json::json!("Renamed Links"); }
            if e["id"] == "admin" { e["name"] = serde_json::json!("Renamed Ops"); }
        }
        v["admin_bookmarks"]["lists"] = serde_json::json!([
            {"id": "default", "username": "admin", "name": "Renamed Mine"},
            {"id": "list1", "username": "admin", "name": "Trips"}
        ]);
        v["admin_bookmarks"]["bookmarks"].as_array_mut().unwrap().push(serde_json::json!({
            "id": "zzz-c", "username": "admin", "title": "ZZZ Listed",
            "url": "https://zzz.example", "comments": "", "tags": [],
            "pinned": false, "updated_at": "", "icon": null, "custom_icon": null,
            "list_id": "list1"
        }));
        // Sections a reset must NOT touch (custom values, so a
        // clobber would show up as a changed value, not just a
        // missing key).
        v["site"]["site_title"] = serde_json::json!("custom-title");
        v["users"]["users"][0]["password"] = serde_json::json!("changed-pw");
        v["apps"][0]["name"] = serde_json::json!("Custom App");
        v["ad"]["domain"] = serde_json::json!("corp.local");
        v["dns_dhcp"]["domain"] = serde_json::json!("corp.local");
        // v0.0.37: kanban columns live under boards[0] now.
        v["kanban"]["boards"][0]["columns"][0]["title"] = serde_json::json!("Custom column");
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
        // Everything else is byte-for-byte the mutated input —
        // EXCEPT remoteshell (v0.0.49 item 2f: the reset now
        // restores its seeded examples, so it leaves UNTOUCHED
        // for this one test and is asserted separately below).
        for key in UNTOUCHED.iter().filter(|k| **k != "remoteshell") {
            assert_eq!(after[key], before[key], "reset to seed must not touch `{key}`");
        }
        // v0.0.49 (item 2f): the RemoteShell seeded examples are
        // restored — the ZZZ group name is gone, the migrated
        // seed commands are back (all tagged `example`, pointing
        // at hosts that exist), and the rest of the section
        // (timeout, jobs) is byte-for-byte the mutated input.
        let rs = &after["remoteshell"];
        assert!(!serde_json::to_string(&rs["groups"]).unwrap().contains("ZZZ"), "seed groups restored");
        let cmds = rs["saved_commands"].as_array().unwrap();
        assert_eq!(cmds.len(), 8, "the 8 migrated seed commands are restored");
        assert!(cmds.iter().all(|c| c["tags"].as_array().unwrap().iter().any(|t| t == "example")), "restored seed commands carry the example tag");
        let host_ids: Vec<&str> = rs["hosts"].as_array().unwrap().iter().map(|h| h["id"].as_str().unwrap()).collect();
        assert!(cmds.iter().all(|c| host_ids.contains(&c["target_host"].as_str().unwrap())), "every restored command points at a host that exists");
        assert_eq!(rs["timeout_sec"], before["remoteshell"]["timeout_sec"], "run timeout untouched by the reset");
        assert_eq!(rs["jobs"], before["remoteshell"]["jobs"], "job history untouched by the reset");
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
        assert_eq!(clone["name"], "Clone", "clone name untouched");
        // v0.0.38: the default trees get their NAMES back, and
        // the per-user bookmark lists are cleared with the
        // bookmarks (the default list's rename override too).
        let reg = after["tree"]["trees"].as_array().unwrap();
        assert_eq!(reg.iter().find(|e| e["id"] == "bookmarks").unwrap()["name"], "Bookmarks", "Bookmarks name restored");
        assert_eq!(reg.iter().find(|e| e["id"] == "admin").unwrap()["name"], "Administrative", "Administrative name restored");
        assert!(after["admin_bookmarks"]["lists"].as_array().unwrap().is_empty(), "bookmark lists cleared");
        // Every other section — including the custom posts,
        // widgets and tags — is byte-for-byte the mutated input.
        for key in UNTOUCHED {
            assert_eq!(after[key], before[key], "empty trees must not touch `{key}`");
        }
        assert_eq!(after["posts"]["posts"][0]["title"], "ZZZ Custom post", "posts untouched");
        assert_eq!(after["widgets"]["widgets"][0]["title"], "ZZZ Custom widget", "widgets untouched");
        assert!(after["tags"].as_array().unwrap().iter().any(|t| t == "#zzz"), "tags untouched");
    }

    /// v0.0.37: erase-examples removes ONLY #example-tagged items
    /// (trees recursively, bookmarks, posts, widgets, kanban
    /// cards, the site tag list) and keeps everything else —
    /// including a custom node/post/widget and the folder that
    /// held an example.
    #[test]
    fn erase_examples_removes_only_tagged_items() {
        let mut data: AdmindashData =
            serde_json::from_value(mutated_seed_value()).unwrap();
        // The mutated seed's markers carry no example tag; add
        // one example card to the kanban board too.
        data.kanban.normalise_boards();
        data.kanban.boards[0].columns[0].cards.push(crate::model::KanbanCard {
            id: "kb-custom".into(),
            title: "Keep me".into(),
            tags: vec!["work".into()],
            ..Default::default()
        });
        // v0.0.49 (item 2f): one seeded-example RemoteShell saved
        // command (erased) and one user-saved command (kept).
        data.remoteshell.saved_commands = vec![
            crate::model::SavedCommand { id: "rs-ex".into(), label: "Seed example".into(), tags: vec!["example".into()], ..Default::default() },
            crate::model::SavedCommand { id: "rs-keep".into(), label: "Mine".into(), tags: vec!["daily".into()], ..Default::default() },
        ];
        apply_erase_examples(&mut data);
        let after: serde_json::Value = serde_json::to_value(&data).unwrap();
        // Seed tree nodes are all tagged example: the Bookmarks
        // tree keeps ONLY the untagged ZZZ marker.
        let titles: Vec<&str> = after["tree"]["nodes"].as_array().unwrap()
            .iter().map(|n| n["title"].as_str().unwrap()).collect();
        assert_eq!(titles, vec!["ZZZ Custom"], "only the untagged marker survives in the tree: {titles:?}");
        assert!(after["posts"]["posts"].as_array().unwrap().is_empty(), "seed post was tagged example");
        assert!(after["widgets"]["widgets"].as_array().unwrap().is_empty(), "seed widgets were tagged example");
        assert!(!after["tags"].as_array().unwrap().iter().any(|x| x == "#example"), "#example tag removed from the site list");
        assert!(after["tags"].as_array().unwrap().iter().any(|x| x == "#zzz"), "custom tag kept");
        let cards = &after["kanban"]["boards"][0]["columns"][0]["cards"];
        assert!(cards.as_array().unwrap().iter().all(|c| c["title"] != "Welcome to the Kanban board"), "example kanban cards removed");
        assert!(cards.as_array().unwrap().iter().any(|c| c["title"] == "Keep me"), "untagged kanban card kept");
        // v0.0.49 (item 2f): the #example RemoteShell saved
        // command is erased, the user's own is kept.
        let rs_cmds = after["remoteshell"]["saved_commands"].as_array().unwrap();
        assert_eq!(rs_cmds.len(), 1, "only the user-saved RemoteShell command survives the erase");
        assert_eq!(rs_cmds[0]["label"], "Mine", "the kept RemoteShell command is the untagged one");
        assert_eq!(after["site"]["site_title"], "custom-title", "site settings untouched");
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
                // v0.0.39: My Bookmarks live as nodes in lists.
                data.admin_bookmarks.lists.push(crate::bookmarks::UserBookmarkList {
                    id: "default".into(),
                    username: "admin".into(),
                    name: "My Bookmarks".into(),
                    nodes: vec![crate::model::Node::new("ZZZ Bookmark")],
                    expand_by_default: false,
                    show_in_navbar: false,
                    show_in_buttonboard: false,
                    autosort: true,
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

    /// v0.0.38: tree rename / clone / delete data safety — a
    /// rename changes ONLY the registry name (nodes untouched),
    /// an Administrative clone stays logged-in-only, deleting a
    /// clone removes exactly that tree, and deleting a built-in
    /// is refused with the data intact.
    #[tokio::test]
    async fn tree_rename_and_delete_are_data_safe() {
        use axum::http::StatusCode;
        use tower::ServiceExt;
        let (dir, st) = reset_test_state();
        let titles_of = |st: &crate::AppState, sel: &TreeSel| -> Vec<String> {
            nodes_of(st, sel).iter().map(|n| n.title.clone()).collect()
        };
        let bm_before = titles_of(&st, &TreeSel::Bookmarks);
        let ad_before = titles_of(&st, &TreeSel::Administrative);

        // Rename Bookmarks: name changes, nodes do not.
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(&st, "/admin/trees/bookmarks/rename", "name=Links%20Shelf"))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER, "rename redirects");
        let reg = registry_of(&st);
        assert_eq!(
            reg.iter().find(|e| e.id == "bookmarks").unwrap().name,
            "Links Shelf",
            "the rename lands in the registry"
        );
        assert_eq!(titles_of(&st, &TreeSel::Bookmarks), bm_before, "rename moves no nodes");
        assert_eq!(titles_of(&st, &TreeSel::Administrative), ad_before, "the other tree is untouched");

        // Clone Administrative: the clone is logged-in-only.
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(&st, "/admin/trees/admin/clone", "name=Ops%20Copy"))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER, "clone redirects");
        let reg = registry_of(&st);
        let clone = reg.iter().find(|e| e.name == "Ops Copy").expect("clone registered").clone();
        assert!(clone.admin_only, "an Administrative clone stays logged-in-only");
        assert_eq!(titles_of(&st, &TreeSel::Clone(clone.id.clone())), ad_before, "clone carries the nodes");

        // Delete the clone: only it goes away.
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(&st, &format!("/admin/trees/{}/delete", clone.id), ""))
            .await
            .unwrap();
        assert!(res.status().is_success(), "clone delete succeeds: {}", res.status());
        let reg = registry_of(&st);
        assert!(reg.iter().all(|e| e.id != clone.id), "the clone is gone");
        assert_eq!(titles_of(&st, &TreeSel::Bookmarks), bm_before, "Bookmarks intact after clone delete");
        assert_eq!(titles_of(&st, &TreeSel::Administrative), ad_before, "Administrative intact after clone delete");

        // Delete a built-in: refused, data intact.
        let res = crate::router(st.clone())
            .oneshot(admin_form_post(&st, "/admin/trees/bookmarks/delete", ""))
            .await
            .unwrap();
        assert!(!res.status().is_success(), "built-in delete is refused: {}", res.status());
        assert_eq!(titles_of(&st, &TreeSel::Bookmarks), bm_before, "built-in intact after refused delete");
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
                "username=admin3&group=admin",
            ))
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK, "user clone must succeed");
        let users = st.users.get().users.clone();
        let copy = users
            .iter()
            .find(|u| u.username == "admin3")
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






