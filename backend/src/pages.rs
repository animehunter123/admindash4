

use axum::{
    extract::{Path, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use maud::{Markup, html};
use serde_json::{Map, Value, json};
use std::collections::HashSet;

use crate::{
    AppState,
    auth::Viewer,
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

/// One of the viewer's own My Bookmarks trees for the index
/// (v0.0.39): its list id (the search pencil's `tr` mark is
/// `my:<list_id>`), its display name (the breadcrumb lead), and
/// its nodes. Only ever built for the owner themselves.
pub struct MyTreeIndex<'a> {
    pub list_id: &'a str,
    pub label: &'a str,
    pub nodes: &'a [Node],
}

/// v0.0.39 — the search visibility rule, replacing the old
/// site-settings SearchScope for index building (Figa: "the
/// searchbar should match what the navbar shows"):
///   * Logged OUT: (public=true, admin=false) — ALWAYS. The old
///     `search_scope_anon` setting could be set to
///     "administrative", which both leaked the admin tree into
///     the anonymous index AND hid the public trees; that is now
///     impossible by construction, whatever an old data file
///     still stores in the setting.
///   * Logged IN: everything in their navbar (public + admin),
///     narrowed only by the per-user scope toggle (?scope=) when
///     the site enables it — a narrowing filter, never a widening
///     one: "bookmarks" → public only, "administrative" → admin
///     only, "both" → everything they can see.
pub fn search_visibility(
    logged_in: bool,
    toggle_enabled: bool,
    q_scope: Option<&str>,
) -> (bool, bool) {
    if !logged_in {
        return (true, false);
    }
    if toggle_enabled {
        match q_scope.and_then(crate::model::SearchScope::parse) {
            Some(crate::model::SearchScope::Bookmarks) => return (true, false),
            Some(crate::model::SearchScope::Administrative) => return (false, true),
            Some(crate::model::SearchScope::Both) => return (true, true),
            None => {}
        }
    }
    (true, true)
}

/// The home search index: a JSON array of compact entries built
/// from exactly the trees the viewer can SEE in their navbar
/// (v0.0.39 — see `search_visibility`): the Bookmarks tree, the
/// Administrative tree (signed-in only), the cloned trees per
/// their visibility, and the viewer's own My Bookmarks trees.
///
/// `include_public` / `include_admin` come from
/// `search_visibility`. Secrets follow the tree rule: the
/// plaintext is in the index only when `reveal_secrets`
/// (editors/admins at the call site); everyone else gets the
/// has-secret flag `h`, which search.ts renders as a key icon.
/// The viewer's OWN My Bookmarks entries always reveal (it is
/// their own data, in their own per-viewer index).
///
/// `widgets_visible`: whether THIS viewer can find the Widgets
/// app through search — the call site passes
/// `AppEntry::search_visible("widgets", apps, v.logged_in())`.
/// When false, widget-launching items are left out — otherwise a
/// hidden widget would still be findable (and launchable).
#[allow(clippy::too_many_arguments)]
pub fn search_index(
    bookmarks_nodes: &[Node],
    admin_nodes: &[Node],
    bookmarks_label: &str,
    admin_label: &str,
    clones: &[CloneIndex<'_>],
    include_public: bool,
    include_admin: bool,
    reveal_secrets: bool,
    my_trees: &[MyTreeIndex<'_>],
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
            // v0.0.52 (item 6): an iframe-mode node's `u` is
            // its /open/{id} frame address (nav_href), never
            // the raw URL — activating the result navigates
            // same-tab to the frame view, exactly like the
            // navbar click. `fr` marks it for the embedded
            // cue in the result row.
            let framed = n.is_iframe();
            let url = n.nav_href();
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
            // v0.0.52 (item 6): an iframe-mode node always
            // navigates same-tab (to its frame view), whatever
            // its stored new_window says.
            m.insert("w".into(), json!(if n.new_window && !framed { 1 } else { 0 }));
            if framed {
                m.insert("fr".into(), json!(1));
            }
            // v0.0.68 (item 5): the item's icon, for the end of
            // the search-result line. `ci` = custom uploaded
            // image (wins, like the navbar), `i` = Lucide name.
            // Only validated values ride the index (the same
            // validators the navbar render uses), so a
            // hand-edited tree cannot inject an arbitrary
            // <img> or sprite reference through search.
            // Widget / navitemjs items with no icon of their
            // own get the navbar's zap fallback, so search
            // shows what the navbar shows. No icon at all =
            // neither key; search.ts still reserves the slot.
            if let Some(url) = n.custom_icon.as_deref().filter(|u| layout::valid_custom_icon(u)) {
                m.insert("ci".into(), json!(url));
            } else if let Some(name) = n.icon.as_deref().filter(|n| layout::valid_icon_name(n)) {
                m.insert("i".into(), json!(name));
            } else if n.widget_id.is_some() || n.kind == NodeKind::Js {
                m.insert("i".into(), json!("zap"));
            }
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
    if include_public {
        push_tree(
            bookmarks_nodes,
            bookmarks_label,
            None,
            reveal_secrets,
            widgets_visible,
            hidden_widgets,
            disabled_widgets,
            &mut out,
        );
    }
    if include_admin {
        push_tree(
            admin_nodes,
            admin_label,
            Some("a"),
            reveal_secrets,
            widgets_visible,
            hidden_widgets,
            disabled_widgets,
            &mut out,
        );
    }
    // Cloned trees: a public clone follows the public trees, a
    // logged-in-only clone the admin trees — the same rule as the
    // built-ins, so a clone never leaks to a viewer who could
    // not have seen its source.
    for c in clones {
        let included = if c.admin_only { include_admin } else { include_public };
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
    // v0.0.39: the viewer's own My Bookmarks TREES, indexed like
    // the site trees (folders give breadcrumbs, the pencil mark
    // is `my:<list_id>`), except URLs that duplicate a site-tree
    // URL are skipped (one URL, one result — the dedupe set
    // above covers both site trees, searched or not). Anonymous
    // visitors never reach here — callers pass an empty slice.
    for t in my_trees {
        let mut mine: Vec<Value> = vec![];
        push_tree(
            t.nodes,
            t.label,
            Some(&format!("my:{}", t.list_id)),
            true,
            widgets_visible,
            hidden_widgets,
            disabled_widgets,
            &mut mine,
        );
        for e in mine {
            let dup = e
                .get("u")
                .and_then(|u| u.as_str())
                .is_some_and(|u| seen_urls.contains(u));
            if !dup {
                out.push(e);
            }
        }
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

/// The scope the search box DISPLAYS for a viewer (v0.0.39):
/// what their search covers before any per-user toggle
/// narrowing — visitors cover the public trees, signed-in users
/// cover everything in their navbar. (The stored
/// `search_scope_anon` / `search_scope_user` settings no longer
/// decide anything; see `search_visibility`.)
pub fn display_search_scope(logged_in: bool) -> crate::model::SearchScope {
    if logged_in {
        crate::model::SearchScope::Both
    } else {
        crate::model::SearchScope::Bookmarks
    }
}

/// Build the search index for THIS viewer (v0.0.39): the one
/// place the visibility rule is applied — home(), the
/// /api/search-index endpoint and the ButtonBoard page all call
/// this, so the three can never disagree about what a viewer
/// may find. `q_scope` is the optional per-user toggle narrowing
/// (see `search_visibility`); anonymous viewers are ALWAYS
/// public-only, whatever the query or the stored site settings.
pub fn build_search_index(st: &AppState, v: &Viewer, q_scope: Option<&str>) -> String {
    let tree = st.tree.get();
    let site = st.site.get();
    let admin_tree = st.admin_tree.get();
    let (include_public, include_admin) =
        search_visibility(v.logged_in(), site.search_scope_toggle, q_scope);
    let clones = visible_clones(&tree.trees, v.logged_in());
    let owned = match v.name() {
        Some(name) => crate::bookmarks::my_trees(&st.bookmarks.get(), name),
        None => vec![],
    };
    let my: Vec<MyTreeIndex<'_>> = owned
        .iter()
        .map(|(id, name, nodes)| MyTreeIndex { list_id: id, label: name, nodes })
        .collect();
    search_index(
        &tree.nodes,
        &admin_tree.nodes,
        &model::registry_tree_name(&tree.trees, model::TREE_BOOKMARKS_ID),
        &model::registry_tree_name(&tree.trees, model::TREE_ADMIN_ID),
        &clones,
        include_public,
        include_admin,
        v.can_edit(),
        &my,
        model::AppEntry::search_visible("widgets", &st.data.get().apps, v.logged_in()),
        &crate::apps::widgets::hidden_ids(st, v),
        &crate::apps::widgets::disabled_ids(st, v),
    )
}

pub async fn search_index_json(
    State(st): State<AppState>,
    v: Viewer,
    axum::extract::Query(q): axum::extract::Query<SearchIndexQuery>,
) -> Response {
    let index = build_search_index(&st, &v, q.scope.as_deref());
    ([(header::CONTENT_TYPE, "application/json")], index).into_response()
}

pub async fn home(State(st): State<AppState>, v: Viewer) -> Markup {
    let site = st.site.get();
    // v0.0.39: the index follows the navbar (see
    // build_search_index) — the viewer's session scope choice, if
    // any, is applied by search.ts's re-fetch, not the embed.
    let index = build_search_index(&st, &v, None);
    // Panel order: the logged-in user's saved order first, then the
    // site config order. Anonymous visitors always get the site order:
    // dragging is logged-in only, and the order lives on the server,
    // never in localStorage.
    let my_order: Vec<String> = v
        .name()
        .map(|n| st.prefs.get().for_user(n).panel_order)
        .unwrap_or_default();
    let panel_list = panels::enabled(&st.data.get().apps, &site, &my_order, v.logged_in());
    // v0.0.3 §8b / v0.0.5: turning an app's homepage flag off in
    // Manage ("Pages & sections") hides its home panel too, not
    // just its nav link — `panels::enabled` above already filters
    // on the homepage flag, and this filter is the home-page side
    // of the same rule, kept so home() does not depend on
    // panels::enabled's internals. v0.0.45: the homepage flag is
    // per-audience now, so the slot for THIS viewer's login state
    // decides.
    let mut panel_list: Vec<(&str, String)> = panel_list
        .into_iter()
        .filter(|(id, _)| match *id {
            "board" => model::AppEntry::visibility("board", &st.data.get().apps).homepage_visible(v.logged_in()),
            "widgets" => {
                model::AppEntry::visibility("widgets", &st.data.get().apps).homepage_visible(v.logged_in())
                    && !crate::apps::widgets::all_hidden(&st, &v)
            }
            "links" => model::AppEntry::visibility("links", &st.data.get().apps).homepage_visible(v.logged_in()),
            "buttonboard" => {
                model::AppEntry::visibility("buttonboard", &st.data.get().apps).homepage_visible(v.logged_in())
            }
            // v0.0.30: the cleaner home panel — its homepage flag
            // is honoured here, like the other panels (before
            // this the cleaner was not in the panels registry at
            // all, so the flag did nothing).
            "dns-dhcp-cleaner" => {
                model::AppEntry::visibility("dns-dhcp-cleaner", &st.data.get().apps).homepage_visible(v.logged_in())
            }
            _ => true,
        })
        .collect();
    // v0.0.45 (item 6): the per-browser Button Board quick toggle
    // can only show/hide markup that is ON the page.
    // v0.0.63 (item 5): the ButtonBoard is SPECIAL — the
    // Manage boxes only set whether it shows BY DEFAULT.
    // The section is now rendered ALWAYS (stamped with the
    // Manage default, starting `hidden` when that default
    // is off), so the navbar toggle can reveal it for
    // anyone who clicks it: a visitor gets the board with
    // secrets stripped (prepare_bb), a logged-in user the
    // normal board. The old rule rendered nothing when the
    // app was unreachable for the viewer and the toggle
    // toasted "hidden by the administrator" — that toast
    // is gone. Inserted at its apps-registry order position
    // so the section keeps its Pages & sections place.
    let bb_vis = model::AppEntry::visibility("buttonboard", &st.data.get().apps);
    let bb_manage_default = bb_vis.homepage_visible(v.logged_in());
    if !panel_list.iter().any(|(id, _)| *id == "buttonboard") {
        let apps_now = st.data.get().apps.clone();
        let order_of = |id: &str| {
            apps_now
                .iter()
                .find(|a| a.id == id)
                .map(|a| a.order)
                .unwrap_or(usize::MAX)
        };
        let bb_order = order_of("buttonboard");
        let pos = panel_list
            .iter()
            .position(|(id, _)| order_of(id) > bb_order)
            .unwrap_or(panel_list.len());
        panel_list.insert(pos, ("buttonboard", String::new()));
    }
    let tree_error = if v.can_edit() {
        st.tree.last_error()
    } else {
        None
    };
    // v0.0.76 (item 3): sync-not-green banner, admin-only,
    // rendered directly under the data-file banner below (the
    // same location Lock pointed at). `home_banner` decides
    // which states count (conflict / peer problem / needs
    // setup; never off, syncing, or green) — see sync.rs.
    // Power/none/anonymous never see it: the Sync page is
    // admin-only, and peer addresses/errors are admin data.
    let sync_banner = if v.is_admin() { st.sync.home_banner() } else { None };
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
            frame_page: false,
        },
        html! {
            main.wide {
                @if let Some(e) = tree_error {
                    div.banner.error { strong { (crate::i18n::t("home.tree_error")) } (e) }
                }
                @if let Some((status, detail)) = &sync_banner {
                    div.banner.error.sync-home-banner data-sync-home-banner=(status) {
                        strong { (crate::i18n::t("sync.heading")) " — " (crate::i18n::t(&format!("sync.badge_{status}"))) ": " }
                        @if detail.is_empty() {
                            (crate::i18n::t(&format!("sync.badge_{status}_msg")))
                        } @else {
                            (detail)
                        }
                        " " a href="/sync" { (crate::i18n::t("sync.home_banner_link")) }
                    }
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
                            (layout::search_wrap(&site, false, display_search_scope(v.logged_in()), v.can_edit(), v.logged_in(), &layout::search_default_tree_key(&st)))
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
                        // v0.0.45 (item 6): the buttonboard section
                        // carries the Manage-default stamp the
                        // per-browser toggle reads; when the Manage
                        // default for this audience is off it starts
                        // hidden and the client may unhide it from
                        // localStorage (see app.ts initBbLocalToggle).
                        section.panel id=(format!("panel-{id}")) data-panel=(id)
                            data-bb-manage-default=[if *id == "buttonboard" { Some(if bb_manage_default { "1" } else { "0" }) } else { None }]
                            hidden[*id == "buttonboard" && !bb_manage_default] {
                            @match *id {
                                // v0.0.52 (item 1): home passes
                                // no visibility banner — the
                                // notice belongs to the app
                                // pages (see board_page).
                                "board" => (apps::board::render_panel(&st, &v, &apps::board::BoardQuery::default(), html! {})),
                                "links" => (apps::links::render_panel(&st, &v)),
                                "widgets" => {
                                    (apps::widgets::render_panel(&st, &v, html! {}, false))
                                    (apps::widgets::render_history_panel(&st, &v))
                                },
                                "buttonboard" => (apps::buttonboard::home_buttonboard_panel(&st, &v)),
                                "dns-dhcp-cleaner" => (apps::dnsdhcp::render_home_panel(&st, &v)),
                                _ => div.skeleton { (crate::i18n::t("home.unknown_panel")) (id) },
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
    // v0.0.52 (item 1): the visibility notice renders inside
    // the panel, directly under its heading, with wording
    // accurate to both visitor slots (layout::vis_banner) —
    // it used to sit above the panel and mention only the
    // navbar.
    let banner = if v.can_edit() { layout::vis_banner(&vis, "Message Board") } else { html! {} };
    layout::shell(
        &st,
        &v,
        Shell { title: &crate::i18n::t("home.board_page_title"), current: "/board", search_index: None, async_css: true, frame_page: false },
        html! {
            main.wide {
                section.panel id="panel-board" data-panel="board" {
                    (apps::board::render_panel(&st, &v, &apps::board::BoardQuery::default(), banner))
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
    // v0.0.52 (item 1): see board_page — the notice sits
    // under the panel heading with 2×2-accurate wording.
    let banner = if v.can_edit() { layout::vis_banner(&vis, "Widgets") } else { html! {} };
    layout::shell(
        &st,
        &v,
        Shell { title: &crate::i18n::t("home.widgets_page_title"), current: "/widgets", search_index: None, async_css: true, frame_page: false },
        html! {
            main.wide {
                section.panel id="panel-widgets" data-panel="widgets" {
                    (apps::widgets::render_panel(&st, &v, banner, true))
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
        Shell { title: &crate::i18n::t("home.links_page_title"), current: "/links", search_index: None, async_css: true, frame_page: false },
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

/// GET /open/{id} — the embedded view for an iframe-mode node
/// (v0.0.52, item 6): the app shell with the navbar in place
/// and the node's stored URL loaded in an iframe filling the
/// main area. Addressed by node id ONLY — the URL always
/// comes from the stored node, never from a query parameter,
/// so this route can never be used as an open redirector.
///
/// ACCESS mirrors navbar visibility exactly: a node in the
/// public Bookmarks tree (or a public clone) frames for
/// anyone; the Administrative tree and logged-in-only clones
/// require a login; a My Bookmarks node frames only for its
/// owner. Anything else — unknown id, a node that is not in
/// iframe mode, a tree this viewer may not see — is the same
/// 404 page, so the route leaks nothing about what exists.
pub async fn open_frame(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Response {
    let Some(node) = find_frame_node(&st, &v, &id) else {
        return (
            StatusCode::NOT_FOUND,
            layout::shell(
                &st,
                &v,
                Shell { title: &crate::i18n::t("chrome.frame_not_found_title"), current: "/open", search_index: None, async_css: true, frame_page: false },
                html! {
                    main.wide {
                        div.panel-head { h1 { (crate::i18n::t("chrome.frame_not_found_title")) } }
                        p.muted { (crate::i18n::t("chrome.frame_not_found_body")) }
                        p { a.btn href="/" { (crate::i18n::t("home.back_home")) } }
                    }
                },
            ),
        )
            .into_response();
    };
    let url = node.href().unwrap_or_default().to_string();
    layout::shell(
        &st,
        &v,
        // v0.0.53 (item 5): frame_page pins the main column to
        // the viewport height and omits the footer, so the
        // iframe below the subnav takes every remaining pixel.
        Shell { title: &node.title, current: "/open", search_index: None, async_css: true, frame_page: true },
        html! {
            main.wide.frame-main {
                // The subnav bar: Back // title + URL // Open
                // in new tab, with the refusal note as its
                // muted second line (v0.0.53: the note lives
                // IN the subnav so it never steals iframe
                // height or covers framed content).
                div.frame-head {
                    div.frame-head-row {
                        button.btn type="button" data-action="history-back" { (layout::icon("arrow-left")) (crate::i18n::t("chrome.frame_back")) }
                        div.frame-title {
                            h1 { (node.title) }
                            span.frame-url { (url) }
                        }
                        a.btn href=(url) target="_blank" rel="noopener" { (layout::icon("external-link")) (crate::i18n::t("chrome.frame_open_new_tab")) }
                    }
                    p.muted.frame-note { (crate::i18n::t("chrome.frame_note")) }
                }
                iframe.frame-view src=(url) title=(crate::i18n::tf("chrome.frame_iframe_title", &[("title", &node.title)])) {}
            }
        },
    )
    .into_response()
}

/// Resolve an iframe-mode node for `open_frame` under the
/// navbar-visibility access rule (see the handler). Returns
/// the node only when it exists, is in iframe mode, AND the
/// viewer may see its tree.
fn find_frame_node(st: &AppState, v: &Viewer, id: &str) -> Option<Node> {
    fn framed(n: &Node) -> Option<Node> {
        n.is_iframe().then(|| n.clone())
    }
    let tree = st.tree.get();
    if let Some(n) = model::find(&tree.nodes, id) {
        return framed(n);
    }
    if v.logged_in() {
        let admin_tree = st.admin_tree.get();
        if let Some(n) = model::find(&admin_tree.nodes, id) {
            return framed(n);
        }
    }
    for t in &tree.trees {
        if t.builtin || (t.admin_only && !v.logged_in()) {
            continue;
        }
        if let Some(n) = model::find(&t.nodes, id) {
            return framed(n);
        }
    }
    if let Some(me) = v.name() {
        let file = st.bookmarks.get();
        for list in file.lists.iter().filter(|l| l.username == me) {
            if let Some(n) = model::find(&list.nodes, id) {
                return framed(n);
            }
        }
    }
    None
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
            title: &crate::i18n::t("home.help_title"),
            current: "/help",
            search_index: None,
            async_css: false,
            frame_page: false,
        },
        html! {
            main.wide {
                div.panel-head {
                    h1 { (crate::i18n::t("home.keyboard_shortcuts")) }
                    span.actions { a.btn href="/" { (crate::i18n::t("home.back_home")) } }
                }
                p.muted {
                    (crate::i18n::t("home.help_intro_prefix")) code { "?" } (crate::i18n::t("home.help_intro_suffix"))
                }
                (layout::shortcuts_table(&shortcuts))
                p.muted {
                    (crate::i18n::t("home.help_copypasta_prefix"))
                    code { "c" } (crate::i18n::t("home.help_copypasta_suffix"))
                }
                p.muted { (crate::i18n::t("home.help_editors_note")) }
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
        let nodes = vec![node("Proxmox", "https://proxmox.lan")];
        let mut group = Node::new("Servers");
        let mut nas = node("NAS", "https://nas.lan");
        nas.secret = "admin/hunter2".into();
        group.children = vec![nas];
        let admin_nodes = vec![group];
        // v0.0.39: My Bookmarks are Node trees now — the
        // fixtures are nodes in the owner's default list.
        let mut dup = node("Proxmox copy", "https://proxmox.lan");
        dup.comments = "dup".into();
        let mut fresh = node("Admin only", "https://admin-only.example.com");
        fresh.comments = "admin note".into();
        fresh.tags = vec!["ops".into()];
        fresh.new_window = false;
        let my_nodes = vec![dup, fresh];
        let my = [MyTreeIndex { label: "My Bookmarks", list_id: "default", nodes: &my_nodes }];
        // Everything (the logged-in view): both trees + the
        // owner's My Bookmarks, secrets revealed for editors.
        let idx = search_index(
            &nodes,
            &admin_nodes,
            "Bookmarks",
            "Administrative",
            &[],
            true,
            true,
            true,
            &my,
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
        assert_eq!(admin["p"], "My Bookmarks", "v0.0.39: the breadcrumb names the My Bookmarks list, like any tree");
        assert_eq!(
            admin["w"], 0,
            "v0.0.27: `w` is always emitted now — new_window=false means same tab (0), not a missing flag"
        );
        // Logged out: public trees only — build_search_index
        // passes NO My Bookmarks trees at all for a visitor, and
        // include_admin is false whatever any old setting said.
        let idx = search_index(
            &nodes,
            &admin_nodes,
            "Bookmarks",
            "Administrative",
            &[],
            true,
            false,
            false,
            &[],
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
        assert!(
            !titles.contains(&"Admin only"),
            "a visitor never indexes anyone's My Bookmarks: {titles:?}"
        );
        // Administrative only (a logged-in user narrowing their
        // own search with the scope toggle): the mirror.
        let idx = search_index(
            &nodes,
            &admin_nodes,
            "Bookmarks",
            "Administrative",
            &[],
            false,
            true,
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
            "Bookmarks",
            "Administrative",
            &clones,
            true,
            true,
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
        // Public only: the public clone stays, the admin-only
        // clone drops out with the Administrative tree.
        let idx = search_index(
            &nodes,
            &[],
            "Bookmarks",
            "Administrative",
            &clones,
            true,
            false,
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
        let mut widget_node = node("Launch me", "");
        widget_node.url = None;
        widget_node.widget_id = Some("alert001".into());
        let nodes = vec![widget_node];
        let disabled = std::collections::HashSet::from(["alert001".to_string()]);
        let idx = search_index(
            &nodes,
            &[],
            "Bookmarks",
            "Administrative",
            &[],
            true,
            false,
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
            "Bookmarks",
            "Administrative",
            &[],
            true,
            false,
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
        // Widgets findable: the widget-launching item is indexed
        // (as a button, no URL) alongside the plain tree link.
        let idx = search_index(
            &nodes,
            &[],
            "Bookmarks",
            "Administrative",
            &[],
            true,
            false,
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
            "Bookmarks",
            "Administrative",
            &[],
            true,
            false,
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
        let anon = Viewer { user: None, theme: None, sso: false, domain: false, short_host: false, group: None, access: Default::default() };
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
            domain: false, short_host: false, group: None, access: Default::default(),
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
            domain: false, short_host: false, group: None, access: Default::default(),
        };
        let r = hidden_app_redirect("remoteshell", &user);
        assert_eq!(
            r.headers().get("location").and_then(|h| h.to_str().ok()),
            Some("/?denied=remoteshell&reason=disabled"),
            "logged-in non-admin → disabled, not login"
        );
    }

}






