use axum::{
    extract::State,
    http::header,
    response::{IntoResponse, Response},
};
use maud::{Markup, html};
use serde_json::{Map, Value, json};
use std::collections::HashSet;

use crate::{
    AppState,
    auth::Viewer,
    bookmarks::UserBookmark,
    layout,
    layout::Shell,
    apps,
    model::{self, Node, NodeKind},
    panels,
};

/// Compact JSON consumed by frontend/src/search.ts
/// One cloned tree for the search index: its display label, the
/// `tr` mark the search pencil needs (`clone:<id>` — see app.ts
/// `editNodeFromSearch`, which turns it into `?tree=clone:<id>`),
/// whether it is logged-in only, and its nodes. A public clone is
/// searched when the scope includes Bookmarks; a logged-in-only
/// clone when it includes Administrative — the same rule as the
/// two built-in trees.
pub struct CloneIndex<'a> {
    pub label: &'a str,
    pub tr: String,
    pub admin_only: bool,
    pub nodes: &'a [Node],
}

/// The cloned trees visible to this viewer, from a registry slice
/// (the caller passes `&tree.trees`). Built-ins are skipped — they
/// are already covered by their own arguments. The registry is
/// guaranteed present by the v12->v13 migration, which runs on
/// open; a file without one simply has no clones to show.
pub fn visible_clones(reg: &[crate::model::TreeEntry], logged_in: bool) -> Vec<CloneIndex<'_>> {
    reg.iter()
        .filter(|e| !e.builtin)
        .filter(|e| !e.admin_only || logged_in)
        .map(|e| CloneIndex {
            label: &e.name,
            tr: format!("clone:{}", e.id),
            admin_only: e.admin_only,
            nodes: &e.nodes,
        })
        .collect()
}

/// The home search index (v0.0.14 rework): a JSON array of
/// compact entries built from the two tree lists — the Bookmarks
/// tree (`bookmarks_nodes`, data key `tree`) and the
/// Administrative tree (`admin_nodes`, data key `admin_tree`) —
/// plus the viewer's own bookmarks.
///
/// `scope` is the viewer's effective SearchScope (site settings,
/// per login state — `SiteConfig::search_scope`): only the trees
/// it includes contribute entries. Secrets follow the tree rule:
/// the plaintext is in the index only when `reveal_secrets`
/// (editors/admins at the call site); everyone else gets the
/// has-secret flag `h`, which search.ts renders as a key icon.
///
/// `widgets_visible`: whether THIS viewer can find the Widgets
/// app through search — the call site passes
/// `AppEntry::search_visible("widgets", apps, v.logged_in())`.
/// When false, widget-launching items are left out — otherwise a
/// hidden widget would still be findable (and launchable).
///
/// `clones` (v0.0.27 §11): the visible cloned trees — see
/// `visible_clones`. A public clone follows the Bookmarks scope,
/// a logged-in-only clone the Administrative scope.
pub fn search_index(
    bookmarks_nodes: &[Node],
    admin_nodes: &[Node],
    clones: &[CloneIndex<'_>],
    scope: crate::model::SearchScope,
    reveal_secrets: bool,
    bookmarks: &[UserBookmark],
    widgets_visible: bool,
    hidden_widgets: &std::collections::HashSet<String>,
    disabled_widgets: &std::collections::HashSet<String>,
) -> String {
    let mut out: Vec<Value> = vec![];
    // Every URL either tree covers, so a user bookmark to the same
    // URL is recognised as a duplicate below (one URL, one result).
    let mut seen_urls: HashSet<&str> = HashSet::new();
    for nodes in [bookmarks_nodes, admin_nodes] {
        let mut flat = vec![];
        model::flatten(nodes, &mut vec![], &mut flat);
        for f in &flat {
            if let Some(u) = f.node.href() {
                seen_urls.insert(u);
            }
        }
    }
    // One tree's entries. `list_label` leads the breadcrumb so a
    // result says which list it came from ("Bookmarks › …" /
    // "Administrative › Servers › …").
    // v0.0.15: `tree_mark` — tree entries carry their node `id`
    // (the search results' hover pencil opens the editor for
    // exactly that node) and Administrative entries carry
    // `tr: "a"` so the pencil opens the ADMIN tree's editor.
    fn push_tree(
        nodes: &[Node],
        list_label: &str,
        tree_mark: Option<&str>,
        reveal_secrets: bool,
        widgets_visible: bool,
        hidden_widgets: &std::collections::HashSet<String>,
        disabled_widgets: &std::collections::HashSet<String>,
        out: &mut Vec<Value>,
    ) {
        let mut flat = vec![];
        model::flatten(nodes, &mut vec![], &mut flat);
        for f in flat {
            let n = f.node;
            if n.kind == NodeKind::Divider {
                continue;
            }
            if n.widget_id.is_some() && !widgets_visible {
                continue;
            }
            // v0.0.16: a login-only widget leaves no trace in an
            // anonymous viewer's index.
            if let Some(wid) = &n.widget_id {
                if hidden_widgets.contains(wid) {
                    continue;
                }
            }
            // A widget-only item has no URL, but it is still
            // findable: search.ts renders it as a button that
            // launches the widget.
            let url = n.href().map(|u| u.to_string());
            if url.is_none() && n.widget_id.is_none() && n.kind != NodeKind::Js {
                continue;
            }
            let mut m = Map::new();
            m.insert("t".into(), json!(n.title));
            m.insert("id".into(), json!(n.id));
            if let Some(mark) = tree_mark {
                m.insert("tr".into(), json!(mark));
            }
            if let Some(u) = url {
                m.insert("u".into(), json!(u));
            }
            if let Some(w) = &n.widget_id {
                m.insert("wg".into(), json!(w));
                if disabled_widgets.contains(w) {
                    m.insert("d".into(), json!(1));
                }
            }
            if n.kind == NodeKind::Js {
                m.insert("nj".into(), json!(n.id));
            }
            // v0.0.27: `w` is ALWAYS emitted — 1 = open in a new
            // tab, 0 = same tab. Before, only new-window entries
            // got a `w`, and search.ts treats a missing `w` as
            // "new tab" (`r.e.w !== 0`), so NO result could ever
            // open in the same tab via Enter — the same-tab Back
            // path could only be exercised synthetically.
            m.insert("w".into(), json!(if n.new_window { 1 } else { 0 }));
            let mut crumbs = vec![list_label.to_string()];
            crumbs.extend(f.crumbs.iter().map(|c| c.to_string()));
            m.insert("p".into(), json!(crumbs.join(" › ")));
            if !n.tags.is_empty() {
                m.insert("g".into(), json!(n.tags));
            }
            if !n.keywords.is_empty() {
                m.insert("k".into(), json!(n.keywords.join(" ")));
            }
            if !n.comments.is_empty() {
                m.insert("c".into(), json!(n.comments));
            }
            if !n.secret.is_empty() {
                if reveal_secrets {
                    m.insert("s".into(), json!(n.secret));
                } else {
                    m.insert("h".into(), json!(1));
                }
            }
            out.push(Value::Object(m));
        }
    }
    if scope.includes_bookmarks() {
        push_tree(
            bookmarks_nodes,
            "Bookmarks",
            None,
            reveal_secrets,
            widgets_visible,
            hidden_widgets,
            disabled_widgets,
            &mut out,
        );
    }
    if scope.includes_administrative() {
        push_tree(
            admin_nodes,
            "Administrative",
            Some("a"),
            reveal_secrets,
            widgets_visible,
            hidden_widgets,
            disabled_widgets,
            &mut out,
        );
    }
    // v0.0.27 §11: cloned trees. A public clone follows the
    // Bookmarks scope, a logged-in-only clone the Administrative
    // scope — the same rule as the built-ins, so a clone never
    // leaks into a scope that would not have shown its source.
    for c in clones {
        let included = if c.admin_only {
            scope.includes_administrative()
        } else {
            scope.includes_bookmarks()
        };
        if included {
            push_tree(
                c.nodes,
                c.label,
                Some(&c.tr),
                reveal_secrets,
                widgets_visible,
                hidden_widgets,
                disabled_widgets,
                &mut out,
            );
        }
    }
    // The viewer's own bookmarks (v3.1 §7): plain link entries, so
    // "Test NAS" finds the bookmark and opens its URL. Anonymous
    // visitors never reach here — home() passes an empty slice.
    // A bookmark that duplicates a tree URL is skipped (the
    // dedupe set above covers BOTH trees, searched or not).
    for b in bookmarks {
        if seen_urls.contains(b.url.as_str()) {
            continue;
        }
        let mut m = Map::new();
        m.insert("t".into(), json!(b.title));
        m.insert("u".into(), json!(b.url));
        // v0.0.27: same `w` rule as the trees above — always emit
        // it, so a same-tab bookmark can open in the same tab.
        m.insert("w".into(), json!(if b.new_window { 1 } else { 0 }));
        m.insert("p".into(), json!("My Bookmark"));
        if !b.comments.is_empty() {
            m.insert("c".into(), json!(b.comments));
        }
        if !b.tags.is_empty() {
            m.insert("g".into(), json!(b.tags));
        }
        out.push(Value::Object(m));
    }
    serde_json::to_string(&out).unwrap_or_else(|_| "[]".into())
}

/// GET /api/search-index (v0.0.15) — the same index the home page
/// embeds, for the CURRENT viewer. search.ts re-fetches it after a
/// node is edited from a search result's pencil, so the renamed /
/// retagged entry is searchable again at once, without an F5.
/// Optional `?scope=bookmarks|administrative|both` — logged-in users
/// may override the site default (v0.0.20 search scope toggle).
/// Anonymous callers always get the site scope for visitors.
#[derive(serde::Deserialize, Default)]
pub struct SearchIndexQuery {
    pub scope: Option<String>,
}

pub async fn search_index_json(
    State(st): State<AppState>,
    v: Viewer,
    axum::extract::Query(q): axum::extract::Query<SearchIndexQuery>,
) -> Response {
    let tree = st.tree.get();
    let site = st.site.get();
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

    //    let scope = if v.logged_in() {
    //        q.scope
    //            .as_deref()
    //            .and_then(model::SearchScope::parse)
    //            .unwrap_or_else(|| site.search_scope(true))
    //    } else {
    //        site.search_scope(false)
    //    };

    let scope = if site.search_scope_toggle {
        q.scope
            .as_deref()
            .and_then(model::SearchScope::parse)
            .unwrap_or_else(|| site.search_scope(v.logged_in()))
    } else {
        site.search_scope(v.logged_in())
    };

    let admin_tree = st.admin_tree.get();
    // v0.0.27 §11: cloned trees join the index (see search_index).
    let clones = visible_clones(&tree.trees, v.logged_in());
    let index = search_index(
        &tree.nodes,
        &admin_tree.nodes,
        &clones,
        scope,
        v.can_edit(),
        &my_bookmarks,
        model::AppEntry::search_visible("widgets", &st.data.get().apps, v.logged_in()),
        &crate::apps::widgets::hidden_ids(&st, &v),
        &crate::apps::widgets::disabled_ids(&st, &v),
    );
    ([(header::CONTENT_TYPE, "application/json")], index).into_response()
}

pub async fn home(State(st): State<AppState>, v: Viewer) -> Markup {
    let tree = st.tree.get();
    let site = st.site.get();
    // The logged-in viewer's own bookmarks, for the search index
    // (v3.1 §7). Anonymous visitors get an empty list — no bookmark
    // entries, and no other user's bookmarks either (owner-filtered
    // here, case-insensitively, like the sidebar in bookmarks.rs).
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
    // v0.0.14: the search scope for this viewer (site settings,
    // per login state) decides which tree lists the index covers.
    let admin_tree = st.admin_tree.get();
    // v0.0.27 §11: cloned trees join the index (see search_index).
    let clones = visible_clones(&tree.trees, v.logged_in());
    let index = search_index(
        &tree.nodes,
        &admin_tree.nodes,
        &clones,
        site.search_scope(v.logged_in()),
        v.can_edit(),
        &my_bookmarks,
        model::AppEntry::search_visible("widgets", &st.data.get().apps, v.logged_in()),
        &crate::apps::widgets::hidden_ids(&st, &v),
        &crate::apps::widgets::disabled_ids(&st, &v),
    );
    // Panel order: the logged-in user's saved order first, then the
    // site config order. Anonymous visitors always get the site order:
    // dragging is logged-in only, and the order lives on the server,
    // never in localStorage.
    let my_order: Vec<String> = v
        .name()
        .map(|n| st.prefs.get().for_user(n).panel_order)
        .unwrap_or_default();
    let panel_list = panels::enabled(&st.data.get().apps, &site, &my_order);
    // v0.0.3 §8b / v0.0.5: turning an app's `homepage` flag off in
    // Manage ("Pages & sections") hides its home panel too, not
    // just its nav link — `panels::enabled` above already filters
    // on the homepage flag, and this filter is the home-page side
    // of the same rule, kept so home() does not depend on
    // panels::enabled's internals. Home is the same for logged-out
    // and logged-in visitors: the homepage flag has no anon split.
    let panel_list: Vec<(&str, String)> = panel_list
        .into_iter()
        .filter(|(id, _)| match *id {
            "board" => model::AppEntry::visibility("board", &st.data.get().apps).homepage,
            "widgets" => {
                model::AppEntry::visibility("widgets", &st.data.get().apps).homepage
                    && !crate::apps::widgets::all_hidden(&st, &v)
            }
            "links" => model::AppEntry::visibility("links", &st.data.get().apps).homepage,
            "buttonboard" => {
                model::AppEntry::visibility("buttonboard", &st.data.get().apps).homepage
            }
            // v0.0.30: the cleaner home panel — its homepage flag
            // is honoured here, like the other panels (before
            // this the cleaner was not in the panels registry at
            // all, so the flag did nothing).
            "dns-dhcp-cleaner" => {
                model::AppEntry::visibility("dns-dhcp-cleaner", &st.data.get().apps).homepage
            }
            _ => true,
        })
        .collect();
    let tree_error = if v.can_edit() {
        st.tree.last_error()
    } else {
        None
    };
    // v0.0.3 §5: the search box's home depends on the mode. TOP
    // mode has NO hero — layout::shell renders #search-wrap in the
    // top-bar slot (the search_index below is what tells it to).
    // LEFT mode renders the hero here, and the search never leaves
    // it. Either way the search box exists ONLY on this page: every
    // other handler passes search_index: None.
    // v0.0.15: the mode is per login state now (navbar_top).
    let nav_top = site.navbar_top(v.logged_in());

    layout::shell(
        &st,
        &v,
        Shell {
            title: "",
            current: "/",
            search_index: Some(index),
            async_css: true,
        },
        html! {
            main.wide {
                @if let Some(e) = tree_error {
                    div.banner.error { strong { "admindash4.json has an error on disk (showing the last good copy): " } (e) }
                }
                // Hero search (LEFT mode only, v0.0.3 §5, home
                // v0.0.8): the search box lives in #search-wrap,
                // inside #hero-search-home, at the top of <main>
                // — full main width, above the System section, so
                // its in-flow results push the sections below down
                // instead of being squeezed into the ~220px sidebar
                // (the sidebar slot is gone; app.ts
                // `placeSearchWrap` moves the one #search-wrap
                // here in left mode at ANY width, and into the
                // top-bar slot in top mode).
                @if !nav_top {
                    section.hero {
                        div #hero-search-home {
                            (layout::search_wrap(&site, false, site.search_scope(v.logged_in()), v.can_edit(), v.logged_in()))
                        }
                    }
                }
                div.panels {
                    // v0.0.14: the panels are the whole home page
                    // now — the ButtonBoard home section is gone
                    // (its data lives in the Administrative tree,
                    // in the navbar). Message Board, then Widgets
                    // (and Links when its homepage flag is on),
                    // honouring the panel toggles and saved order.
                    @for (id, _title) in &panel_list {
                        // Panels render INLINE in this first response —
                        // no hx-get, no extra round trips after first
                        // paint. The /panels/<id> endpoints still exist
                        // for later htmx swaps (paging, toggles).
                        // `draggable` is switched on by app.ts, but only
                        // when logged in (any user, not just editors) —
                        // see panels.css `.drag-handle` and app.ts
                        // `initPanelDrag()`. Anonymous visitors get no handle.
                        // `data-panel` is the stable id the order is saved under.
                        section.panel id=(format!("panel-{id}")) data-panel=(id) {
                            @match *id {
                                "board" => (apps::board::render_panel(&st, &v, &apps::board::BoardQuery::default())),
                                "links" => (apps::links::render_panel(&st, &v)),
                                "widgets" => {
                                    (apps::widgets::render_panel(&st, &v))
                                    (apps::widgets::render_history_panel(&st, &v))
                                },
                                "buttonboard" => (apps::buttonboard::home_buttonboard_panel(&st, &v)),
                                "dns-dhcp-cleaner" => (apps::dnsdhcp::render_home_panel(&st, &v)),
                                _ => div.skeleton { "Unknown panel " (id) },
                            }
                        }
                    }
                }
            }
        },
    )
}

/// v0.0.29 §3 — the hidden-app redirect (replaces the bare 404s
/// `app_disabled` / `section_hidden` used to serve). When a
/// webapp is marked as not shown to this viewer — all-off in
/// Manage, or its visibility excludes this login state — visiting
/// its URL directly answers 303 to `/` with `?denied=<app-id>
/// &reason=<login|disabled>`, and the home page turns that into
/// a toast + (for anonymous viewers) the login modal (see
/// app.ts `handleDeniedRedirect`). The query carries ONLY the
/// app's id slug — no existence detail beyond its name, which
/// the toast shows from the frontend's id -> display-name map.
/// `reason=login` when the viewer is anonymous ("You tried to
/// access X, but it requires a login" + login modal);
/// `reason=disabled` when they are already logged in ("X is
/// disabled — enable it in Manage", no modal — logging in again
/// cannot help). The v0.0.5 route rule is UNCHANGED for SERVING
/// (a page still serves only when `reachable_for` allows it for
/// this viewer); this changes only the RESPONSE for a denied
/// viewer: redirect + toast instead of a bare 404. API endpoints
/// keep their 404s — a fetch client needs a status, not a page.
pub(crate) fn hidden_app_redirect(app_id: &str, v: &Viewer) -> Response {
    hidden_app_redirect_why(app_id, v, None)
}

/// The same redirect with a `why` slug naming which gate blocked
/// (the cleaner page gate passes one: `master` / `apps` /
/// `ad-switch` / `own-switch` — see dnsdhcp/mod.rs `page_gate`).
/// The home page maps known `(app, why)` pairs to the specific
/// blocker sentence; an unknown or absent `why` falls back to
/// the generic disabled toast. The slug is admin-facing wording
/// that used to live in the 404 body — nothing privileged.
pub(crate) fn hidden_app_redirect_why(app_id: &str, v: &Viewer, why: Option<&str>) -> Response {
    use axum::response::Redirect;
    let reason = if v.logged_in() { "disabled" } else { "login" };
    let loc = match why {
        Some(w) if !w.is_empty() => format!("/?denied={app_id}&reason={reason}&why={w}"),
        _ => format!("/?denied={app_id}&reason={reason}"),
    };
    Redirect::to(&loc).into_response()
}

/// GET /board — the Message Board as its own page (v0.0.3 §6): ONLY
/// the board panel, full width, the same panel home renders
/// (apps::board::render_panel). No search box (item 5: search
/// lives only on home). All-off in Manage, or not reachable for
/// this viewer → the v0.0.29 §3 redirect home + toast (see
/// `hidden_app_redirect` above), not a bare 404.
/// Editors get a banner when the board is not shown in the navbar
/// to visitors.
pub async fn board_page(State(st): State<AppState>, v: Viewer) -> Response {
    let vis = st.app_visibility("board");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return hidden_app_redirect("board", &v);
    }
    layout::shell(
        &st,
        &v,
        Shell { title: "Message Board", current: "/board", search_index: None, async_css: true },
        html! {
            main.wide {
                @if !vis.navbar_anon && v.can_edit() {
                    div.banner { "Message Board is not shown in the navbar to visitors right now — only logged-in users see the link. Change it from “Pages & sections” on /admin/tree." }
                }
                section.panel id="panel-board" data-panel="board" {
                    (apps::board::render_panel(&st, &v, &apps::board::BoardQuery::default()))
                }
            }
        },
    )
    .into_response()
}

/// GET /widgets — every widget as its own page (v0.0.3 §6): the same
/// Widgets panel home renders (apps::widgets::render_panel — one
/// row per widget: name, one-line JavaScript preview, a Launch
/// button per command or a single Launch). No search box. All-off
/// in Manage, or not reachable for this viewer → the v0.0.29 §3
/// redirect home + toast, not a bare 404.
pub async fn widgets_page(State(st): State<AppState>, v: Viewer) -> Response {
    let vis = st.app_visibility("widgets");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return hidden_app_redirect("widgets", &v);
    }
    layout::shell(
        &st,
        &v,
        Shell { title: "Widgets", current: "/widgets", search_index: None, async_css: true },
        html! {
            main.wide {
                @if !vis.navbar_anon && v.can_edit() {
                    div.banner { "Widgets are not shown in the navbar to visitors right now — only logged-in users see the link. Change it from “Pages & sections” on /admin/tree." }
                }
                section.panel id="panel-widgets" data-panel="widgets" {
                    (apps::widgets::render_panel(&st, &v))
                    (apps::widgets::render_history_panel(&st, &v))
                }
            }
        },
    )
    .into_response()
}

/// GET /links — all nav-tree links as their own page (v0.0.3 §6):
/// the same Links panel home renders (apps::links::render_panel —
/// cards with title, URL, tags and breadcrumb). No search box.
/// All-off in Manage, or not reachable for this viewer → the
/// v0.0.29 §3 redirect home + toast, not a bare 404.
pub async fn links_page(State(st): State<AppState>, v: Viewer) -> Response {
    let vis = st.app_visibility("links");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return hidden_app_redirect("links", &v);
    }
    layout::shell(
        &st,
        &v,
        Shell { title: "Links", current: "/links", search_index: None, async_css: true },
        html! {
            main.wide {
                // v0.0.34 §5: the banner used to render here AND
                // inside render_panel (links/mod.rs), so the
                // sentence appeared twice (once before the
                // heading, once after it). The panel's copy is
                // kept — it sits under the "Links" heading — and
                // this one is gone. Same wording, now exactly once.
                section.panel id="panel-links" data-panel="links" {
                    (apps::links::render_panel(&st, &v))
                }
            }
        },
    )
    .into_response()
}

/// GET /help — the public keyboard-shortcuts page (v0.0.2).
///
/// The `?` key navigates here for anyone who cannot edit (app.ts);
/// editors and admins get the same table on Manage instead
/// (/admin/tree#manage-help). Both render it from
/// `layout::shortcuts_table`, so the two can never drift apart.
/// Public on purpose: shortcuts are not privileged information, and
/// an anonymous visitor has no Manage page to be sent to.
/// v0.0.4: the table renders from the stored registry
/// (`site.shortcuts`, sanitised), so /help always shows the keys
/// that actually work.
pub async fn help(State(st): State<AppState>, v: Viewer) -> Markup {
    let shortcuts = model::effective_shortcuts(&st.site.get().shortcuts);
    layout::shell(
        &st,
        &v,
        Shell {
            title: "Help",
            current: "/help",
            search_index: None,
            async_css: false,
        },
        html! {
            main.wide {
                div.panel-head {
                    h1 { "Keyboard shortcuts" }
                    span.actions { a.btn href="/" { "← Home" } }
                }
                p.muted {
                    "Every keyboard shortcut in admindash4. Press " code { "?" } " anywhere to come back here."
                }
                (layout::shortcuts_table(&shortcuts))
                p.muted {
                    "On CopyPasta, “?” opens CopyPasta help instead of this page — CopyPasta has its own keys ("
                    code { "c" } " copies the selected item, and so on)."
                }
                p.muted {
                    "Editors and admins: “?” jumps to the same table on the Manage page (/admin/tree#manage-help) instead."
                }
            }
        },
    )
}

// ButtonBoard moved to apps/buttonboard/mod.rs in the v0.0.28
// refactor (home panel + /buttonboard page + Tag Editor +
// autosort API). pages::home still renders the home panel via
// apps::buttonboard::home_buttonboard_panel.

// DNS/DHCP Cleaner moved to apps/dnsdhcp/mod.rs in the v0.0.28
// refactor (promoted from the v0.0.27 template example in this
// file, unchanged). Its tests moved with it.

#[cfg(test)]
mod tests {
    use super::*;

    fn node(title: &str, url: &str) -> Node {
        let mut n = Node::new(title);
        n.url = Some(url.to_string());
        n
    }

    /// v0.0.14: the search index covers the two tree lists per
    /// the viewer's scope, with the dedupe-by-URL rule for the
    /// viewer's own bookmarks: a bookmark whose URL is already a
    /// tree URL (either tree) is skipped once, a bookmark to a
    /// fresh URL is indexed with its comments and its new_window
    /// flag, and tree entries carry their list in the breadcrumb.
    #[test]
    fn search_index_covers_both_trees_with_dedupe() {
        use crate::model::SearchScope;
        let nodes = vec![node("Proxmox", "https://proxmox.lan")];
        let mut group = Node::new("Servers");
        let mut nas = node("NAS", "https://nas.lan");
        nas.secret = "admin/hunter2".into();
        group.children = vec![nas];
        let admin_nodes = vec![group];
        let dup = UserBookmark {
            title: "Proxmox copy".into(),
            url: "https://proxmox.lan".into(),
            comments: "dup".into(),
            ..Default::default()
        };
        let fresh = UserBookmark {
            title: "Admin only".into(),
            url: "https://admin-only.example.com".into(),
            comments: "admin note".into(),
            tags: vec!["ops".into()],
            new_window: false,
            ..Default::default()
        };
        // Both: everything, secrets revealed for editors.
        let idx = search_index(
            &nodes,
            &admin_nodes,
            &[],
            SearchScope::Both,
            true,
            &[dup, fresh.clone()],
            true,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert_eq!(
            titles.iter().filter(|t| **t == "Proxmox copy").count(),
            0,
            "the duplicate-URL bookmark is skipped: {titles:?}"
        );
        assert!(
            titles.contains(&"Proxmox") && titles.contains(&"NAS"),
            "both trees indexed: {titles:?}"
        );
        let nas_e = v.iter().find(|e| e["t"] == "NAS").unwrap();
        assert_eq!(
            nas_e["p"], "Administrative › Servers",
            "the admin breadcrumb names its list + group"
        );
        assert_eq!(nas_e["s"], "admin/hunter2", "editors see the secret");
        let admin = v.iter().find(|e| e["t"] == "Admin only").unwrap();
        assert_eq!(admin["c"], "admin note", "its comments are indexed");
        assert_eq!(admin["p"], "My Bookmark");
        assert_eq!(
            admin["w"], 0,
            "v0.0.27: `w` is always emitted now — new_window=false means same tab (0), not a missing flag"
        );
        // Bookmarks scope (the logged-out default): no admin tree,
        // and secrets collapse to the has-secret flag.
        let idx = search_index(
            &nodes,
            &admin_nodes,
            &[],
            SearchScope::Bookmarks,
            false,
            &[fresh.clone()],
            true,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert!(
            !titles.contains(&"NAS"),
            "the Administrative tree is out of scope: {titles:?}"
        );
        assert!(
            titles.contains(&"Proxmox"),
            "the Bookmarks tree stays: {titles:?}"
        );
        // Administrative scope (the logged-in default): the mirror.
        let idx = search_index(
            &nodes,
            &admin_nodes,
            &[],
            SearchScope::Administrative,
            false,
            &[],
            true,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert!(
            titles.contains(&"NAS") && !titles.contains(&"Proxmox"),
            "only the Administrative tree: {titles:?}"
        );
        let nas_e = v.iter().find(|e| e["t"] == "NAS").unwrap();
        assert!(
            nas_e.get("s").is_none() && nas_e["h"] == 1,
            "non-editors get the has-secret flag, not the secret"
        );
    }

    /// v0.0.27 §11: cloned trees are indexed with their `tr` mark
    /// (`clone:<id>`, so the search pencil opens the clone's
    /// editor), and follow the scope of the tree they were cloned
    /// from — a public clone under Bookmarks scope, a logged-in-only
    /// clone under Administrative scope. Also pins the `w` rule:
    /// every entry carries `w` (1 = new tab, 0 = same tab).
    #[test]
    fn search_index_covers_cloned_trees_with_tr_mark() {
        use crate::model::SearchScope;
        let nodes = vec![node("Proxmox", "https://proxmox.lan")];
        let mut clone_node = node("Cloned NAS", "https://cloned-nas.lan");
        clone_node.new_window = false; // same-tab, so `w` must be 0
        let clone_nodes = vec![clone_node];
        let admin_clone_nodes = vec![node("Cloned Admin", "https://cloned-admin.lan")];
        let clones = vec![
            CloneIndex { label: "Bookmarks2", tr: "clone:c1".into(), admin_only: false, nodes: &clone_nodes },
            CloneIndex { label: "Admin2", tr: "clone:c2".into(), admin_only: true, nodes: &admin_clone_nodes },
        ];
        let idx = search_index(
            &nodes,
            &[],
            &clones,
            SearchScope::Both,
            false,
            &[],
            true,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert!(titles.contains(&"Cloned NAS"), "public clone indexed: {titles:?}");
        assert!(titles.contains(&"Cloned Admin"), "admin clone indexed: {titles:?}");
        let cloned = v.iter().find(|e| e["t"] == "Cloned NAS").unwrap();
        assert_eq!(cloned["tr"], "clone:c1", "the pencil opens the clone's editor");
        assert_eq!(cloned["p"], "Bookmarks2", "the breadcrumb names the clone");
        assert_eq!(cloned["w"], 0, "same-tab entries carry w: 0, not a missing flag");
        // Bookmarks scope: the public clone stays, the admin-only
        // clone drops out with the Administrative tree.
        let idx = search_index(
            &nodes,
            &[],
            &clones,
            SearchScope::Bookmarks,
            false,
            &[],
            true,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert!(titles.contains(&"Cloned NAS"), "public clone follows Bookmarks scope");
        assert!(!titles.contains(&"Cloned Admin"), "admin-only clone follows Administrative scope");
    }

    #[test]
    fn disabled_widget_search_result_is_marked_for_admins() {
        use crate::model::SearchScope;
        let mut widget_node = node("Launch me", "");
        widget_node.url = None;
        widget_node.widget_id = Some("alert001".into());
        let nodes = vec![widget_node];
        let disabled = std::collections::HashSet::from(["alert001".to_string()]);
        let idx = search_index(
            &nodes,
            &[],
            &[],
            SearchScope::Bookmarks,
            true,
            &[],
            true,
            &Default::default(),
            &disabled,
        );
        let entries: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        assert_eq!(
            entries[0]["d"], 1,
            "admins see the disabled state in search"
        );
        let hidden = std::collections::HashSet::from(["alert001".to_string()]);
        let idx = search_index(
            &nodes,
            &[],
            &[],
            SearchScope::Bookmarks,
            false,
            &[],
            true,
            &hidden,
            &Default::default(),
        );
        let entries: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        assert!(
            entries.is_empty(),
            "non-admin viewers do not get disabled widget search entries"
        );
    }

    /// v0.0.5: an app whose every visibility flag is off contributes
    /// nothing to search — a widget-launching tree item is indexed
    /// only when the Widgets app is findable by this viewer.
    #[test]
    fn search_index_all_off_app_contributes_nothing() {
        let mut widget_node = node("Launch me", "");
        widget_node.url = None;
        widget_node.widget_id = Some("alert001".into());
        let nodes = vec![node("Proxmox", "https://proxmox.lan"), widget_node];
        use crate::model::SearchScope;
        // Widgets findable: the widget-launching item is indexed
        // (as a button, no URL) alongside the plain tree link.
        let idx = search_index(
            &nodes,
            &[],
            &[],
            SearchScope::Bookmarks,
            false,
            &[],
            true,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert!(
            titles.contains(&"Launch me"),
            "a findable Widgets app indexes its launchers: {titles:?}"
        );
        assert!(titles.contains(&"Proxmox"));
        // Widgets all-off: the launcher vanishes, the plain link stays.
        let idx = search_index(
            &nodes,
            &[],
            &[],
            SearchScope::Bookmarks,
            false,
            &[],
            false,
            &Default::default(),
            &Default::default(),
        );
        let v: Vec<serde_json::Value> = serde_json::from_str(&idx).unwrap();
        let titles: Vec<&str> = v.iter().map(|e| e["t"].as_str().unwrap_or("")).collect();
        assert!(
            !titles.contains(&"Launch me"),
            "an all-off Widgets app contributes nothing: {titles:?}"
        );
        assert!(
            titles.contains(&"Proxmox"),
            "plain tree links are not apps and stay indexed: {titles:?}"
        );
    }

    /// v0.0.29 §3 — the hidden-app redirect: anonymous viewers get
    /// 303 to `/?denied=<id>&reason=login`, logged-in viewers get
    /// `reason=disabled`; the location carries only the app id
    /// slug, never a message. The frontend turns the query into
    /// the toast + login modal (see app.ts `handleDeniedRedirect`).
    #[test]
    fn hidden_app_redirect_names_app_and_reason() {
        use crate::auth::{Role, User};
        let anon = Viewer { user: None, theme: None, sso: false, domain: false };
        let r = hidden_app_redirect("remoteshell", &anon);
        assert_eq!(r.status(), axum::http::StatusCode::SEE_OTHER);
        assert_eq!(
            r.headers().get("location").and_then(|h| h.to_str().ok()),
            Some("/?denied=remoteshell&reason=login"),
            "anon → login reason"
        );
        let admin = Viewer {
            user: Some(User { name: "admin".into(), role: Role::Admin }),
            theme: None,
            sso: false,
            domain: false,
        };
        let r = hidden_app_redirect("dns-dhcp-cleaner", &admin);
        assert_eq!(r.status(), axum::http::StatusCode::SEE_OTHER);
        assert_eq!(
            r.headers().get("location").and_then(|h| h.to_str().ok()),
            Some("/?denied=dns-dhcp-cleaner&reason=disabled"),
            "logged-in → disabled reason, no login modal"
        );
        let user = Viewer {
            user: Some(User { name: "sas".into(), role: Role::User }),
            theme: None,
            sso: false,
            domain: false,
        };
        let r = hidden_app_redirect("remoteshell", &user);
        assert_eq!(
            r.headers().get("location").and_then(|h| h.to_str().ok()),
            Some("/?denied=remoteshell&reason=disabled"),
            "logged-in non-admin → disabled, not login"
        );
    }

}


