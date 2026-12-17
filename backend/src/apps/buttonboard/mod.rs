

//! Button Board (v0.0.28 refactor): moved here from pages.rs,
//! unchanged. The home-page panel (`home_buttonboard_panel`,
//! called by `pages::home`) and the full `/buttonboard` page +
//! Tag Editor + autosort API live here; both render from the
//! same two trees (Bookmarks + Administrative) as the navbar.

use axum::extract::State;
use maud::{Markup, html};
use serde_json::{Value, json};
use std::collections::HashSet;

use crate::{AppState, auth::Viewer, layout, model::{self, Node}};

/// v0.0.45: everything a Button Board rendering needs, prepared
/// ONCE and shared by the /buttonboard page and the home-page
/// panel, so the two can never drift: the same trees, the same
/// secret stripping, the same autosort, the same tiles.
struct BbPrepared {
    tree: model::TreeFile,
    admin_tree: model::TreeFile,
    clones: Vec<model::TreeEntry>,
    can_edit: bool,
    autosort: bool,
    drag: bool,
    /// v0.0.67 (item 3): which trees may drag here ("bookmarks",
    /// "admin", "clone:<id>") — editors only, and never a tree
    /// whose autosort is effective (master + per-tree switch):
    /// dragging a sorted display would write a manual order
    /// nobody can see. `drag` above is "any of these".
    drag_trees: Vec<String>,
    /// v0.0.63 (item 2): the built-ins' "show in
    /// buttonboard" switches (clones are filtered by theirs
    /// in prepare_bb, so they need no flag here).
    show_bookmarks: bool,
    show_admin: bool,
    /// v0.0.71 (item 2): the built-ins' tree icons for the
    /// section headings — the registry pick (rename modal),
    /// not the old hardcoded bookmark/shield, so an icon edit
    /// shows here exactly as in the navbar. Clones read
    /// `icon_name()` off their entry directly.
    bookmarks_icon: String,
    admin_icon: String,
    /// v0.0.63 (item 2): the viewer's My Bookmarks lists
    /// (list_id, name, nodes) — populated only when logged
    /// in AND the My Bookmarks buttonboard switch is on.
    /// Before this round My Bookmarks never appeared on the
    /// ButtonBoard at all; the switch (default off) is what
    /// puts it there.
    my_lists: Vec<(String, String, Vec<model::Node>)>,
    /// v0.0.70: on the HOME panel only, true when the one
    /// candidate board (the DEFAULT_SITE_BOARD tree, or
    /// Bookmarks when unset/unmatched) is filtered out by
    /// its "Show in buttonboard" switch or by access
    /// (logged-in-only tree, anonymous viewer), so the
    /// panel shows NO board section — never a substitute.
    /// The panel keeps its heading, a muted note, and the
    /// empty .bb-sections wrapper the live refresh swaps.
    /// Always false on the /buttonboard page, which shows
    /// every board.
    home_no_board: bool,
}

/// Prepare the board data for a viewer: cloned trees visible to
/// them (public clones for everyone, admin-only clones logged-in
/// only), secrets blanked DEEP for anonymous viewers (the folder
/// modal is fed from the serialised trees, so an anon page must
/// never carry a secret — the blanked secret leaves the `extra.h`
/// has-secret flag behind), and admindash3's autosort applied as
/// a DISPLAY sort (the stored order is untouched) when the site
/// setting is on. Drag is editors-only and off while autosort is
/// on. Moved out of `buttonboard_page` in v0.0.45 — the page and
/// the home panel both start here.
fn prepare_bb(st: &AppState, v: &Viewer, home: bool) -> BbPrepared {
    let mut tree = st.tree.get().as_ref().clone();
    let mut admin_tree = st.admin_tree.get().as_ref().clone();
    let can_edit = v.can_write("navbar") && v.can_write("buttonboard");
    let (mut show_bookmarks, mut show_admin, mut clones, autosort_bookmarks, autosort_admin, bookmarks_icon, admin_icon): (bool, bool, Vec<model::TreeEntry>, bool, bool, String, String) = {
        let mut reg = tree.trees.clone();
        model::ensure_tree_registry(&mut reg);
        let show_bookmarks = reg
            .iter()
            .find(|e| e.id == model::TREE_BOOKMARKS_ID)
            .map(|e| e.show_in_buttonboard)
            .unwrap_or(true);
        let show_admin = reg
            .iter()
            .find(|e| e.id == model::TREE_ADMIN_ID)
            .map(|e| e.show_in_buttonboard)
            .unwrap_or(true);
        let autosort_bookmarks = reg
            .iter()
            .find(|e| e.id == model::TREE_BOOKMARKS_ID)
            .map(|e| e.autosort)
            .unwrap_or(true);
        let autosort_admin = reg
            .iter()
            .find(|e| e.id == model::TREE_ADMIN_ID)
            .map(|e| e.autosort)
            .unwrap_or(true);
        let icon_of = |id: &str, fallback: &str| {
            reg.iter()
                .find(|e| e.id == id)
                .map(|e| e.icon_name().to_string())
                .unwrap_or_else(|| fallback.to_string())
        };
        let bookmarks_icon = icon_of(model::TREE_BOOKMARKS_ID, "bookmark");
        let admin_icon = icon_of(model::TREE_ADMIN_ID, "shield");
        let clones = reg
            .into_iter()
            .filter(|e| !e.builtin)
            .filter(|e| !e.admin_only || v.logged_in())
            // v0.0.63 (item 2): a clone whose buttonboard
            // switch is off leaves the board entirely —
            // tiles, folder-modal JSON and all.
            .filter(|e| e.show_in_buttonboard)
            .collect();
        (show_bookmarks, show_admin, clones, autosort_bookmarks, autosort_admin, bookmarks_icon, admin_icon)
    };
    // v0.0.63 (item 2): My Bookmarks on the board, only for
    // the owner and only when their switch is on.
    let my_autosort = v
        .name()
        .map(|name| crate::bookmarks::default_list_autosort(&st.bookmarks.get(), name))
        .unwrap_or(true);
    let mut my_lists: Vec<(String, String, Vec<model::Node>)> = match v.name() {
        Some(name)
            if crate::bookmarks::default_list_show(&st.bookmarks.get(), name).1 =>
        {
            crate::bookmarks::my_trees(&st.bookmarks.get(), name)
        }
        _ => vec![],
    };
    // v0.0.70: the HOME panel shows ONLY ONE board — the
    // DEFAULT_SITE_BOARD tree when the variable names one,
    // otherwise only Bookmarks (Lock's ask; the panel used
    // to show every board, with the named one first since
    // v0.0.69). The candidate is chosen first
    // (model::DefaultSiteBoard::home_board_id), then the
    // existing visibility/access filtering above still
    // applies to it: clones already lost their hidden and
    // admin-only-for-anon entries, and the built-ins keep
    // their show flags — so a hidden or logged-in-only
    // candidate leaves NO section (home_no_board below),
    // never a substitute board. Filtering here, in
    // prepare_bb, also keeps the other boards' tiles AND
    // their folder-modal JSON out of the home page
    // entirely. My Bookmarks sections never appear on the
    // home panel now (the one board is a site tree); they
    // remain on /buttonboard when their switch is on. The
    // /buttonboard page (home == false) is untouched: it
    // shows every board, as before.
    let home_no_board = if home {
        let candidate = st.default_site_board().home_board_id().to_string();
        show_bookmarks = show_bookmarks && candidate == model::TREE_BOOKMARKS_ID;
        show_admin = show_admin && candidate == model::TREE_ADMIN_ID;
        clones.retain(|c| c.id == candidate);
        my_lists.clear();
        !(show_bookmarks
            || (show_admin && v.logged_in())
            || clones.iter().any(|c| c.id == candidate))
    } else {
        false
    };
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
        for c in clones.iter_mut() {
            strip_secrets(&mut c.nodes);
        }
    }
    // v0.0.67 (item 3): the ButtonBoard master (`site.autosort`,
    // the page checkbox) AND each tree's own switch decide, per
    // tree. The sort itself is model::autosort_nodes — URLs
    // first, then folders, each by title, every level — the
    // same display sort the navbar uses. Stored order untouched.
    let autosort = st.site.get().autosort;
    let mut drag_trees: Vec<String> = Vec::new();
    if autosort && autosort_bookmarks {
        model::autosort_nodes(&mut tree.nodes);
    } else if can_edit {
        drag_trees.push("bookmarks".to_string());
    }
    if autosort && autosort_admin {
        model::autosort_nodes(&mut admin_tree.nodes);
    } else if can_edit {
        drag_trees.push("admin".to_string());
    }
    for c in clones.iter_mut() {
        if autosort && c.autosort {
            model::autosort_nodes(&mut c.nodes);
        } else if can_edit {
            drag_trees.push(format!("clone:{}", c.id));
        }
    }
    if autosort && my_autosort {
        for (_, _, nodes) in my_lists.iter_mut() {
            model::autosort_nodes(nodes);
        }
    }
    let drag = !drag_trees.is_empty();
    BbPrepared {
        tree,
        admin_tree,
        clones,
        can_edit,
        autosort,
        drag,
        drag_trees,
        show_bookmarks,
        show_admin,
        bookmarks_icon,
        admin_icon,
        my_lists,
        home_no_board,
    }
}

fn node_btn(
    n: &model::Node,
    can_edit: bool,
    tree_q: &str,
    drag: bool,
    tree_name: &str,
    // v0.0.78 (item 1): this viewer could drag here, but the
    // tree's autosort is effective, so there is no grip —
    // stamp the tile so a drag attempt toasts why (app.ts).
    autosort_blocked: bool,
) -> Markup {
    // v0.0.27 §10: the "new" badge, same markup as the navbar
    // (layout.rs `menu_item`) — shown on every tile whose flag
    // is live (expiry is computed, never stored).
    let new_badge = if n.is_new_active() {
        html! { span.new-badge title=(n.new_until_label().map(|u| crate::i18n::tf("buttonboard.new_until", &[("date", &u)])).unwrap_or_default()) { (crate::i18n::t("buttonboard.new_badge")) } }
    } else {
        html! {}
    };
    let has_children = !n.children.is_empty();
    // v0.0.52 (item 6): an iframe-mode leaf navigates
    // same-tab to its /open/{id} frame view (nav_href);
    // ordinary leaves keep their new_window behaviour. A
    // node WITH children still renders as a folder button
    // above — its children carry their own click behaviour.
    let href = n.nav_href().unwrap_or_default();
    let open_new = n.new_window && !n.is_iframe();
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

    // v0.0.71 (item 4): a divider on the board is a full-width
    // line row (the .bb-divider grid rule existed for this but
    // the sections filtered dividers OUT, so a divider placed
    // between tiles simply vanished here and could not be
    // edited from the board). Same hover pencil + drag grip
    // as a tile; the label rule is model::divider_label.
    if n.kind == model::NodeKind::Divider {
        return html! {
            div.bb-divider-row data-bb-tile=(n.id.as_str()) data-bb-tree-name=(tree_name) data-autosort=[autosort_blocked.then_some("1")] {
                @if drag {
                    span.bb-drag title=(crate::i18n::t("buttonboard.drag_title")) { (crate::layout::icon("grip-vertical")) }
                }
                span.sep-line aria-hidden="true" {}
                @if let Some(label) = model::divider_label(&n.title) {
                    span.sep-label { (label) }
                    span.sep-line aria-hidden="true" {}
                }
                @if can_edit {
                    button.bb-edit type="button" title=(crate::i18n::t("buttonboard.edit"))
                        hx-get=(format!("/admin/nodes/{}/edit{}", n.id, tree_q))
                        hx-target="#modal-body" {
                        (crate::layout::icon("pencil"))
                    }
                }
            }
        };
    }
    html! {
        div.bb-btn-wrap data-bb-tile=(n.id.as_str()) data-bb-tree-name=(tree_name) data-autosort=[autosort_blocked.then_some("1")] {
            // v0.0.23: the drag grip (editors, autosort off) —
            // the inline script makes the whole tile draggable
            // from here, like the board's post grip.
            @if drag {
                span.bb-drag title=(crate::i18n::t("buttonboard.drag_title")) { (crate::layout::icon("grip-vertical")) }
            }
            @if has_children {
                button.bb-btn type="button"
                    data-bb-open=(n.id.as_str())
                    data-bb-title=(n.title.as_str())
                    data-bb-tree=(tree_q)
                    title=(n.title.as_str()) {
                    (icon_m)
                    span.bb-btn-label { (n.title) (new_badge) }
                    span.bb-btn-meta { (crate::i18n::tf("buttonboard.items_count", &[("count", &n.children.len().to_string())])) }
                }
            } @else if n.kind == model::NodeKind::Js {
                button.bb-btn type="button" data-navjs-id=(n.id.as_str())
                    title=(crate::i18n::tf("buttonboard.open_js_item", &[("title", &n.title)])) {
                    (icon_m)
                    span.bb-btn-label { (n.title) (new_badge) }
                    span.bb-btn-meta { "JavaScript" }
                }
            } @else if let Some(ref wid) = n.widget_id {
                button.bb-btn type="button" data-widget-id=(wid.as_str())
                    title=(crate::i18n::tf("buttonboard.open_widget", &[("title", &n.title)])) {
                    (icon_m)
                    span.bb-btn-label { (n.title) (new_badge) }
                    span.bb-btn-meta { (crate::i18n::t("buttonboard.widget_meta")) }
                }
            } @else if !href.is_empty() {
                a.bb-btn href=(href.as_str())
                    target=[open_new.then_some("_blank")]
                    rel=[open_new.then_some("noopener noreferrer")]
                    title=(n.title.as_str())
                    data-nonstandard-url=[n.nonstandard_url()]
                    data-nonstandard-comments=[n.nonstandard_url().and_then(|_| (!n.comments.is_empty()).then_some(n.comments.as_str()))] {
                    (icon_m)
                    span.bb-btn-label { (n.title) (new_badge) (crate::layout::iframe_badge(n)) }
                }
            } @else {
                div.bb-btn title=(n.title.as_str()) {
                    (icon_m)
                    span.bb-btn-label { (n.title) (new_badge) }
                }
            }
            @if can_edit {
                button.bb-edit type="button" title=(crate::i18n::t("buttonboard.edit"))
                    hx-get=(format!("/admin/nodes/{}/edit{}", n.id, tree_q))
                    hx-target="#modal-body" {
                    (crate::layout::icon("pencil"))
                }
            }
        }
    }
}

/// The board sections, grouped per tree with the tree's name as
/// the group heading — ONE renderer for the /buttonboard page
/// and the home-page panel (v0.0.45). The built-in headings are
/// parameters: the page passes its i18n strings (unchanged), the
/// home panel passes the registry names, so a renamed tree shows
/// its real name at home exactly as in the navbar. The
/// Administrative section renders ONLY for logged-in viewers —
/// for anonymous viewers its data is not in the page at all
/// (server-side exclusion, not CSS hiding).
fn bb_sections(
    prep: &BbPrepared,
    logged_in: bool,
    bookmarks_heading: &str,
    admin_heading: &str,
    can_edit: bool,
    _drag: bool,
    is_admin: bool,
    crud: bool,
) -> Markup {
    // v0.0.58 (item 4): the per-tree CRUD buttons for the full
    // /buttonboard page — the SAME flows the navbar uses, not new
    // ones: Add opens the add-item modal for this tree (GET
    // /admin/nodes/new, the nav "+" URL incl. ?tree=), Clone opens
    // the tree-clone modal (?from=nav, so it returns here with the
    // Undo toast), Delete asks the shared confirm first and flashes
    // the tree red (item 3) before posting (also ?from=nav, so the
    // Undo toast brings the user back here). Gating mirrors the
    // navbar exactly: Add is editors-and-up, Clone/Delete-tree are
    // admin-only, Delete only for cloned trees (built-ins never get
    // the button, and tree_delete refuses them server-side too).
    // `crud` is false for the home-page panel, which keeps exactly
    // the sections it always had — the buttons live on /buttonboard
    // only. Each section also carries data-tree-flash (item 3), so
    // a delete from anywhere washes THIS section red.
    let crud_btns = |reg_id: &str, name: &str, tree_q: &str, builtin: bool| -> Markup {
        if !crud {
            return html! {};
        }
        let add_url = if tree_q.is_empty() {
            "/admin/nodes/new".to_string()
        } else {
            format!("/admin/nodes/new{tree_q}")
        };
        html! {
            @if can_edit {
                // v0.0.59 (item 2): icon("plus") + the label — and
                // the label itself is clean now (" New top-level
                // item"). It used to start with its own "＋", so
                // this button read "+ + New top-level item". The
                // Manage twin (admin.rs) carries the same icon.
                button.btn.small.bb-section-add type="button" hx-get=(add_url) hx-target="#modal-body"
                    title=(crate::i18n::tf("chrome.add_item", &[("context", &crate::i18n::tf("chrome.add_top_level", &[("name", name)]))])) { (crate::layout::icon("plus")) (crate::i18n::t("admin.new_top_level_item")) }
            }
            @if is_admin {
                button.btn.small.bb-section-clone type="button" hx-get=(format!("/admin/trees/{reg_id}/clone?from=nav")) hx-target="#modal-body"
                    title=(crate::i18n::tf("chrome.clone_tree_title", &[("name", name)])) { (crate::layout::icon("copy")) (crate::i18n::t("admin.clone_tree")) }
                @if !builtin {
                    button.btn.small.bb-section-delete.danger type="button"
                        hx-post=(format!("/admin/trees/{reg_id}/delete?from=nav"))
                        hx-on--confirm=[Some(crate::admin::ask_then_issue_flash(&crate::i18n::t("admin.delete_tree_q"), &crate::i18n::tf("admin.delete_tree_confirm", &[("name", name)]), Some(reg_id)))]
                        title=(crate::i18n::t("admin.delete_tree_title")) { (crate::layout::icon("trash-2")) (crate::i18n::t("admin.delete_tree")) }
                }
            }
        }
    };
    // v0.0.63 (items 2+4): the sections ride in one
    // .bb-sections wrapper so the live refresh
    // (EURefreshButtonBoard) can swap the WHOLE set —
    // a section appearing/disappearing when a tree switch
    // flips — without touching the folder modal or its
    // script, which live outside the wrapper.
    // v0.0.69 (item 2) collected sections with their keys so
    // the home panel could emit the DEFAULT_SITE_BOARD
    // section first; v0.0.70 made the home panel show ONLY
    // that one board (prepare_bb filters), so the keys are
    // vestigial ordering scaffolding — kept because the
    // collect-then-emit shape is what the .bb-sections
    // live-refresh swap relies on, and the /buttonboard
    // page still emits every section in registry order.
    let mut sections: Vec<(String, Markup)> = Vec::new();
    if prep.show_bookmarks {
        sections.push(("bookmarks".to_string(), html! {
        section.bb-section data-bb-section="bookmarks" data-tree-flash="bookmarks" {
            h2 { (crate::layout::icon(&prep.bookmarks_icon)) (bookmarks_heading)
                (crud_btns(crate::model::TREE_BOOKMARKS_ID, bookmarks_heading, "", true))
                @if can_edit {
                    button.btn.small.bb-section-tags type="button" data-tag-editor data-tag-scope="tree:bookmarks" data-tag-label=(bookmarks_heading) { (crate::layout::icon("tag")) (crate::i18n::tf("tags.title_in", &[("name", bookmarks_heading)])) }
                }
            }
            div.bb-grid {
                @for n in &prep.tree.nodes {
                                            (node_btn(n, can_edit, "", prep.drag_trees.iter().any(|t| t == "bookmarks"), "bookmarks", can_edit && !prep.drag_trees.iter().any(|t| t == "bookmarks")))
                }
            }
        }
        }));
    }
    if logged_in && prep.show_admin {
        sections.push(("admin".to_string(), html! {
            section.bb-section data-bb-section="admin" data-tree-flash="admin" {
                h2 { (crate::layout::icon(&prep.admin_icon)) (admin_heading)
                    (crud_btns(crate::model::TREE_ADMIN_ID, admin_heading, "?tree=admin", true))
                    @if can_edit {
                        button.btn.small.bb-section-tags type="button" data-tag-editor data-tag-scope="tree:admin" data-tag-label=(admin_heading) { (crate::layout::icon("tag")) (crate::i18n::tf("tags.title_in", &[("name", admin_heading)])) }
                    }
                }
                div.bb-grid {
                    @for n in &prep.admin_tree.nodes {
                                                    (node_btn(n, can_edit, "?tree=admin", prep.drag_trees.iter().any(|t| t == "admin"), "admin", can_edit && !prep.drag_trees.iter().any(|t| t == "admin")))
                    }
                }
            }
        }));
    }
    for c in &prep.clones {
        sections.push((format!("clone:{}", c.id), html! {
            section.bb-section data-bb-section=(format!("clone:{}", c.id)) data-tree-flash=(c.id) {
                h2 { (crate::layout::icon(c.icon_name())) (c.name)
                    (crud_btns(&c.id, &c.name, &format!("?tree=clone:{}", c.id), false))
                    @if can_edit {
                        button.btn.small.bb-section-tags type="button" data-tag-editor data-tag-scope=(format!("tree:{}", c.id)) data-tag-label=(c.name) { (crate::layout::icon("tag")) (crate::i18n::tf("tags.title_in", &[("name", &c.name)])) }
                    }
                }
                div.bb-grid {
                    @for n in &c.nodes {
                                                    (node_btn(n, can_edit, &format!("?tree=clone:{}", c.id), prep.drag_trees.iter().any(|t| t == &format!("clone:{}", c.id)), &format!("clone:{}", c.id), can_edit && !prep.drag_trees.iter().any(|t| t == &format!("clone:{}", c.id))))
                    }
                }
            }
        }));
    }
    // v0.0.63 (item 2): My Bookmarks sections (owner
    // only, switch on — prepare_bb decides). Tiles are
    // read-only here: the edit pencil and drag belong to
    // the site trees; My items edit from the navbar /
    // Manage like always. The folder modal reads them
    // from the "my" map in #bb-tree-data.
    for (list_id, name, nodes) in &prep.my_lists {
        sections.push((format!("my:{list_id}"), html! {
            section.bb-section data-bb-section=(format!("my:{list_id}")) data-tree-flash="my-bookmarks" {
                h2 { (crate::layout::icon("bookmark")) (name)
                    @if crud && can_edit {
                        button.btn.small.bb-section-tags type="button" data-tag-editor data-tag-scope=(format!("my:{list_id}")) data-tag-label=(name) { (crate::layout::icon("tag")) (crate::i18n::tf("tags.title_in", &[("name", name)])) }
                    }
                }
                div.bb-grid {
                    @for n in nodes {
                                                    (node_btn(n, false, &format!("?tree=my:{list_id}"), false, &format!("my:{list_id}"), false))
                    }
                }
            }
        }));
    }
    html! {
      div.bb-sections {
        @for (_, section) in &sections { (section) }
      }
    }
}

/// The folder-drill-in machinery: the #bb-modal dialog, the
/// #bb-tree-data JSON the modal script is fed from, and the
/// script itself. Shared by the /buttonboard page and the
/// home-page panel (v0.0.45) — folder tiles carry `data-bb-open`
/// in both places, so both need exactly one copy of this. For
/// anonymous viewers the JSON's "admin" list is EMPTY: the
/// Administrative tree's data never reaches an anon page.
fn bb_folder_assets(prep: &BbPrepared, logged_in: bool, drag: bool) -> Markup {
    let clones_json: serde_json::Map<String, Value> = prep
        .clones
        .iter()
        .map(|e| (e.id.clone(), serde_json::to_value(&e.nodes).unwrap_or(Value::Null)))
        .collect();
    // v0.0.63 (item 2): My Bookmarks lists for the folder
    // modal (empty unless the owner turned the switch on).
    let my_json: serde_json::Map<String, Value> = prep
        .my_lists
        .iter()
        .map(|(id, _, nodes)| (id.clone(), serde_json::to_value(nodes).unwrap_or(Value::Null)))
        .collect();
    let tree = &prep.tree;
    let admin_tree = &prep.admin_tree;
    let can_edit = prep.can_edit;
    let autosort = prep.autosort;
    html! {
        dialog #bb-modal {
            div.bb-modal-head id="bb-modal-drag" {
                button.bb-back type="button" id="bb-back" hidden { (crate::layout::icon("arrow-left")) (crate::i18n::t("buttonboard.back")) }
                h2 #bb-modal-title.modal-title { (crate::i18n::t("buttonboard.items")) }
                form method="dialog" style="margin:0" {
                    button.btn type="submit" aria-label=(crate::i18n::t("buttonboard.close")) { (crate::layout::icon("x")) }
                }
            }
            div.bb-modal-body id="bb-modal-body" {}
        }
        script id="bb-tree-data" type="application/json" {
            (maud::PreEscaped(serde_json::to_string(&serde_json::json!({
                // v0.0.63 (item 2): a tree whose buttonboard
                // switch is off contributes NO data either —
                // its section is gone, so its folder JSON
                // would only be dead weight in the page.
                "bookmarks": if prep.show_bookmarks { tree.nodes.clone() } else { vec![] },
                "admin": if logged_in && prep.show_admin { admin_tree.nodes.clone() } else { vec![] },
                "clones": clones_json,
                "my": my_json,
                "can_edit": can_edit,
                "logged_in": logged_in,
                "autosort": autosort,
                "drag": drag,
                "drag_trees": prep.drag_trees,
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
    // v0.0.63 (item 2): My Bookmarks lists ride in data.my.
    const my = (treeQ || '').match(/my:([^&]+)/);
    if (my && data.my) return data.my[my[1]] || [];
    return data.bookmarks;
  }
  function treeNameFor(treeQ) {
    if ((treeQ || '').includes('admin')) return 'admin';
    const m = (treeQ || '').match(/clone:([^&]+)/);
    if (m) return 'clone:' + m[1];
    const my = (treeQ || '').match(/my:([^&]+)/);
    if (my) return 'my:' + my[1];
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
    // v0.0.71 (item 4): dividers render as line rows in the
    // folder modal too — they were filtered out here, so a
    // divider inside a folder was invisible and uneditable
    // from the board. They keep their drag grip + edit
    // pencil, like every other row.
    const kids = node.children || [];
    // v0.0.63 (item 3): a LONG list gets the wide/tall
    // geometry (.bb-modal-long in panels.css — wider and
    // taller, but never over the top navbar, the left
    // navbar or the search box). Short lists keep the
    // exact size they have always had.
    // v0.0.64 (item 3): when the long/short class FLIPS, drop
    // any inline geometry a previous drag/resize/maximise-
    // restore left on the dialog — inline width/left beat the
    // class geometry, so a folder opened after resizing a
    // short list (or vice versa) kept the old size/position
    // and sat narrow or off-centre. Same class as last time:
    // the user's dragged position is kept, as everywhere else.
    const long = kids.length > 8;
    if (modal.classList.contains('bb-modal-long') !== long && !modal.classList.contains('maximized')) {
      modal.style.width = '';
      modal.style.height = '';
      modal.style.left = '';
      modal.style.top = '';
      modal.style.margin = '';
      modal.style.maxWidth = '';
      modal.style.maxHeight = '';
      modal.style.position = '';
    }
    modal.classList.toggle('bb-modal-long', long);
    title.textContent = node.title || 'Items';
    backBtn.hidden = stack.length <= 1;
    if (!kids.length) {
      body.innerHTML = '<p class="muted">No items in this folder.</p>';
      return;
    }
    body.innerHTML = kids.map(n => {
      const hasKids = (n.children || []).length > 0;
      const url = n.url || '';
      const isJs = n.kind === 'js';
      const wid = n.widget_id || '';
      // v0.0.52 (item 6): iframe-mode leaves navigate
      // same-tab to /open/{id} (the server resolves the
      // stored URL); the meta line still shows the real
      // destination. Mirrors Node::is_iframe/nav_href.
      const framed = !!n.open_in_iframe && !!url && !wid && !isJs;
      const openNew = !!n.new_window && !framed;
      const href = framed ? '/open/' + n.id : url;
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
      // v0.0.46 (item 7): a revealed secret shows the key icon
      // AND the secret text together (icon first) — the text used
      // to REPLACE the key, so the row lost its "this is a
      // secret" marker exactly when the secret was visible.
      // v0.0.47 (item 4): NO space between the key and the text —
      // the secret starts right at the icon's right edge, the
      // same adjacency the search dropdown's .secret-pair gets.
      if (data.logged_in && n.secret) metaBits.push('<span class="bb-row-secret" title="Secret">' + iconSvg('key') + esc(n.secret) + '</span>');
      else if (n.secret || n.h) metaBits.push('<span class="bb-row-key" title="Has a secret — log in to see it">🔑</span>');
      if (hasKids) metaBits.push('<span class="bb-btn-meta">' + (n.children || []).length + ' items</span>');
      const newBadge = isNew(n) ? '<span class="new-badge" title="New until ' + esc(newUntil(n)) + '">new</span>' : '';
      const frameBadge = framed ? '<span class="iframe-badge" title="Opens inside admindash4">' + iconSvg('monitor') + '</span>' : '';
      const text = '<span class="bb-row-text"><span class="bb-row-title">' + esc(n.title) + newBadge + frameBadge + '</span>'
        + (metaBits.length ? '<span class="bb-row-meta">' + metaBits.join('') + '</span>' : '') + '</span>';
      let main;
      if (n.kind === 'divider') {
        // The label rule mirrors model::divider_label:
        // placeholder titles (empty, DIVIDER..., a bare rule)
        // render as a plain line.
        const t = String(n.title || '').trim();
        const label = t && !/^divider/i.test(t) && !/^[-\u2014\u2013\u2500=]+$/.test(t)
          ? '<span class="sep-label">' + esc(t) + '</span><span class="sep-line" aria-hidden="true"></span>' : '';
        main = '<span class="bb-row-divider"><span class="sep-line" aria-hidden="true"></span>' + label + '</span>';
      } else if (hasKids) {
        main = '<button type="button" class="bb-row-btn" data-bb-open="' + esc(n.id) + '" data-bb-title="' + esc(n.title) + '" data-bb-tree="' + esc(treeQ) + '">'
          + iconSvg('folder') + ' ' + text + '</button>';
      } else if (isJs) {
        main = '<button type="button" class="bb-row-btn" data-navjs-id="' + esc(n.id) + '">'
          + iconSvg('zap') + ' ' + text + '</button>';
      } else if (wid) {
        main = '<button type="button" class="bb-row-btn" data-widget-id="' + esc(wid) + '">'
          + iconSvg('zap') + ' ' + text + '</button>';
      } else if (url) {
        // v0.0.78 (item 6): stamp the stored URL + comments
        // so app.ts can classify and toast a non-standard
        // click (iframe rows skip it: they go to /open/{id}).
        main = '<a href="' + esc(href) + '"' + (openNew ? ' target="_blank" rel="noopener noreferrer"' : '')
          + (framed ? '' : ' data-node-url="' + esc(url) + '" data-node-comments="' + esc(n.comments || '') + '"') + '>'
          + iconSvg('link') + ' ' + text + '</a>';
      } else {
        main = '<span class="bb-row-btn">' + iconSvg('circle-question-mark') + ' ' + text + '</span>';
      }
      // v0.0.63 (item 2): My Bookmarks rows get no site-tree
      // edit pencil (their editor is the per-user one).
      const edit = data.can_edit && !(treeQ || '').includes('my:')
        ? '<button type="button" class="btn small" title="Edit" hx-get="/admin/nodes/' + esc(n.id) + '/edit' + esc(treeQ) + '" hx-target="#modal-body">' + iconSvg('pencil') + '</button>'
        : '';
      // v0.0.67 (item 3): grip only for a tree whose autosort
      // is not effective (drag_trees from the server).
      const grip = data.drag && (data.drag_trees || []).includes(treeNameFor(treeQ))
        ? '<span class="bb-drag" title="Drag to re-order">' + iconSvg('grip-vertical') + '</span>'
        : '';
      const treeName = treeNameFor(treeQ);
      // v0.0.78 (item 1): no grip because autosort is
      // effective for this tree (and this viewer could
      // otherwise drag) — stamp the row so a drag attempt
      // toasts why (app.ts). My Bookmarks rows never drag
      // here at all, autosort or not, so they are excluded.
      const autosortBlocked = data.can_edit && !treeName.startsWith('my:')
        && !(data.drag_trees || []).includes(treeName);
      return '<div class="bb-modal-row' + (n.kind === 'divider' ? ' bb-modal-divider' : '') + '" data-bb-tile="' + esc(n.id) + '" data-bb-tree-name="' + treeName + '" data-bb-parent="' + esc(node.id) + '"' + (autosortBlocked ? ' data-autosort="1"' : '') + '>' + grip + main + edit + '</div>';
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
    // v0.0.63 (items 2+4): swap the WHOLE .bb-sections set,
    // not grid-by-grid — a tree switch flipping (or a tree
    // created/deleted) adds or removes a whole section,
    // which pairing by key could never do. The modal and
    // this script live outside the wrapper, so they (and
    // the open folder stack) survive the swap.
    const freshSections = doc.querySelector('.bb-sections');
    const liveSections = document.querySelector('.bb-sections');
    if (freshSections && liveSections) {
      liveSections.innerHTML = freshSections.innerHTML;
      if (window.htmx) window.htmx.process(liveSections);
    }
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
      if (res.ok) {
        // v0.0.40: autosort is undoable — show the toast (it
        // survives the reload via sessionStorage), like tag delete.
        try { const d = await res.clone().json(); if (d.undo_token && window.Ad4Undo) window.Ad4Undo.show(d.undo_token, d.undo_label || 'Autosort'); } catch {}
        location.reload();
      }
      else { sortBox.checked = !sortBox.checked; alert('Could not change autosort.'); }
    });
  }

  // v0.0.51 (item 5): the Tag Editor moved to the shared
  // app.ts modal (scoped: all trees here, per-tree on each
  // section) — this inline block is gone; the buttons carry
  // data-tag-editor and app.ts owns the rest.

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
      if (res.ok) {
        // v0.0.40: the drag answer carries an undo_token (the
        // navbar drag has always read it; this handler used to
        // throw the body away). Show the Undo toast with the
        // drag confirm wording, then reload — it survives via
        // sessionStorage.
        try {
          const d = await res.clone().json();
          if (d.undo_token && window.Ad4Undo) {
            if (window.Ad4Undo.show) window.Ad4Undo.show(d.undo_token, d.undo_label || src.title, undefined, { verb: 'Moved', confirmTitle: 'Undo the DRAG operation?', confirmMessage: 'Are you sure you want to undo the DRAG operation? This will move "' + (d.undo_label || src.title) + '" back to where it was.' });
          }
        } catch {}
        location.reload();
      }
      else if (window.Ad4Toast) window.Ad4Toast('Could not move that item (it may be too deeply nested for that folder).', 'error');
      else alert('Could not move that item (it may be too deeply nested for that folder).');
    });
  }
  modal.addEventListener('close', () => { stack.length = 0; backBtn.hidden = true; });
})();"##))
        }
    }
}

/// The home-page Button Board section (v0.0.45): ONE board
/// since v0.0.70 — the DEFAULT_SITE_BOARD tree's, or only
/// Bookmarks when the variable is unset/unmatched
/// (prepare_bb filters; the /buttonboard page still shows
/// every board) — with the tree's name as the group
/// heading, from the same `bb_sections` renderer the
/// /buttonboard page uses.
/// There is no summary/mini view and no "Open full board" button
/// anymore (the old `buttonboard_open_full_default` setting is
/// retired; its stored field remains for serde compat only).
/// Logged-in editors get the full perms mode (the same edit
/// pencils as the board page); everyone else — including
/// anonymous visitors — gets read-only tiles, and anonymous
/// viewers never receive Administrative-tree data at all
/// (prepare_bb + bb_sections exclude it server-side). Tile DRAG
/// is off here on purpose: on the home page, drag belongs to the
/// panels themselves (initPanelDrag); reordering buttons happens
/// on the board page and in the navbar.
pub(crate) fn home_buttonboard_panel(st: &AppState, v: &Viewer) -> Markup {
    let prep = prepare_bb(st, v, true);
    // Group headings are the registry names — a renamed tree
    // shows its real name here, exactly as in the navbar.
    let mut reg = prep.tree.trees.clone();
    model::ensure_tree_registry(&mut reg);
    let name_of = |key: &str| {
        reg.iter()
            .find(|e| e.nodes_key == key || e.id == key)
            .map(|e| e.name.clone())
            .unwrap_or_else(|| key.to_string())
    };
    let bm_name = name_of("tree");
    let ad_name = name_of("admin_tree");
    html! {
        div.panel-head {
            h2 { (crate::i18n::t("buttonboard.title")) }
        }
        // v0.0.70: the one candidate board is hidden from
        // the ButtonBoard or logged-in-only for this
        // viewer — say so plainly instead of leaving a bare
        // heading. The empty .bb-sections wrapper below
        // stays, so the live refresh and the side toggle
        // keep working exactly as before.
        @if prep.home_no_board {
            p.muted { (crate::i18n::t("buttonboard.home_no_board")) }
        }
        (bb_sections(&prep, v.logged_in(), &bm_name, &ad_name, prep.can_edit, false, v.is_admin(), false))
        (bb_folder_assets(&prep, v.logged_in(), false))
    }
}


/// The canonical key of a tag for the Tag Editor: node tags are
/// stored bare (`rust`), the site tag list carries the `#`
/// (`#rust`) — both spellings are the same tag (v0.0.23).
fn tag_key(s: &str) -> String {
    s.trim().trim_start_matches('#').to_lowercase()
}

/// v0.0.51 (item 5): the Tag Editor's scope. One editor, three
/// scopes: every site tree at once, one site tree by registry
/// id (Bookmarks, Administrative, any clone), or one of the
/// viewer's own My Bookmarks lists. Wire form: `"all"`,
/// `"tree:<registry-id>"`, `"my:<list-id>"`.
#[derive(Clone, PartialEq, Debug)]
enum TagScope {
    All,
    Tree(String),
    MyList(String),
}

impl TagScope {
    fn parse(s: &str) -> Option<TagScope> {
        if s == "all" {
            return Some(TagScope::All);
        }
        if let Some(id) = s.strip_prefix("tree:") {
            if !id.is_empty() {
                return Some(TagScope::Tree(id.to_string()));
            }
        }
        if let Some(id) = s.strip_prefix("my:") {
            return Some(TagScope::MyList(if id.is_empty() { "default".to_string() } else { id.to_string() }));
        }
        None
    }

    fn as_str(&self) -> String {
        match self {
            TagScope::All => "all".to_string(),
            TagScope::Tree(id) => format!("tree:{id}"),
            TagScope::MyList(id) => format!("my:{id}"),
        }
    }

    fn is_site(&self) -> bool {
        !matches!(self, TagScope::MyList(_))
    }
}

/// Does this viewer may use this scope? Site scopes are
/// editors-only (the Tag Editor rewrites other people's
/// trees); a My Bookmarks scope is the owner's own list, so
/// any logged-in user may edit their own.
fn scope_allowed(v: &Viewer, scope: &TagScope) -> bool {
    match scope {
        TagScope::MyList(_) => v.logged_in(),
        _ => v.can_edit(),
    }
}

fn walk_tag_nodes(nodes: &[Node], f: &mut dyn FnMut(&Node)) {
    for n in nodes {
        f(n);
        walk_tag_nodes(&n.children, f);
    }
}

fn walk_tag_nodes_mut(nodes: &mut [Node], f: &mut dyn FnMut(&mut Node)) {
    for n in nodes.iter_mut() {
        f(n);
        walk_tag_nodes_mut(&mut n.children, f);
    }
}

/// Visit every (location, node) in scope, read-only. Location
/// is the tree registry id, or `my:<list-id>` for a personal
/// list. Cloned trees are included in `All` (the v0.0.23
/// editor never saw them — a rename silently skipped every
/// clone's tags).
fn each_scope_node(data: &crate::store::AdmindashData, scope: &TagScope, user: Option<&str>, f: &mut dyn FnMut(&str, &Node)) {
    match scope {
        TagScope::All => {
            walk_tag_nodes(&data.tree.nodes, &mut |n| f(model::TREE_BOOKMARKS_ID, n));
            walk_tag_nodes(&data.admin_tree.nodes, &mut |n| f(model::TREE_ADMIN_ID, n));
            for e in data.tree.trees.iter().filter(|e| !e.builtin) {
                walk_tag_nodes(&e.nodes, &mut |n| f(&e.id, n));
            }
        }
        TagScope::Tree(id) => {
            if id == model::TREE_BOOKMARKS_ID {
                walk_tag_nodes(&data.tree.nodes, &mut |n| f(id, n));
            } else if id == model::TREE_ADMIN_ID {
                walk_tag_nodes(&data.admin_tree.nodes, &mut |n| f(id, n));
            } else if let Some(e) = data.tree.trees.iter().find(|e| &e.id == id) {
                walk_tag_nodes(&e.nodes, &mut |n| f(id, n));
            }
        }
        TagScope::MyList(list_id) => {
            if let Some(user) = user {
                if let Some(l) = data
                    .admin_bookmarks
                    .lists
                    .iter()
                    .find(|l| l.username.eq_ignore_ascii_case(user) && &l.id == list_id)
                {
                    let loc = format!("my:{list_id}");
                    walk_tag_nodes(&l.nodes, &mut |n| f(&loc, n));
                }
            }
        }
    }
}

/// The mutable twin of `each_scope_node`.
fn each_scope_node_mut(data: &mut crate::store::AdmindashData, scope: &TagScope, user: Option<&str>, f: &mut dyn FnMut(&str, &mut Node)) {
    match scope {
        TagScope::All => {
            walk_tag_nodes_mut(&mut data.tree.nodes, &mut |n| f(model::TREE_BOOKMARKS_ID, n));
            walk_tag_nodes_mut(&mut data.admin_tree.nodes, &mut |n| f(model::TREE_ADMIN_ID, n));
            for e in data.tree.trees.iter_mut().filter(|e| !e.builtin) {
                let id = e.id.clone();
                walk_tag_nodes_mut(&mut e.nodes, &mut |n| f(&id, n));
            }
        }
        TagScope::Tree(id) => {
            if id == model::TREE_BOOKMARKS_ID {
                walk_tag_nodes_mut(&mut data.tree.nodes, &mut |n| f(id, n));
            } else if id == model::TREE_ADMIN_ID {
                walk_tag_nodes_mut(&mut data.admin_tree.nodes, &mut |n| f(id, n));
            } else if let Some(e) = data.tree.trees.iter_mut().find(|e| &e.id == id) {
                walk_tag_nodes_mut(&mut e.nodes, &mut |n| f(id, n));
            }
        }
        TagScope::MyList(list_id) => {
            if let Some(user) = user {
                if let Some(l) = data
                    .admin_bookmarks
                    .lists
                    .iter_mut()
                    .find(|l| l.username.eq_ignore_ascii_case(user) && &l.id == list_id)
                {
                    let loc = format!("my:{list_id}");
                    walk_tag_nodes_mut(&mut l.nodes, &mut |n| f(&loc, n));
                }
            }
        }
    }
}

/// Is this scope real (the tree / list exists)? `All` always is.
fn scope_exists(data: &crate::store::AdmindashData, scope: &TagScope, user: Option<&str>) -> bool {
    match scope {
        TagScope::All => true,
        TagScope::Tree(id) => {
            id == model::TREE_BOOKMARKS_ID
                || id == model::TREE_ADMIN_ID
                || data.tree.trees.iter().any(|e| &e.id == id)
        }
        TagScope::MyList(list_id) => match user {
            Some(user) => {
                list_id == "default"
                    || data
                        .admin_bookmarks
                        .lists
                        .iter()
                        .any(|l| l.username.eq_ignore_ascii_case(user) && &l.id == list_id)
            }
            None => false,
        },
    }
}

/// Every tag in scope, with its node count — the Tag Editor's
/// data. The all-trees scope also lists site-list tags with no
/// nodes (count 0), as the v0.0.23 editor did; narrower scopes
/// list only tags actually present there.
fn collect_tags_scoped(st: &AppState, scope: &TagScope, user: Option<&str>) -> Vec<(String, usize, bool)> {
    let data = st.data.get();
    let mut counts: std::collections::BTreeMap<String, (String, usize)> = std::collections::BTreeMap::new();
    each_scope_node(&data, scope, user, &mut |_loc, n| {
        for t in &n.tags {
            let k = tag_key(t);
            if k.is_empty() {
                continue;
            }
            let e = counts.entry(k).or_insert_with(|| (t.trim_start_matches('#').to_string(), 0));
            e.1 += 1;
        }
    });
    let listed: HashSet<String> = data.tags.iter().map(|t| tag_key(t)).collect();
    if matches!(scope, TagScope::All) {
        for t in &data.tags {
            let k = tag_key(t);
            if !k.is_empty() {
                counts.entry(k).or_insert_with(|| (t.trim_start_matches('#').to_string(), 0));
            }
        }
    }
    counts.into_iter().map(|(k, (name, count))| (name, count, listed.contains(&k))).collect()
}

fn tags_json(tags: Vec<(String, usize, bool)>) -> Value {
    let tags: Vec<Value> = tags
        .into_iter()
        .map(|(tag, count, in_list)| json!({ "tag": tag, "count": count, "in_list": in_list }))
        .collect();
    json!({ "tags": tags })
}

/// GET /tags?scope=… — the shared Tag Editor's list (v0.0.51).
pub async fn tags_list(
    State(st): State<AppState>,
    v: Viewer,
    axum::extract::Query(q): axum::extract::Query<std::collections::HashMap<String, String>>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    let scope = q.get("scope").and_then(|s| TagScope::parse(s)).ok_or_else(|| crate::error::AppError::bad(crate::i18n::t("tags.err_missing")))?;
    if !scope_allowed(&v, &scope) {
        return Err(crate::error::AppError::forbidden());
    }
    let user = v.name().map(str::to_string);
    if !scope_exists(&st.data.get(), &scope, user.as_deref()) {
        return Err(crate::error::AppError::not_found(crate::i18n::t("tags.err_missing")));
    }
    Ok(axum::Json(tags_json(collect_tags_scoped(&st, &scope, user.as_deref()))))
}

/// GET /buttonboard/tags — the original Tag Editor list route,
/// kept for compatibility; it is the all-trees scope now
/// (cloned trees included, where v0.0.23 saw only two trees).
pub async fn buttonboard_tags(
    State(st): State<AppState>,
    v: Viewer,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    if !v.can_edit() {
        return Err(crate::error::AppError::forbidden());
    }
    Ok(axum::Json(tags_json(collect_tags_scoped(&st, &TagScope::All, None))))
}

/// Does any SITE tree node carry this tag? (The site tag list
/// keeps an entry while any site node uses it.)
fn site_tag_in_use(data: &crate::store::AdmindashData, key: &str) -> bool {
    let mut found = false;
    each_scope_node(data, &TagScope::All, None, &mut |_loc, n| {
        if n.tags.iter().any(|t| tag_key(t) == key) {
            found = true;
        }
    });
    found
}

/// The (location, node-id) pairs carrying a tag in scope — the
/// undo stash payload for a rename/delete.
fn collect_scope_tag_nodes(data: &crate::store::AdmindashData, scope: &TagScope, user: Option<&str>, key: &str) -> Vec<Value> {
    let mut out = vec![];
    each_scope_node(data, scope, user, &mut |loc, n| {
        if n.tags.iter().any(|t| tag_key(t) == key) {
            out.push(json!({ "tree": loc, "id": n.id }));
        }
    });
    out
}

/// Rewrite one tag in scope (rename when `to` is Some, delete
/// when None) in ONE store mutation, so History gets one
/// described backup for the whole operation (the v0.0.23
/// version wrote three times — tree, admin tree, site list —
/// minting three History rows per rename). Node tags stay
/// bare; the site list keeps its `#`. Site-list rules: a
/// rename adds the new tag to the list and drops the old one
/// only when no site node carries it any more; a delete drops
/// the list entry on the same condition. A My Bookmarks scope
/// never touches the site list.
fn rewrite_tag_scoped(data: &mut crate::store::AdmindashData, scope: &TagScope, user: Option<&str>, from_key: &str, to: Option<&str>) {
    each_scope_node_mut(data, scope, user, &mut |_loc, n| match to {
        // Rename in place; the dedup pass merges it with an
        // existing spelling of the new tag on the same item
        // (merge semantics, as admindash3's editor behaved).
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
    });
    if scope.is_site() {
        match to {
            Some(new) => {
                if !data.tags.iter().any(|t| tag_key(t) == tag_key(new)) {
                    data.tags.push(format!("#{new}"));
                }
                if !site_tag_in_use(data, from_key) {
                    data.tags.retain(|t| tag_key(t) != from_key);
                }
            }
            None => {
                if !site_tag_in_use(data, from_key) {
                    data.tags.retain(|t| tag_key(t) != from_key);
                }
            }
        }
    }
}

#[derive(serde::Deserialize)]
pub struct TagRenameForm {
    from: String,
    to: String,
    #[serde(default)]
    scope: Option<String>,
}

#[derive(serde::Deserialize)]
pub struct TagNameForm {
    tag: String,
    #[serde(default)]
    scope: Option<String>,
}

/// The scope a tag operation addresses: the request's scope,
/// defaulting to all-trees (the original /buttonboard routes
/// send none).
fn form_scope(f: &Option<String>) -> Result<TagScope, crate::error::AppError> {
    match f {
        None => Ok(TagScope::All),
        Some(s) => TagScope::parse(s).ok_or_else(|| crate::error::AppError::bad(crate::i18n::t("tags.err_missing"))),
    }
}

/// POST /tags/rename {scope, from, to} — rename a tag in scope
/// (v0.0.51). Undoable since this release: the stash records
/// exactly which nodes carried the old tag, so Undo renames
/// back on those nodes only (a merge keeps the target tag on
/// nodes that already had it). History describes the rename
/// from the data diff (describe.rs tag pass).
pub async fn tags_rename(
    State(st): State<AppState>,
    v: Viewer,
    axum::Json(f): axum::Json<TagRenameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    let scope = form_scope(&f.scope)?;
    if !scope_allowed(&v, &scope) {
        return Err(crate::error::AppError::forbidden());
    }
    let from = tag_key(&f.from);
    let to = f.to.trim().trim_start_matches('#').to_string();
    if from.is_empty() || to.is_empty() || to.contains(char::is_whitespace) {
        return Err(crate::error::AppError::bad(crate::i18n::t("buttonboard.err_new_tag_word")));
    }
    if from == tag_key(&to) {
        return Err(crate::error::AppError::bad(crate::i18n::t("tags.err_same")));
    }
    let user = v.name().map(str::to_string);
    let data = st.data.get();
    if !scope_exists(&data, &scope, user.as_deref()) {
        return Err(crate::error::AppError::not_found(crate::i18n::t("tags.err_missing")));
    }
    let nodes = collect_scope_tag_nodes(&data, &scope, user.as_deref(), &from);
    let list_had_from = data.tags.iter().any(|t| tag_key(t) == from);
    let list_had_to = data.tags.iter().any(|t| tag_key(t) == tag_key(&to));
    if nodes.is_empty() && !(scope.is_site() && list_had_from) {
        return Err(crate::error::AppError::bad(crate::i18n::t("tags.err_missing")));
    }
    let count = nodes.len();
    let undo_label = crate::i18n::tf("tags.undo_rename", &[("from", &from), ("to", &to)]);
    let token = crate::trash::stash(
        &st,
        "tag-renamed",
        &undo_label,
        json!({
            "scope": scope.as_str(),
            "from": from,
            "to": to,
            "nodes": nodes,
            "list_had_from": list_had_from,
            "list_had_to": list_had_to,
            "user": user,
        }),
        json!({}),
    )?;
    st.data.update(|data| {
        rewrite_tag_scoped(data, &scope, user.as_deref(), &from, Some(&to));
        Ok(())
    })?;
    Ok(axum::Json(json!({ "ok": true, "count": count, "undo_token": token, "undo_label": undo_label, "undo_action": "edit" })))
}

/// POST /buttonboard/tags/rename — the original route, kept
/// for compatibility; it is the all-trees rename now.
pub async fn buttonboard_tag_rename(
    st: State<AppState>,
    v: Viewer,
    f: axum::Json<TagRenameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    tags_rename(st, v, f).await
}

/// POST /tags/delete {scope, tag} — remove a tag in scope
/// (v0.0.51). The stash is the tag plus the (location,
/// node-id) list it was removed from; Undo re-adds it to
/// exactly those nodes.
pub async fn tags_delete(
    State(st): State<AppState>,
    v: Viewer,
    axum::Json(f): axum::Json<TagNameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    let scope = form_scope(&f.scope)?;
    if !scope_allowed(&v, &scope) {
        return Err(crate::error::AppError::forbidden());
    }
    let key = tag_key(&f.tag);
    if key.is_empty() {
        return Err(crate::error::AppError::bad(crate::i18n::t("buttonboard.err_which_tag")));
    }
    let user = v.name().map(str::to_string);
    let data = st.data.get();
    if !scope_exists(&data, &scope, user.as_deref()) {
        return Err(crate::error::AppError::not_found(crate::i18n::t("tags.err_missing")));
    }
    let nodes = collect_scope_tag_nodes(&data, &scope, user.as_deref(), &key);
    let list_had = data.tags.iter().any(|t| tag_key(t) == key);
    if nodes.is_empty() && !(scope.is_site() && list_had) {
        return Err(crate::error::AppError::bad(crate::i18n::t("tags.err_missing")));
    }
    let count = nodes.len();
    let undo_label = crate::i18n::tf("tags.undo_delete", &[("tag", &key)]);
    let token = crate::trash::stash(
        &st,
        "tag-deleted",
        &undo_label,
        json!({
            "scope": scope.as_str(),
            "tag": key,
            "nodes": nodes,
            "list_had": list_had,
            "user": user,
        }),
        json!({}),
    )?;
    st.data.update(|data| {
        rewrite_tag_scoped(data, &scope, user.as_deref(), &key, None);
        Ok(())
    })?;
    Ok(axum::Json(json!({ "ok": true, "count": count, "undo_token": token, "undo_label": undo_label, "undo_action": "delete" })))
}

/// POST /buttonboard/tags/delete — the original route (all
/// trees), kept for compatibility.
pub async fn buttonboard_tag_delete(
    st: State<AppState>,
    v: Viewer,
    f: axum::Json<TagNameForm>,
) -> Result<axum::Json<Value>, crate::error::AppError> {
    tags_delete(st, v, f).await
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

/// v0.0.51 (item 5): undo a scoped tag rename — rename back
/// on exactly the nodes the stash recorded (nodes that already
/// carried the target tag before a merge keep it), and put
/// the site tag list back the way it was for these two tags.
pub(crate) fn restore_tag_rename(st: &AppState, payload: &Value) -> anyhow::Result<()> {
    let scope = payload.get("scope").and_then(Value::as_str).and_then(TagScope::parse).unwrap_or(TagScope::All);
    let from = payload.get("from").and_then(Value::as_str).unwrap_or("").to_string();
    let to = payload.get("to").and_then(Value::as_str).unwrap_or("").to_string();
    let user = payload.get("user").and_then(Value::as_str).map(str::to_string);
    let ids: HashSet<String> = payload
        .get("nodes")
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(|n| n.get("id")?.as_str().map(str::to_string)).collect())
        .unwrap_or_default();
    let list_had_from = payload.get("list_had_from").and_then(Value::as_bool).unwrap_or(false);
    let list_had_to = payload.get("list_had_to").and_then(Value::as_bool).unwrap_or(false);
    let to_key = tag_key(&to);
    st.data.update(|data| {
        each_scope_node_mut(data, &scope, user.as_deref(), &mut |_loc, n| {
            if ids.contains(&n.id) {
                for t in n.tags.iter_mut() {
                    if tag_key(t) == to_key {
                        *t = from.clone();
                    }
                }
                let mut seen = HashSet::new();
                n.tags.retain(|t| seen.insert(tag_key(t)));
            }
        });
        if scope.is_site() {
            if list_had_from && !data.tags.iter().any(|t| tag_key(t) == from) {
                data.tags.push(format!("#{from}"));
            }
            if !list_had_to && !site_tag_in_use(data, &to_key) {
                data.tags.retain(|t| tag_key(t) != to_key);
            }
        }
        Ok(())
    })?;
    Ok(())
}

/// v0.0.51 (item 5): undo a scoped tag delete — re-add the
/// tag to exactly the recorded nodes, and to the site list
/// when it was there before.
pub(crate) fn restore_tag_delete(st: &AppState, payload: &Value) -> anyhow::Result<()> {
    let scope = payload.get("scope").and_then(Value::as_str).and_then(TagScope::parse).unwrap_or(TagScope::All);
    let tag = payload.get("tag").and_then(Value::as_str).unwrap_or("").to_string();
    let user = payload.get("user").and_then(Value::as_str).map(str::to_string);
    let ids: HashSet<String> = payload
        .get("nodes")
        .and_then(Value::as_array)
        .map(|a| a.iter().filter_map(|n| n.get("id")?.as_str().map(str::to_string)).collect())
        .unwrap_or_default();
    let list_had = payload.get("list_had").and_then(Value::as_bool).unwrap_or(false);
    st.data.update(|data| {
        each_scope_node_mut(data, &scope, user.as_deref(), &mut |_loc, n| {
            if ids.contains(&n.id) && !n.tags.iter().any(|t| tag_key(t) == tag) {
                n.tags.push(tag.clone());
            }
        });
        if scope.is_site() && list_had && !data.tags.iter().any(|t| tag_key(t) == tag) {
            data.tags.push(format!("#{tag}"));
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
            crate::i18n::t("buttonboard.err_tag_word"),
        ));
    }
    // v0.0.40: undoable — the token rides in the JSON (the Tag
    // Editor's inline script shows it via Ad4Undo, like tag
    // delete). Only stash when the tag is actually new.
    let stored = format!("#{name}");
    let is_new = !st.data.get().tags.iter().any(|t| tag_key(t) == tag_key(&name));
    let token = if is_new {
        Some(crate::trash::stash(
            &st,
            "buttonboard-tag-added",
            &stored,
            json!({ "tag": stored }),
            json!({}),
        )?)
    } else {
        None
    };
    st.data.update(|data| {
        if !data.tags.iter().any(|t| tag_key(t) == tag_key(&name)) {
            data.tags.push(format!("#{name}"));
        }
        Ok(())
    })?;
    Ok(axum::Json(json!({ "ok": true, "undo_token": token, "undo_label": stored, "undo_action": "add" })))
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
    // v0.0.40: undoable — stash the whole previous site config
    // (kind "site-config", shared with the Manage site save).
    let prev = st.site.get().as_ref().clone();
    let token = crate::trash::stash(
        &st,
        "site-config",
        &crate::i18n::t("buttonboard.autosort_label"),
        serde_json::to_value(&prev)?,
        json!({}),
    )?;
    st.site.update(|s| {
        s.autosort = f.on;
        Ok(())
    })?;
    Ok(axum::Json(json!({ "ok": true, "autosort": f.on, "undo_token": token, "undo_label": crate::i18n::t("buttonboard.autosort_label"), "undo_action": "edit" })))
}


/// GET /buttonboard — v0.0.21 Button Board: equal-size grid of the
/// Bookmarks tree (and Administrative when logged in). Folder nodes
/// open a nested modal with a Back path; Link / Widget / JS nodes
/// use the same `data-widget-id` / `data-navjs-id` hooks as the
/// navbar so behaviour matches the tree flyouts. v0.0.45: the data
/// prep, the per-tree sections and the folder-modal machinery are
/// shared with the home-page panel (prepare_bb / bb_sections /
/// bb_folder_assets above) — one renderer, two surfaces.
pub async fn buttonboard_page(State(st): State<AppState>, v: Viewer) -> Markup {
    let prep = prepare_bb(&st, &v, false);
    let can_edit = prep.can_edit;
    let autosort = prep.autosort;
    let drag = prep.drag;
    // v0.0.27 §9: search on the ButtonBoard page, LOGGED IN ONLY.
    // The same index home() builds (same scope, same secret rule —
    // `v.can_edit()`), so the box searches exactly what the viewer
    // may see. Anonymous visitors get no search box here at all
    // (search_index: None below), exactly as on every other
    // non-home page — and the "no search on Manage" rule (v0.0.7)
    // is untouched: Manage still passes None.
    let site = st.site.get();
    let nav_top = site.navbar_top(v.logged_in());
    // v0.0.39: the shared builder (pages::build_search_index) —
    // the same visibility rule as home and /api/search-index.
    let search_index = if v.logged_in() {
        Some(crate::pages::build_search_index(&st, &v, None))
    } else {
        None
    };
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
                        (layout::search_wrap(&site, false, crate::pages::display_search_scope(v.logged_in()), can_edit, v.logged_in(), &layout::search_default_tree_key(&st)))
                    }
                }
            }
        }
        div.bb-page {
            div.bb-head {
                h1 { (crate::i18n::t("buttonboard.title")) }
                span.actions {
                    // v0.0.23: admindash3's autosort switch. ON =
                    // display sorted by title, drag disabled;
                    // OFF = stored order + drag-and-drop.
                    label.bb-autosort title=(crate::i18n::t("buttonboard.autosort_title")) {
                        input type="checkbox" id="bb-autosort" checked[autosort] disabled[!can_edit];
                        (crate::i18n::t("buttonboard.autosort")) @if autosort { (crate::i18n::t("buttonboard.on")) } @else { (crate::i18n::t("buttonboard.off")) }
                    }
                    @if v.is_admin() {
                        // v0.0.59 (item 4): + New Tree, right after
                        // Autosort ON. The SAME modal Manage uses
                        // (GET /admin/trees/new) — icon required,
                        // live dup-name check, discard warning on
                        // outside-click — not a new flow. Admin-only
                        // (need_admin guards the GET and the POST);
                        // ?from=nav makes the create return here
                        // with the Undo toast.
                        button.btn.small.bb-new-tree type="button" hx-get="/admin/trees/new?from=nav" hx-target="#modal-body" { (crate::i18n::t("admin.new_tree_button")) }
                    }
                    @if can_edit {
                        // v0.0.51 (item 5): the shared scoped Tag
                        // Editor (app.ts) — this head button is
                        // explicitly the ALL-TREES scope; each
                        // section below carries its own per-tree
                        // editor.
                        button.btn.small type="button" data-tag-editor data-tag-scope="all" { (crate::layout::icon("tag")) (crate::i18n::t("tags.title_all")) }
                    }
                }
            }
            p.muted { (crate::i18n::t("buttonboard.intro")) @if drag { (crate::i18n::t("buttonboard.intro_drag")) } }
            (bb_sections(&prep, v.logged_in(), &crate::i18n::t("buttonboard.bookmarks"), &crate::i18n::t("buttonboard.administrative"), can_edit, drag, v.is_admin(), true))
            (bb_folder_assets(&prep, v.logged_in(), drag))
        }
        }
    };
    let page_title = crate::i18n::t("buttonboard.title");
    crate::layout::shell(
        &st,
        &v,
        crate::layout::Shell {
            title: &page_title,
            current: "/buttonboard",
            // v0.0.27 §9: Some (logged in) puts the search box on
            // this page — top-bar slot in top mode, hero in left
            // mode (rendered in the body above); None (logged out)
            // keeps the page search-free. layout.rs needs no change:
            // the shell already keys the slot off search_index.
            search_index,
            async_css: true,
            frame_page: false,
        },
        body,
    )
}




