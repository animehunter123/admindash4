//! Button Board (v0.0.28 refactor): moved here from pages.rs,
//! unchanged. The home-page panel (`home_buttonboard_panel`,
//! called by `pages::home`) and the full `/buttonboard` page +
//! Tag Editor + autosort API live here; both render from the
//! same two trees (Bookmarks + Administrative) as the navbar.

use axum::extract::State;
use maud::{Markup, html};
use serde_json::{Value, json};
use std::collections::HashSet;

use crate::{
    AppState,
    auth::Viewer,
    bookmarks::UserBookmark,
    layout,
    model::{self, Node},
    pages::{search_index, visible_clones},
};

/// One home-page Button Board tile (v0.0.22, v0.0.27 §7): the
/// compact tile the home panel renders for a top-level node.
/// `admin` marks the Administrative list. A folder — Bookmarks or
/// Administrative — links to /buttonboard, where it drills in
/// (v0.0.36 item 8: the home board must show the same buttons, in
/// the same order, as the navbar, and the navbar shows admin
/// folders; before this an Administrative folder rendered no tile
/// at all, so the whole Administrative tree was missing from the
/// home board). A leaf admin link shows with the shield icon.
/// A node with no destination at all renders nothing.
fn home_bb_tile(n: &Node, admin: bool) -> Markup {
    // v0.0.27 §10: the "new" badge on home-panel tiles too.
    let new_badge = if n.is_new_active() {
        html! { span.new-badge title=(n.new_until_label().map(|u| format!("New until {u}")).unwrap_or_default()) { "new" } }
    } else {
        html! {}
    };
    let href = n.url.clone().unwrap_or_default();
    if admin {
        if !n.children.is_empty() {
            return html! {
                a.bb-btn href="/buttonboard" title=(n.title.as_str()) style="min-height:4.2rem;padding:.5rem" {
                    (crate::layout::icon(n.icon.as_deref().unwrap_or("folder")))
                    span.bb-btn-label { (n.title) (new_badge) }
                }
            };
        }
        if !href.is_empty() {
            return html! {
                a.bb-btn href=(href.as_str()) title=(n.title.as_str()) style="min-height:4.2rem;padding:.5rem" {
                    (crate::layout::icon(n.icon.as_deref().unwrap_or("shield")))
                    span.bb-btn-label { (n.title) (new_badge) }
                }
            };
        }
        return html! {};
    }
    if !n.children.is_empty() {
        return html! {
            a.bb-btn href="/buttonboard" title=(n.title.as_str()) style="min-height:4.2rem;padding:.5rem" {
                (crate::layout::icon(n.icon.as_deref().unwrap_or("folder")))
                span.bb-btn-label { (n.title) (new_badge) }
            }
        };
    }
    if let Some(ref wid) = n.widget_id {
        return html! {
            button.bb-btn type="button" data-widget-id=(wid.as_str()) title=(n.title.as_str()) style="min-height:4.2rem;padding:.5rem" {
                (crate::layout::icon(n.icon.as_deref().unwrap_or("zap")))
                span.bb-btn-label { (n.title) (new_badge) }
            }
        };
    }
    if n.kind == model::NodeKind::Js {
        return html! {
            button.bb-btn type="button" data-navjs-id=(n.id.as_str()) title=(n.title.as_str()) style="min-height:4.2rem;padding:.5rem" {
                (crate::layout::icon(n.icon.as_deref().unwrap_or("zap")))
                span.bb-btn-label { (n.title) (new_badge) }
            }
        };
    }
    if !href.is_empty() {
        return html! {
            a.bb-btn href=(href.as_str()) target=[n.new_window.then_some("_blank")] title=(n.title.as_str()) style="min-height:4.2rem;padding:.5rem" {
                (crate::layout::icon(n.icon.as_deref().unwrap_or("link")))
                span.bb-btn-label { (n.title) (new_badge) }
            }
        };
    }
    html! {}
}

/// Compact Button Board section for the home page (v0.0.22). Same
/// underlying trees as /buttonboard and the navbar — one data source.
pub(crate) fn home_buttonboard_panel(st: &AppState, v: &Viewer) -> Markup {
    let tree = st.tree.get();
    let admin = st.admin_tree.get();
    // v0.0.27 §7: "Open full Board by default" (site setting,
    // Manage → Site settings, default ON — see model.rs
    // `SiteConfig::buttonboard_open_full_default`; the setting
    // already existed and already defaulted on, so v0.0.36 item 8
    // changes the rendering, not the default). The three lists
    // below are the navbar's own order — Bookmarks, then
    // Administrative (logged in only), then clones, each in stored
    // tree order, non-dividers with `in_navbar` set — exactly the
    // nodes layout.rs renders in the nav dropdowns (the same
    // filter, so the board can never drift from the navbar).
    let open_full = st.site.get().buttonboard_open_full_default;
    let bm: Vec<&Node> = tree
        .nodes
        .iter()
        .filter(|n| n.kind != model::NodeKind::Divider && n.in_navbar)
        .collect();
    let ad: Vec<&Node> = if v.logged_in() {
        admin
            .nodes
            .iter()
            .filter(|n| n.kind != model::NodeKind::Divider && n.in_navbar)
            .collect()
    } else {
        vec![]
    };
    // v0.0.27 §11: cloned trees add their top-level tiles to the
    // same grid — public clones for everyone, admin-only clones
    // logged-in only. A clone folder links to /buttonboard like a
    // Bookmarks folder; an admin-only clone's folders do the same
    // (v0.0.36 item 8: admin folders render a tile now — see
    // `home_bb_tile`).
    let mut reg = tree.trees.clone();
    model::ensure_tree_registry(&mut reg);
    let clone_tiles: Vec<(&Node, bool)> = reg
        .iter()
        .filter(|e| !e.builtin)
        .filter(|e| !e.admin_only || v.logged_in())
        .flat_map(|e| e.nodes.iter().map(move |n| (n, e.admin_only)))
        .filter(|(n, _)| n.kind != model::NodeKind::Divider && n.in_navbar)
        .collect();
    // v0.0.36 item 8: ON (the default) the home board IS the full
    // board, in place — ONE grid with every tile in navbar order,
    // no <details>, no click. The old ON shape split the board
    // into a 12/6 main grid plus an open <details> holding the
    // rest, so a 13th Bookmark rendered AFTER the Administrative
    // tiles (and after the clones) — the board's order was not the
    // navbar's order — and the board still needed its "Show all"
    // summary to make sense. The "Open full board" link to
    // /buttonboard stays: that page is where folders drill in and
    // the Tag Editor lives, so the link is a live navigation, not
    // a dead control.
    if open_full {
        return html! {
            div.panel-head {
                h2 { "Button Board" }
                a.btn.small href="/buttonboard" { "Open full board" }
            }
            div.bb-grid style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:.5rem;padding:.25rem 0 1rem" {
                @for n in &bm {
                    (home_bb_tile(n, false))
                }
                @for n in &ad {
                    (home_bb_tile(n, true))
                }
                @for (n, admin_only) in &clone_tiles {
                    (home_bb_tile(n, *admin_only))
                }
            }
        };
    }
    // OFF: the collapsed subset view, unchanged — only the first
    // 12 Bookmarks + 6 Administrative show, the rest sit in the
    // closed <details> under a "Show all (N more)" control. This
    // is how the collapsed state stays reachable: uncheck "Open
    // full Board by default" in Manage → Site settings. A native
    // disclosure, no JS, so it works with no-JS too. The cut
    // (12 / 6) counts nodes, exactly as the old `.take()` did — a
    // node with no destination still consumes its slot. Clones
    // render in full (not cut by the 12/6 rule): a clone is a tree
    // the admin deliberately made, and its tiles belong on the
    // board.
    let bm_shown = bm.len().min(12);
    let ad_shown = ad.len().min(6);
    let extra = (bm.len() - bm_shown) + (ad.len() - ad_shown);
    html! {
        div.panel-head {
            h2 { "Button Board" }
            a.btn.small href="/buttonboard" { "Open full board" }
        }
        div.bb-grid style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:.5rem;padding:.25rem 0 1rem" {
            @for n in &bm[..bm_shown] {
                (home_bb_tile(n, false))
            }
            @for n in &ad[..ad_shown] {
                (home_bb_tile(n, true))
            }
            @for (n, admin_only) in &clone_tiles {
                (home_bb_tile(n, *admin_only))
            }
        }
        @if extra > 0 {
            // A native disclosure, no JS. Measured in Chromium:
            // closed <details> content is genuinely hidden (the
            // element is summary-height only, `checkVisibility()`
            // is false, it is not hit-testable) — but it KEEPS
            // layout boxes, so `offsetParent` / `getClientRects`
            // still report it: a test for "hidden" must use
            // `checkVisibility()`, not offsetParent (see the
            // buttonboard-modal harness).
            details.bb-home-more {
                summary { "Show all (" (extra) " more)" }
                div.bb-grid style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:.5rem;padding:.25rem 0 1rem" {
                    @for n in &bm[bm_shown..] {
                        (home_bb_tile(n, false))
                    }
                    @for n in &ad[ad_shown..] {
                        (home_bb_tile(n, true))
                    }
                }
            }
        }
    }
}

/// The canonical key of a tag for the Tag Editor: node tags are
/// stored bare (`rust`), the site tag list carries the `#`
/// (`#rust`) — both spellings are the same tag (v0.0.23).
fn tag_key(s: &str) -> String {
    s.trim().trim_start_matches('#').to_lowercase()
}

/// Every tag in use across BOTH trees, with its node count —
/// the Tag Editor's data (v0.0.23). Site-list tags with no nodes
/// are included with count 0.
fn collect_tags(st: &AppState) -> Vec<(String, usize, bool)> {
    let mut counts: std::collections::BTreeMap<String, (String, usize)> =
        std::collections::BTreeMap::new();
    fn walk(nodes: &[Node], counts: &mut std::collections::BTreeMap<String, (String, usize)>) {
        for n in nodes {
            for t in &n.tags {
                let k = tag_key(t);
                if k.is_empty() {
                    continue;
                }
                let e = counts
                    .entry(k)
                    .or_insert_with(|| (t.trim_start_matches('#').to_string(), 0));
                e.1 += 1;
            }
            walk(&n.children, counts);
        }
    }
    walk(&st.tree.get().nodes, &mut counts);
    walk(&st.admin_tree.get().nodes, &mut counts);
    let listed: HashSet<String> = st.data.get().tags.iter().map(|t| tag_key(t)).collect();
    for t in &st.data.get().tags {
        let k = tag_key(t);
        if !k.is_empty() {
            counts
                .entry(k)
                .or_insert_with(|| (t.trim_start_matches('#').to_string(), 0));
        }
    }
    counts
        .into_iter()
        .map(|(k, (name, count))| (name, count, listed.contains(&k)))
        .collect()
}

/// GET /buttonboard/tags — the Tag Editor's list (editors only).
pub async fn buttonboard_tags(
    State(st): State<AppState>,
    v: Viewer,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    if !v.can_edit() {
        return Err(crate::error::AppError::forbidden());
    }
    let tags: Vec<Value> = collect_tags(&st)
        .into_iter()
        .map(|(tag, count, in_list)| json!({ "tag": tag, "count": count, "in_list": in_list }))
        .collect();
    Ok(axum::Json(json!({ "tags": tags })))
}

/// Rewrite one tag across both trees (rename when `to` is Some,
/// delete when None). Each location keeps its own spelling
/// convention: node tags stay bare, the site list keeps its `#`.
fn rewrite_tag(
    st: &AppState,
    from_key: &str,
    to: Option<&str>,
) -> Result<(), crate::error::AppError> {
    fn walk(nodes: &mut [Node], from_key: &str, to: Option<&str>) {
        for n in nodes.iter_mut() {
            match to {
                // Rename in place (the dedup pass after the loop
                // merges it with an existing spelling of the new
                // tag on the same item).
                Some(new) => {
                    for t in n.tags.iter_mut() {
                        if tag_key(t) == from_key {
                            *t = new.to_string();
                        }
                    }
                    let mut seen = HashSet::new();
                    n.tags.retain(|t| seen.insert(tag_key(t)));
                }
                None => n.tags.retain(|t| tag_key(t) != from_key),
            }
            walk(&mut n.children, from_key, to);
        }
    }
    st.tree.update(|t| {
        walk(&mut t.nodes, from_key, to);
        Ok(())
    })?;
    st.admin_tree.update(|t| {
        walk(&mut t.nodes, from_key, to);
        Ok(())
    })?;
    st.data.update(|data| {
        match to {
            Some(new) => {
                for t in data.tags.iter_mut() {
                    if tag_key(t) == from_key {
                        *t = format!("#{new}");
                    }
                }
                let mut seen = HashSet::new();
                data.tags.retain(|t| seen.insert(tag_key(t)));
            }
            None => data.tags.retain(|t| tag_key(t) != from_key),
        }
        Ok(())
    })?;
    Ok(())
}

#[derive(serde::Deserialize)]
pub struct TagRenameForm {
    from: String,
    to: String,
}

#[derive(serde::Deserialize)]
pub struct TagNameForm {
    tag: String,
}

/// POST /buttonboard/tags/rename {from, to} — rename a tag in
/// both trees + the site tag list (v0.0.23, the admindash3 Tag
/// Editor behaviour).
pub async fn buttonboard_tag_rename(
    State(st): State<AppState>,
    v: Viewer,
    axum::Json(f): axum::Json<TagRenameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    if !v.can_edit() {
        return Err(crate::error::AppError::forbidden());
    }
    let from = tag_key(&f.from);
    let to = f.to.trim().trim_start_matches('#').to_string();
    if from.is_empty() || to.is_empty() || to.contains(char::is_whitespace) {
        return Err(crate::error::AppError::bad(
            "Give the new tag as one word, e.g. rust or #rust.",
        ));
    }
    if from == tag_key(&to) {
        return Ok(axum::Json(json!({ "ok": true })));
    }
    rewrite_tag(&st, &from, Some(&to))?;
    Ok(axum::Json(json!({ "ok": true })))
}

/// POST /buttonboard/tags/delete {tag} — remove a tag everywhere.
pub async fn buttonboard_tag_delete(
    State(st): State<AppState>,
    v: Viewer,
    axum::Json(f): axum::Json<TagNameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    if !v.can_edit() {
        return Err(crate::error::AppError::forbidden());
    }
    let key = tag_key(&f.tag);
    if key.is_empty() {
        return Err(crate::error::AppError::bad("Which tag?"));
    }
    // v0.0.30 §undo-delete: a tag delete touches every node that
    // carries the tag, in both trees — so the stash is the tag
    // itself plus the (tree, node-id) list it was removed from.
    // Undo re-adds the tag to exactly those nodes (and to the site
    // tag list), and to no others.
    let tag_label = format!("#{key}");
    let nodes = collect_tag_nodes(&st, &key);
    let token = crate::trash::stash(
        &st,
        "buttonboard-tag",
        &format!("Tag {tag_label}"),
        serde_json::json!({ "tag": tag_label, "nodes": nodes }),
        serde_json::json!({}),
    )?;
    rewrite_tag(&st, &key, None)?;
    Ok(axum::Json(json!({ "ok": true, "undo_token": token, "undo_label": format!("Tag {tag_label}") })))
}

/// The (tree, node-id) pairs carrying a tag, across both trees —
/// the stash payload for a tag delete. `tree` is the registry id
/// (`"bookmarks"` / `"admin"`); clone-tree nodes are not listed,
/// because `rewrite_tag` never touches them either.
fn collect_tag_nodes(st: &AppState, key: &str) -> Vec<serde_json::Value> {
    fn walk(nodes: &[Node], tree: &str, key: &str, out: &mut Vec<serde_json::Value>) {
        for n in nodes {
            if n.tags.iter().any(|t| tag_key(t) == key) {
                out.push(serde_json::json!({ "tree": tree, "id": n.id }));
            }
            walk(&n.children, tree, key, out);
        }
    }
    let mut out = vec![];
    walk(&st.tree.get().nodes, "bookmarks", key, &mut out);
    walk(&st.admin_tree.get().nodes, "admin", key, &mut out);
    out
}

/// v0.0.30 §undo-delete — the trash's re-insert half for a tag
/// delete: re-add the tag to exactly the nodes it was removed
/// from (both trees), and put it back on the site tag list when
/// it is missing there. Nodes deleted since keep the tag gone —
/// there is nothing to re-add it to.
pub(crate) fn restore_tag(
    st: &AppState,
    tag: &str,
    nodes: &[(String, String)],
) -> anyhow::Result<()> {
    fn walk(nodes: &mut [Node], ids: &std::collections::HashSet<&str>, tag: &str) {
        for n in nodes.iter_mut() {
            if ids.contains(n.id.as_str()) && !n.tags.iter().any(|t| tag_key(t) == tag_key(tag)) {
                n.tags.push(tag.to_string());
            }
            walk(&mut n.children, ids, tag);
        }
    }
    let ids: std::collections::HashSet<&str> = nodes.iter().map(|(_, id)| id.as_str()).collect();
    let tree_ids: std::collections::HashSet<&str> = nodes.iter().map(|(t, _)| t.as_str()).collect();
    if tree_ids.contains("bookmarks") {
        st.tree.update(|t| {
            walk(&mut t.nodes, &ids, tag);
            Ok(())
        })?;
    }
    if tree_ids.contains("admin") {
        st.admin_tree.update(|t| {
            walk(&mut t.nodes, &ids, tag);
            Ok(())
        })?;
    }
    st.data.update(|data| {
        if !data.tags.iter().any(|t| tag_key(t) == tag_key(tag)) {
            data.tags.push(if tag.starts_with('#') { tag.to_string() } else { format!("#{tag}") });
        }
        Ok(())
    })?;
    Ok(())
}

/// POST /buttonboard/tags/add {tag} — add a tag to the site list
/// (items pick it up through their edit form).
pub async fn buttonboard_tag_add(
    State(st): State<AppState>,
    v: Viewer,
    axum::Json(f): axum::Json<TagNameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    if !v.can_edit() {
        return Err(crate::error::AppError::forbidden());
    }
    let name = f.tag.trim().trim_start_matches('#').to_string();
    if name.is_empty() || name.contains(char::is_whitespace) {
        return Err(crate::error::AppError::bad(
            "Give the tag as one word, e.g. rust or #rust.",
        ));
    }
    st.data.update(|data| {
        if !data.tags.iter().any(|t| tag_key(t) == tag_key(&name)) {
            data.tags.push(format!("#{name}"));
        }
        Ok(())
    })?;
    Ok(axum::Json(json!({ "ok": true })))
}

#[derive(serde::Deserialize)]
pub struct AutosortForm {
    on: bool,
}

/// POST /buttonboard/autosort {on} — admindash3's autosort,
/// stored in `site.autosort` (v0.0.23): while ON the Button
/// Board shows each list sorted by title and drag is disabled;
/// OFF restores the stored order and the drag grips.
pub async fn buttonboard_autosort(
    State(st): State<AppState>,
    v: Viewer,
    axum::Json(f): axum::Json<AutosortForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    if !v.can_edit() {
        return Err(crate::error::AppError::forbidden());
    }
    st.site.update(|s| {
        s.autosort = f.on;
        Ok(())
    })?;
    Ok(axum::Json(json!({ "ok": true, "autosort": f.on })))
}

/// GET /buttonboard — v0.0.21 Button Board: equal-size grid of the
/// Bookmarks tree (and Administrative when logged in). Folder nodes
/// open a nested modal with a Back path; Link / Widget / JS nodes
/// use the same `data-widget-id` / `data-navjs-id` hooks as the
/// navbar so behaviour matches the tree flyouts.
pub async fn buttonboard_page(State(st): State<AppState>, v: Viewer) -> Markup {
    let mut tree = st.tree.get().as_ref().clone();
    let mut admin_tree = st.admin_tree.get().as_ref().clone();
    let can_edit = v.can_edit();
    // v0.0.27 §11: cloned trees render as further sections below
    // (public clones for everyone, admin-only clones logged-in
    // only, like the Administrative tree). Built from the registry
    // on the cloned Bookmarks file, so the strip/sort below can
    // treat them exactly like the built-ins.
    let mut clones: Vec<model::TreeEntry> = {
        let mut reg = tree.trees.clone();
        model::ensure_tree_registry(&mut reg);
        reg.into_iter()
            .filter(|e| !e.builtin)
            .filter(|e| !e.admin_only || v.logged_in())
            .collect()
    };
    // v0.0.27 §8: anonymous viewers must never see a secret, even
    // though the folder modal below is fed from the serialised
    // trees — blank them (deep) before anything is serialised.
    // The row still shows a key for a secret it cannot show: the
    // blanked secret leaves a has-secret flag behind (`extra.h`,
    // the same `h` flag the search index uses — see search_index
    // above), and the modal JS renders 🔑 from `n.h`. Logged-in
    // viewers keep the secret itself: §8 shows the secret to
    // logged-in viewers and only a key to visitors.
    if !v.logged_in() {
        fn strip_secrets(nodes: &mut [model::Node]) {
            for n in nodes.iter_mut() {
                if !n.secret.is_empty() {
                    n.secret.clear();
                    n.extra.insert("h".into(), json!(1));
                }
                strip_secrets(&mut n.children);
            }
        }
        strip_secrets(&mut tree.nodes);
        strip_secrets(&mut admin_tree.nodes);
        // v0.0.27 §11: clone secrets are stripped the same way.
        for c in clones.iter_mut() {
            strip_secrets(&mut c.nodes);
        }
    }
    // v0.0.27 §9: search on the ButtonBoard page, LOGGED IN ONLY.
    // The same index home() builds (same scope, same secret rule —
    // `v.can_edit()`), so the box searches exactly what the viewer
    // may see. Anonymous visitors get no search box here at all
    // (search_index: None below), exactly as on every other
    // non-home page — and the "no search on Manage" rule (v0.0.7)
    // is untouched: Manage still passes None.
    let site = st.site.get();
    let scope = site.search_scope(v.logged_in());
    let nav_top = site.navbar_top(v.logged_in());
    let search_index = if v.logged_in() {
        let my_bookmarks: Vec<UserBookmark> = match v.name() {
            Some(name) => st
                .bookmarks
                .get()
                .bookmarks
                .iter()
                .filter(|b| b.username.eq_ignore_ascii_case(name))
                .cloned()
                .collect(),
            None => vec![],
        };
        Some(search_index(
            &tree.nodes,
            &admin_tree.nodes,
            &visible_clones(&tree.trees, v.logged_in()),
            scope,
            v.can_edit(),
            &my_bookmarks,
            model::AppEntry::search_visible("widgets", &st.data.get().apps, v.logged_in()),
            &crate::apps::widgets::hidden_ids(&st, &v),
            &crate::apps::widgets::disabled_ids(&st, &v),
        ))
    } else {
        None
    };
    // v0.0.23: admindash3's autosort — a DISPLAY sort (the stored
    // order is untouched): every level of both trees by title
    // while site.autosort is on. Drag is disabled in that mode
    // (the grips below are only rendered when it is off).
    let autosort = site.autosort;
    if autosort {
        fn sort_level(nodes: &mut [model::Node]) {
            nodes.sort_by(|a, b| a.title.to_lowercase().cmp(&b.title.to_lowercase()));
            for n in nodes.iter_mut() {
                sort_level(&mut n.children);
            }
        }
        sort_level(&mut tree.nodes);
        sort_level(&mut admin_tree.nodes);
        // v0.0.27 §11: autosort sorts clone levels too.
        for c in clones.iter_mut() {
            sort_level(&mut c.nodes);
        }
    }
    let drag = can_edit && !autosort;
    let tags = if can_edit {
        collect_tags(&st)
    } else {
        Vec::new()
    };

    fn node_btn(
        n: &model::Node,
        can_edit: bool,
        tree_q: &str,
        drag: bool,
        tree_name: &str,
    ) -> Markup {
        // v0.0.27 §10: the "new" badge, same markup as the navbar
        // (layout.rs `menu_item`) — shown on every tile whose flag
        // is live (expiry is computed, never stored).
        let new_badge = if n.is_new_active() {
            html! { span.new-badge title=(n.new_until_label().map(|u| format!("New until {u}")).unwrap_or_default()) { "new" } }
        } else {
            html! {}
        };
        let has_children = !n.children.is_empty();
        let href = n.url.clone().unwrap_or_default();
        let open_new = n.new_window;
        let icon_m = if let Some(ref ic) = n.icon {
            crate::layout::icon(ic)
        } else if let Some(ref u) = n.custom_icon {
            html! { img class="ic" src=(u) alt="" width="22" height="22"; }
        } else if n.kind == model::NodeKind::Js || n.widget_id.is_some() {
            crate::layout::icon("zap")
        } else if has_children {
            crate::layout::icon("folder")
        } else {
            crate::layout::icon("link")
        };

        html! {
            div.bb-btn-wrap data-bb-tile=(n.id.as_str()) data-bb-tree-name=(tree_name) {
                // v0.0.23: the drag grip (editors, autosort off) —
                // the inline script makes the whole tile draggable
                // from here, like the board's post grip.
                @if drag {
                    span.bb-drag title="Drag to re-order — drop on another tile to place before/after it, on a folder's middle to move inside it, or on the other list to move it there. Alt+drop clones instead." { (crate::layout::icon("grip-vertical")) }
                }
                @if has_children {
                    button.bb-btn type="button"
                        data-bb-open=(n.id.as_str())
                        data-bb-title=(n.title.as_str())
                        data-bb-tree=(tree_q)
                        title=(n.title.as_str()) {
                        (icon_m)
                        span.bb-btn-label { (n.title) (new_badge) }
                        span.bb-btn-meta { (format!("{} items", n.children.len())) }
                    }
                } @else if n.kind == model::NodeKind::Js {
                    button.bb-btn type="button" data-navjs-id=(n.id.as_str())
                        title=(format!("Open JavaScript item: {}", n.title)) {
                        (icon_m)
                        span.bb-btn-label { (n.title) (new_badge) }
                        span.bb-btn-meta { "JavaScript" }
                    }
                } @else if let Some(ref wid) = n.widget_id {
                    button.bb-btn type="button" data-widget-id=(wid.as_str())
                        title=(format!("Open widget: {}", n.title)) {
                        (icon_m)
                        span.bb-btn-label { (n.title) (new_badge) }
                        span.bb-btn-meta { "Widget" }
                    }
                } @else if !href.is_empty() {
                    a.bb-btn href=(href.as_str())
                        target=[open_new.then_some("_blank")]
                        rel=[open_new.then_some("noopener noreferrer")]
                        title=(n.title.as_str()) {
                        (icon_m)
                        span.bb-btn-label { (n.title) (new_badge) }
                    }
                } @else {
                    div.bb-btn title=(n.title.as_str()) {
                        (icon_m)
                        span.bb-btn-label { (n.title) (new_badge) }
                    }
                }
                @if can_edit {
                    button.bb-edit type="button" title="Edit"
                        hx-get=(format!("/admin/nodes/{}/edit{}", n.id, tree_q))
                        hx-target="#modal-body" {
                        (crate::layout::icon("pencil"))
                    }
                }
            }
        }
    }

    // v0.0.27 §11: the folder modal is fed from this JSON — it
    // needs the clone lists too (id -> nodes), already stripped
    // of secrets for anonymous viewers and autosorted above.
    let clones_json: serde_json::Map<String, Value> = clones
        .iter()
        .map(|e| (e.id.clone(), serde_json::to_value(&e.nodes).unwrap_or(Value::Null)))
        .collect();

    let body = html! {
        // v0.0.23: main.wide, like the Message Board page — the
        // old plain <main> (900px) PLUS .bb-page's own max-width
        // double-narrowed the board (Lock's margin photo).
        main.wide {
        @if !nav_top {
            // v0.0.27 §9: the LEFT-mode hero search — the same home
            // home() renders (a hero in <main>, never the sidebar:
            // the sidebar slot is gone since v0.0.8). Only when
            // this page has a search box at all (logged in);
            // app.ts `placeSearchWrap` moves the one #search-wrap
            // here, and creates this hero on a live top→left
            // switch when the server rendered top mode.
            @if search_index.is_some() {
                section.hero {
                    div #hero-search-home {
                        (layout::search_wrap(&site, false, scope, can_edit, v.logged_in()))
                    }
                }
            }
        }
        div.bb-page {
            div.bb-head {
                h1 { "Button Board" }
                span.actions {
                    // v0.0.23: admindash3's autosort switch. ON =
                    // display sorted by title, drag disabled;
                    // OFF = stored order + drag-and-drop.
                    label.bb-autosort title="Autosort: when ON, both lists display sorted by title and drag-and-drop is off. When OFF, tiles show in their stored order and editors can drag them." {
                        input type="checkbox" id="bb-autosort" checked[autosort] disabled[!can_edit];
                        " Autosort " @if autosort { "ON" } @else { "OFF" }
                    }
                    @if can_edit {
                        button.btn.small type="button" id="bb-tags-open" { (crate::layout::icon("tag")) " Tag Editor" }
                    }
                }
            }
            p.muted { "Same links as the Bookmarks tree — click a folder to drill in, or a tile to open. Editors can pencil-edit any tile." @if drag { " Drag a tile by its grip to re-order it, move it into a folder (drop on its middle) or to the other list; Alt+drop clones instead of moving." } }
            section.bb-section data-bb-section="bookmarks" {
                h2 { (crate::layout::icon("bookmark")) " Bookmarks" }
                div.bb-grid {
                    @for n in &tree.nodes {
                        @if n.kind != model::NodeKind::Divider {
                            (node_btn(n, can_edit, "", drag, "bookmarks"))
                        }
                    }
                }
            }
            @if v.logged_in() {
                section.bb-section data-bb-section="admin" {
                    h2 { (crate::layout::icon("shield")) " Administrative" }
                    div.bb-grid {
                        @for n in &admin_tree.nodes {
                            @if n.kind != model::NodeKind::Divider {
                                (node_btn(n, can_edit, "?tree=admin", drag, "admin"))
                            }
                        }
                    }
                }
            }
            @for c in &clones {
                // v0.0.27 §11: a cloned tree is another section,
                // with the same tiles, pencils and drag as the
                // built-ins. `?tree=clone:<id>` is the edit/drag
                // address the admin endpoints understand.
                section.bb-section data-bb-section=(format!("clone:{}", c.id)) {
                    h2 { (crate::layout::icon("bookmark")) (c.name) }
                    div.bb-grid {
                        @for n in &c.nodes {
                            @if n.kind != model::NodeKind::Divider {
                                (node_btn(n, can_edit, &format!("?tree=clone:{}", c.id), drag, &format!("clone:{}", c.id)))
                            }
                        }
                    }
                }
            }
            @if can_edit {
                // v0.0.23: the Tag Editor — every tag across both
                // trees (the same data the navbar shows), with
                // rename / delete / add, admindash3-style.
                dialog #bb-tags {
                    button.modal-x type="button" data-bb-tags-close aria-label="Close Tag Editor" { "✕" }
                    h2 { "Tag Editor" }
                    p.muted { "Tags live on the items in BOTH trees (and in the site tag list). Renaming or deleting a tag rewrites it everywhere at once — the Button Board, the navbar trees and search all read the same data." }
                    div #bb-tags-list {
                        @for (name, count, _in_list) in &tags {
                            div.bb-tag-row data-tag=(name) {
                                span.bb-tag-name { "#" (name) }
                                span.muted { (count) @if *count == 1 { " item" } @else { " items" } }
                                input type="text" value=(name) aria-label="New name";
                                button.btn.small type="button" data-tag-rename { "Rename" }
                                button.btn.small.danger type="button" data-tag-delete { "Delete" }
                            }
                        }
                    }
                    div.bb-tag-add {
                        input type="text" id="bb-tag-new" placeholder="New tag (one word)";
                        button.btn.small type="button" id="bb-tag-add-btn" { "Add tag" }
                    }
                }
            }
            dialog #bb-modal {
                div.bb-modal-head id="bb-modal-drag" {
                    button.bb-back type="button" id="bb-back" hidden { (crate::layout::icon("arrow-left")) " Back" }
                    h2 #bb-modal-title.modal-title { "Items" }
                    form method="dialog" style="margin:0" {
                        button.btn type="submit" aria-label="Close" { (crate::layout::icon("x")) }
                    }
                }
                div.bb-modal-body id="bb-modal-body" {}
            }
            script id="bb-tree-data" type="application/json" {
                (maud::PreEscaped(serde_json::to_string(&serde_json::json!({
                    "bookmarks": tree.nodes,
                    "admin": if v.logged_in() { admin_tree.nodes.clone() } else { vec![] },
                    "clones": clones_json,
                    "can_edit": can_edit,
                    "logged_in": v.logged_in(),
                    "autosort": autosort,
                    "drag": drag,
                })).unwrap_or_else(|_| "{}".into()).replace("</", "<\\/")))
            }
            script {
                (maud::PreEscaped(r##"(function(){
  const dataEl = document.getElementById('bb-tree-data');
  const modal = document.getElementById('bb-modal');
  const body = document.getElementById('bb-modal-body');
  const title = document.getElementById('bb-modal-title');
  const backBtn = document.getElementById('bb-back');
  const dragHandle = document.getElementById('bb-modal-drag');
  if (!dataEl || !modal || !body || !title) return;
  let data = {bookmarks:[],admin:[],clones:{},can_edit:false,logged_in:false};
  try { data = JSON.parse(dataEl.textContent || '{}'); } catch (e) {}
  const stack = [];

  function findNode(list, id) {
    for (const n of list || []) {
      if (n.id === id) return n;
      const hit = findNode(n.children || [], id);
      if (hit) return hit;
    }
    return null;
  }
  // v0.0.27 §11: which list a tree query addresses — the
  // Administrative list, a clone's list (`?tree=clone:<id>`),
  // or the Bookmarks list. One helper, used by openFolder, the
  // Back button and the drag code, so a clone never resolves
  // to the wrong list.
  function listFor(treeQ) {
    if ((treeQ || '').includes('admin')) return data.admin;
    const m = (treeQ || '').match(/clone:([^&]+)/);
    if (m && data.clones) return data.clones[m[1]] || [];
    return data.bookmarks;
  }
  function treeNameFor(treeQ) {
    if ((treeQ || '').includes('admin')) return 'admin';
    const m = (treeQ || '').match(/clone:([^&]+)/);
    if (m) return 'clone:' + m[1];
    return 'bookmarks';
  }
  // v0.0.27 §10: the "new" badge, computed the same way the
  // server does (`Node::is_new_active`): the flag is live while
  // now < set_at + duration. The server serialises is_new /
  // new_set_at / new_duration_hours only when set (serde skips
  // the empty defaults), so an absent field means "not new".
  function isNew(n) {
    if (!n.is_new || !n.new_set_at || !n.new_duration_hours) return false;
    return Date.now() < Date.parse(n.new_set_at) + n.new_duration_hours * 3600000;
  }
  function newUntil(n) {
    if (!n.new_set_at || !n.new_duration_hours) return '';
    return new Date(Date.parse(n.new_set_at) + n.new_duration_hours * 3600000).toLocaleString();
  }
  function esc(s) {
    return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
  }
  function iconSvg(name) {
    return '<svg class="ic" aria-hidden="true"><use href="/static/icons.svg#' + esc(name) + '"></use></svg>';
  }
  function renderLevel(node, treeQ) {
    const kids = (node.children || []).filter(n => n.kind !== 'divider');
    title.textContent = node.title || 'Items';
    backBtn.hidden = stack.length <= 1;
    if (!kids.length) {
      body.innerHTML = '<p class="muted">No items in this folder.</p>';
      return;
    }
    body.innerHTML = kids.map(n => {
      const hasKids = (n.children || []).length > 0;
      const url = n.url || '';
      const openNew = !!n.new_window;
      const isJs = n.kind === 'js';
      const wid = n.widget_id || '';
      // v0.0.27 §8: the row shows the same metadata the navbar /
      // admindash3 showed — Title, Url, Comments, and the secret
      // (logged in) or a key (logged out, secret present but
      // hidden). The server blanks secrets for anonymous viewers
      // before serialising the tree (see buttonboard_page) but
      // leaves the has-secret flag `h` behind, so a logged-out row
      // shows 🔑 without ever receiving the secret itself; the
      // `data.logged_in` flag below only decides DISPLAY. The
      // folder's item count joins the same meta line.
      const metaBits = [];
      if (url) metaBits.push('<span class="bb-row-url">' + esc(url) + '</span>');
      if (n.comments) metaBits.push('<span class="bb-row-comments">' + esc(n.comments) + '</span>');
      if (data.logged_in && n.secret) metaBits.push('<span class="bb-row-secret" title="Secret">' + esc(n.secret) + '</span>');
      else if (n.secret || n.h) metaBits.push('<span class="bb-row-key" title="Has a secret — log in to see it">🔑</span>');
      if (hasKids) metaBits.push('<span class="bb-btn-meta">' + (n.children || []).length + ' items</span>');
      const newBadge = isNew(n) ? '<span class="new-badge" title="New until ' + esc(newUntil(n)) + '">new</span>' : '';
      const text = '<span class="bb-row-text"><span class="bb-row-title">' + esc(n.title) + newBadge + '</span>'
        + (metaBits.length ? '<span class="bb-row-meta">' + metaBits.join('') + '</span>' : '') + '</span>';
      let main;
      if (hasKids) {
        main = '<button type="button" class="bb-row-btn" data-bb-open="' + esc(n.id) + '" data-bb-title="' + esc(n.title) + '" data-bb-tree="' + esc(treeQ) + '">'
          + iconSvg('folder') + ' ' + text + '</button>';
      } else if (isJs) {
        main = '<button type="button" class="bb-row-btn" data-navjs-id="' + esc(n.id) + '">'
          + iconSvg('zap') + ' ' + text + '</button>';
      } else if (wid) {
        main = '<button type="button" class="bb-row-btn" data-widget-id="' + esc(wid) + '">'
          + iconSvg('zap') + ' ' + text + '</button>';
      } else if (url) {
        main = '<a href="' + esc(url) + '"' + (openNew ? ' target="_blank" rel="noopener noreferrer"' : '') + '>'
          + iconSvg('link') + ' ' + text + '</a>';
      } else {
        main = '<span class="bb-row-btn">' + iconSvg('circle-question-mark') + ' ' + text + '</span>';
      }
      const edit = data.can_edit
        ? '<button type="button" class="btn small" title="Edit" hx-get="/admin/nodes/' + esc(n.id) + '/edit' + esc(treeQ) + '" hx-target="#modal-body">' + iconSvg('pencil') + '</button>'
        : '';
      const grip = data.drag
        ? '<span class="bb-drag" title="Drag to re-order">' + iconSvg('grip-vertical') + '</span>'
        : '';
      const treeName = treeNameFor(treeQ);
      return '<div class="bb-modal-row" data-bb-tile="' + esc(n.id) + '" data-bb-tree-name="' + treeName + '" data-bb-parent="' + esc(node.id) + '">' + grip + main + edit + '</div>';
    }).join('');
    if (window.htmx) window.htmx.process(body);
  }
  function openFolder(id, treeQ, label) {
    const list = listFor(treeQ);
    const node = findNode(list, id);
    if (!node) return;
    stack.push({ id, treeQ: treeQ || '', title: label || node.title });
    renderLevel(node, treeQ || '');
    if (typeof modal.showModal === 'function' && !modal.open) modal.showModal();
  }
  // v0.0.29 item 8 — refresh the board after a node save, WITHOUT
  // a reload. THE BUG: the folder-modal rows render from `data`
  // (parsed ONCE from #bb-tree-data at page load) and the grid
  // tiles are server-rendered HTML — and the node-save handler in
  // app.ts refreshed only the sidebar nav, the top nav, #tree and
  // the search index. So an edit saved fine on the server, but the
  // row kept showing the page-load comment / secret / title until
  // F5. app.ts calls this after every node mutation (the same
  // window-global pattern as EURefreshSearchIndex); it no-ops
  // anywhere but /buttonboard, because only this page defines it.
  // One re-fetch of the current page refreshes all three surfaces:
  //   1. `data` itself (re-parsed from the fresh #bb-tree-data),
  //      so renderLevel reads the new values;
  //   2. every section grid (.bb-section .bb-grid, paired by
  //      section key, not position — a clone section may come and
  //      go), re-processed by htmx so the pencils stay live;
  //   3. the open folder modal, if any: its current level is
  //      re-rendered from the fresh data (the stack keeps the
  //      folder ids, which an edit never changes; renderLevel
  //      re-reads the title, so a renamed folder heals too).
  // A failure anywhere keeps the old view — the save already
  // worked, so a stale board is better than a broken one.
  window.EURefreshButtonBoard = async function () {
    let res;
    try {
      res = await fetch(window.location.href, { headers: { 'X-Requested-With': 'fetch' } });
    } catch { return; }
    if (!res || !res.ok) return;
    let doc;
    try { doc = new DOMParser().parseFromString(await res.text(), 'text/html'); } catch { return; }
    const freshDataEl = doc.getElementById('bb-tree-data');
    if (freshDataEl) {
      try {
        data = JSON.parse(freshDataEl.textContent || '{}');
        dataEl.textContent = freshDataEl.textContent;
      } catch { /* keep the old snapshot */ }
    }
    doc.querySelectorAll('.bb-section').forEach((freshSection) => {
      const key = freshSection.getAttribute('data-bb-section');
      const liveSection = key && document.querySelector('.bb-section[data-bb-section="' + CSS.escape(key) + '"]');
      const freshGrid = freshSection.querySelector('.bb-grid');
      const liveGrid = liveSection && liveSection.querySelector('.bb-grid');
      if (!freshGrid || !liveGrid) return;
      liveGrid.innerHTML = freshGrid.innerHTML;
      if (window.htmx) window.htmx.process(liveGrid);
    });
    if (modal.open && stack.length) {
      const top = stack[stack.length - 1];
      const node = findNode(listFor(top.treeQ), top.id);
      if (node) renderLevel(node, top.treeQ || '');
    }
  };
  backBtn && backBtn.addEventListener('click', () => {
    if (stack.length <= 1) return;
    stack.pop();
    const top = stack[stack.length - 1];
    const list = listFor(top.treeQ);
    const node = findNode(list, top.id);
    if (node) renderLevel(node, top.treeQ || '');
  });
  document.addEventListener('click', (ev) => {
    const btn = ev.target && ev.target.closest && ev.target.closest('[data-bb-open]');
    if (!btn) return;
    ev.preventDefault();
    openFolder(btn.getAttribute('data-bb-open'), btn.getAttribute('data-bb-tree') || '', btn.getAttribute('data-bb-title') || '');
  });
  // v0.0.27 §8 — drag + resize the dialog via the shared Ad4Modal
  // helper. WHY IT DID NOT WORK BEFORE: this inline script runs
  // while the page is still parsing, but app.js (which defines
  // window.Ad4Modal) is `defer` — it runs only AFTER parsing. So
  // the old `if (window.Ad4Modal) makeDraggable(...)` guard was
  // always false on first load and the wiring never happened. The
  // delegated drag in app.ts did not save it either: it only fires
  // for `.modal-title`, and #bb-modal-title had no such class.
  // The fix, both halves in this file (no app.ts change needed):
  //   1. #bb-modal-title now carries class="modal-title", so the
  //      delegated drag + double-click-maximize in app.ts cover
  //      this dialog like every shell dialog.
  //   2. This wiring RETRIES until Ad4Modal exists (poll 50 ms,
  //      up to ~2 s), then calls makeDraggable AND makeResizable —
  //      resize was never wired at all before (the native CSS
  //      `resize: both` grip exists, but #bb-modal's
  //      `max-width: min(28rem, 92vw)` in app.css capped it at its
  //      default width, so a horizontal drag did nothing visible;
  //      panels.css raises that cap for this dialog — see there).
  // makeDraggable/makeResizable are idempotent, so a second call
  // (e.g. after the delegated path already ran) adds no second
  // handler or grip.
  (function wireBbModal() {
    if (!modal) return;
    if (window.Ad4Modal && typeof window.Ad4Modal.makeDraggable === 'function') {
      window.Ad4Modal.makeDraggable(modal, '#bb-modal-drag');
      if (typeof window.Ad4Modal.makeResizable === 'function') window.Ad4Modal.makeResizable(modal);
      return;
    }
    let tries = 0;
    const t = setInterval(() => {
      tries += 1;
      if (window.Ad4Modal || tries > 40) {
        clearInterval(t);
        if (window.Ad4Modal && typeof window.Ad4Modal.makeDraggable === 'function') {
          window.Ad4Modal.makeDraggable(modal, '#bb-modal-drag');
          if (typeof window.Ad4Modal.makeResizable === 'function') window.Ad4Modal.makeResizable(modal);
        }
      }
    }, 50);
  })();

  // ---- v0.0.23: autosort switch --------------------------------
  const sortBox = document.getElementById('bb-autosort');
  if (sortBox) {
    sortBox.addEventListener('change', async () => {
      const res = await fetch('/buttonboard/autosort', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ on: sortBox.checked }),
      });
      if (res.ok) location.reload();
      else { sortBox.checked = !sortBox.checked; alert('Could not change autosort.'); }
    });
  }

  // ---- v0.0.23: Tag Editor --------------------------------------
  const tagsDlg = document.getElementById('bb-tags');
  const tagsOpen = document.getElementById('bb-tags-open');
  if (tagsDlg && tagsOpen) {
    tagsOpen.addEventListener('click', () => { if (typeof tagsDlg.showModal === 'function') tagsDlg.showModal(); });
    tagsDlg.querySelector('[data-bb-tags-close]')?.addEventListener('click', () => tagsDlg.close());
    tagsDlg.addEventListener('click', async (ev) => {
      const row = ev.target.closest && ev.target.closest('.bb-tag-row');
      const renameBtn = ev.target.closest && ev.target.closest('[data-tag-rename]');
      const deleteBtn = ev.target.closest && ev.target.closest('[data-tag-delete]');
      if (renameBtn && row) {
        const to = row.querySelector('input').value.trim();
        if (!to) return;
        const res = await fetch('/buttonboard/tags/rename', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: row.getAttribute('data-tag'), to }),
        });
        if (res.ok) location.reload(); else alert('Rename failed — one word per tag.');
      }
      if (deleteBtn && row) {
        if (!confirm('Remove the tag #' + row.getAttribute('data-tag') + ' from every item in both trees?')) return;
        const res = await fetch('/buttonboard/tags/delete', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tag: row.getAttribute('data-tag') }),
        });
        if (!res.ok) { alert('Delete failed.'); return; }
        // v0.0.30 §undo-delete: the server answers with a one-time
        // undo token — show the Undo toast, then reload. The toast
        // survives the reload through sessionStorage (app.ts Ad4Undo
        // re-shows it on the fresh page with the time remaining).
        try { const d = await res.clone().json(); if (d.undo_token && window.Ad4Undo) window.Ad4Undo.show(d.undo_token, d.undo_label || 'Tag removed'); } catch {}
        location.reload();
      }
    });
    const addBtn = document.getElementById('bb-tag-add-btn');
    const addInput = document.getElementById('bb-tag-new');
    if (addBtn && addInput) {
      addBtn.addEventListener('click', async () => {
        const tag = addInput.value.trim();
        if (!tag) return;
        const res = await fetch('/buttonboard/tags/add', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tag }),
        });
        if (res.ok) location.reload(); else alert('Could not add that tag — one word per tag.');
      });
    }
  }

  // ---- v0.0.23: tile drag-and-drop ------------------------------
  // One delegated implementation for the page grids AND the
  // folder modal rows: tiles carry data-bb-tile / data-bb-tree-name
  // / data-bb-parent; a drop computes (target tree, parent, index)
  // in the coordinates of the list as displayed, and POSTs to
  // /admin/nodes/<id>/drag. Middle-of-folder drops move INTO the
  // folder; Alt clones. After a successful drop the page reloads —
  // the board, the navbar and search all read the same trees.
  if (data.drag) {
    let dragSrc = null; // {id, tree, parent}
    const tileOf = (t) => t && t.closest ? t.closest('[data-bb-tile]') : null;
    const siblingsOf = (tile) => {
      const parent = tile.parentElement;
      return [...parent.querySelectorAll(':scope > [data-bb-tile]')];
    };
    document.addEventListener('mousedown', (e) => {
      const grip = e.target.closest && e.target.closest('.bb-drag');
      if (!grip) return;
      const tile = tileOf(grip);
      if (tile) tile.setAttribute('draggable', 'true');
    });
    document.addEventListener('mouseup', () => {
      document.querySelectorAll('[data-bb-tile][draggable="true"]').forEach((t) => t.removeAttribute('draggable'));
    });
    document.addEventListener('dragstart', (e) => {
      const tile = tileOf(e.target);
      if (!tile) return;
      dragSrc = {
        id: tile.getAttribute('data-bb-tile'),
        tree: tile.getAttribute('data-bb-tree-name') || 'bookmarks',
        parent: tile.getAttribute('data-bb-parent') || '',
        title: (tile.querySelector('.bb-btn-label') || {}).textContent || tile.getAttribute('data-bb-tile'),
      };
      e.dataTransfer.effectAllowed = 'copyMove';
      e.dataTransfer.setData('text/eu-bb-node', dragSrc.id);
      tile.classList.add('bb-dragging');
    });
    document.addEventListener('dragend', () => {
      dragSrc = null;
      document.querySelectorAll('.bb-drop-before,.bb-drop-after,.bb-drop-into,.bb-dragging').forEach((t) => t.classList.remove('bb-drop-before', 'bb-drop-after', 'bb-drop-into', 'bb-dragging'));
      document.querySelectorAll('[data-bb-tile][draggable="true"]').forEach((t) => t.removeAttribute('draggable'));
    });
    const dropInfo = (e) => {
      const tile = tileOf(e.target);
      if (tile) {
        const rect = tile.getBoundingClientRect();
        const frac = (e.clientY - rect.top) / Math.max(rect.height, 1);
        const isFolder = !!tile.querySelector('[data-bb-open]');
        const sibs = siblingsOf(tile);
        const idx = sibs.indexOf(tile);
        if (isFolder && frac > 0.33 && frac < 0.67) {
          return { tile, mode: 'into', tree: tile.getAttribute('data-bb-tree-name') || 'bookmarks', parent: tile.getAttribute('data-bb-tile'), index: 999999 };
        }
        return {
          tile, mode: frac < 0.5 ? 'before' : 'after',
          tree: tile.getAttribute('data-bb-tree-name') || 'bookmarks',
          parent: tile.getAttribute('data-bb-parent') || '',
          index: frac < 0.5 ? idx : idx + 1,
        };
      }
      const section = e.target.closest && e.target.closest('[data-bb-section]');
      if (section) {
        return { tile: null, mode: 'append', tree: section.getAttribute('data-bb-section'), parent: '', index: 999999 };
      }
      return null;
    };
    // v0.0.27 §5: the landing indicator is drawn from BOTH
    // dragover and dragenter — Chrome only keeps dispatching
    // dragover (and therefore only fires drop) on elements whose
    // dragenter was cancelled, and dragover itself is sparse in
    // headless Chrome. One function draws the line; the drop
    // commits through the same dropInfo computation, so what you
    // see is where it lands.
    const drawDrop = (e) => {
      if (!dragSrc) return;
      const info = dropInfo(e);
      if (!info) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = e.altKey ? 'copy' : 'move';
      document.querySelectorAll('.bb-drop-before,.bb-drop-after,.bb-drop-into').forEach((t) => t.classList.remove('bb-drop-before', 'bb-drop-after', 'bb-drop-into'));
      if (info.tile) info.tile.classList.add(info.mode === 'into' ? 'bb-drop-into' : info.mode === 'before' ? 'bb-drop-before' : 'bb-drop-after');
    };
    document.addEventListener('dragover', drawDrop);
    document.addEventListener('dragenter', drawDrop);
    document.addEventListener('drop', async (e) => {
      if (!dragSrc) return;
      const info = dropInfo(e);
      if (!info) return;
      e.preventDefault();
      const src = dragSrc;
      dragSrc = null;
      const sameList = info.tree === src.tree && (info.parent || '') === (src.parent || '');
      // The displayed-list index is PRE-removal (the tile is still
      // in the list); `place()` takes POST-removal coordinates, so
      // a same-list drop below the source shifts by one (see
      // model.rs `place`). Dropping on your own slot (or the one
      // right after it) is a no-op in either system.
      let myIdx = -1;
      if (sameList && info.mode !== 'into') {
        const sibs = info.tile ? siblingsOf(info.tile) : [];
        myIdx = sibs.findIndex((t) => t.getAttribute('data-bb-tile') === src.id);
        if (myIdx >= 0 && (info.index === myIdx || info.index === myIdx + 1)) return;
      }
      if (info.mode === 'into' && info.parent === src.id) return; // into itself
      const sendIndex = (sameList && info.mode !== 'into' && myIdx >= 0 && info.index > myIdx) ? info.index - 1 : info.index;
      // v0.0.27 §5/§13: a drag is a move the user should confirm —
      // the shared EUConfirm modal when it exists (same modal the
      // tree editor uses), native confirm only as a fallback.
      const where = info.mode === 'into' ? 'into "' + (info.tile ? (info.tile.querySelector('.bb-btn-label') || {}).textContent || info.parent : info.parent) + '"'
        : info.mode === 'before' ? 'before that item' : 'after that item';
      const ask = window.EUConfirm;
      let ok;
      if (ask) ok = await ask('Move item?', 'Are you sure you want to move "' + src.title + '" ' + where + (e.altKey ? ' (as a copy)' : '') + '?');
      else ok = confirm('Are you sure you want to move "' + src.title + '" ' + where + (e.altKey ? ' (as a copy)' : '') + '?');
      if (!ok) return;
      const treeQ = src.tree === 'bookmarks' ? '' : '?tree=' + encodeURIComponent(src.tree);
      const res = await fetch('/admin/nodes/' + encodeURIComponent(src.id) + '/drag' + treeQ, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: info.tree, parent: info.parent || '', index: sendIndex, clone: !!e.altKey }),
      });
      if (res.ok) location.reload();
      else if (window.Ad4Toast) window.Ad4Toast('Could not move that item (it may be too deeply nested for that folder).', 'error');
      else alert('Could not move that item (it may be too deeply nested for that folder).');
    });
  }
  modal.addEventListener('close', () => { stack.length = 0; backBtn.hidden = true; });
})();"##))
            }
        }
        }
    };

    crate::layout::shell(
        &st,
        &v,
        crate::layout::Shell {
            title: "Button Board",
            current: "/buttonboard",
            // v0.0.27 §9: Some (logged in) puts the search box on
            // this page — top-bar slot in top mode, hero in left
            // mode (rendered in the body above); None (logged out)
            // keeps the page search-free. layout.rs needs no change:
            // the shell already keys the slot off search_index.
            search_index,
            async_css: true,
        },
        body,
    )
}
