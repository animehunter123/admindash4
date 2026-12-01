//! The HTML shell: <head>, the navigation + top bar, and the dialogs.
//!
//! First-paint budget: the core CSS and the search JS are INLINED into the HTML so the
//! page is usable after a single round trip even on a throttled connection. Everything
//! else (htmx, panel CSS, panels themselves, the editor) loads afterwards.
//!
//! Shell layout (v0.0.4): TWO variants from one code path, chosen
//! by `SiteConfig.navbar_position` (body class `nav-top` /
//! `nav-left`) — and in LEFT mode there is NO top bar at all.
//!   * TOP (default): the navigation lives in the top navbar — the
//!     brand, a "System" dropdown (full name "System Bookmarks" in
//!     its tooltip), an "Admin" dropdown (logged in only, full name
//!     "Admin Bookmarks"), every nav-visible app in registry order
//!     (except ButtonBoard: the brand already goes home — see
//!     `nav_apps`, which reads `apps[].visibility`), each with
//!     a Lucide icon from `app_icon` below, the expandable search
//!     (a magnifier button that grows into the input), Manage
//!     (editors), login / user chip. No clock, no theme picker, no
//!     `?` button in the bar: the theme picker lives on Manage now,
//!     and `?` opens the shortcuts help (Manage section for
//!     editors, the public /help page for everyone else). The
//!     sidebar is in the DOM but hidden.
//!   * LEFT: the sidebar is the ONLY navigation, in this order:
//!     brand row ("admindash4" home link + the #nav-toggle button
//!     + the collapse button), the "System" dropdown, the "Admin"
//!     dropdown (logged in only), every nav-visible app in registry
//!     order with icons, flexible space, a "Search" BUTTON (home
//!     only, v0.0.8 — it focuses the hero search in <main>; there
//!     is NO search input in the sidebar any more), and the Login
//!     link / user chip at the bottom, then the version footer.
//!     There is NO `header.topbar` in the served HTML —
//!     the top bar's markup instead rides inside an inert
//!     `<template id="topbar-template">`, so it takes no space, is
//!     invisible, and `querySelector("header.topbar")` finds
//!     nothing; app.ts moves the live bar back out of the template
//!     when the toggle (or a stored `ad4_nav_position`) asks for
//!     top mode, and stashes it back when leaving top mode — so the
//!     switch still needs NO reload and NO extra request. (The
//!     honest trade-off, written down because the v0.0.3 design
//!     rendered both navs live: a template is the only way to have
//!     both "no top bar in left mode" and "toggle without reload";
//!     rendering the bar live-but-hidden would defeat the move,
//!     and a reload would loop — the server default would re-render
//!     left mode on every load while localStorage still said top.
//!     A raw-text grep for `<header` WILL still see the template's
//!     text; the check that matters is the live DOM.)
//!     The dropdowns reuse the sidebar's flyout markup + app.ts
//!     behaviour, except their ROOT menu drops DOWNWARD when the
//!     row is inside `nav.topnav` (see `positionFlyout` in app.ts);
//!     in the sidebar the same dropdowns open RIGHTWARD, like every
//!     other sidebar flyout (v0.0.3 §2).
//! There is NO Active Directory link in either navigation any more
//! (v0.0.3 §9): AD lives only in Manage (/admin/ad, linked from the
//! Users section) — the nav never mentioned it usefully.
//! The search box (v0.0.4, hero home v0.0.8) has ONE home per
//! mode, and app.ts MOVES the single #search-wrap between them
//! (see `placeSearchWrap`): in TOP mode it lives in the top-bar
//! slot (expandable, collapsed to a magnifier by default); in LEFT
//! mode it lives in the HERO at the top of <main> on the home page
//! (pages.rs renders `section.hero > #hero-search-home`), at ANY
//! width — the v0.0.4–v0.0.7 sidebar slot is gone: at ~220px the
//! results were squeezed, cut off and horizontally scrollable, so
//! the search moved out of the sidebar entirely and into <main>,
//! where the in-flow results push the sections below down instead
//! of covering them. The sidebar keeps only a "Search" button
//! (home only) that scrolls to + focuses the hero input — never a
//! second input, so there is still exactly one #search-wrap / #q.
//! Other pages have no search box at all. search.ts binds to the
//! input / #results / document, so it works identically in either
//! home. F5 persistence is search.ts's `eu_last_query` restore:
//! the query comes back into the input and `run()` re-renders the
//! results — the hero is inherently open (a full-width input, not
//! a collapsible pill), so there is no separate open-state flag
//! to persist; "open after F5" means query + results restored.
//! The page title is NOT in the top bar any more: every app page has
//! its own <h1> in <main> (the home page's heading is the brand +
//! panels). The footer (version · build date · git rev) sits at the
//! bottom of <main>'s column on every page.
//!
//! Five dialogs live in this shell on every page:
//!   * `#login-modal`   — the login form (opened by the Login button or by `\`);
//!                         `/login` is still a full page for no-JS / direct links.
//!   * `#widget-modal`  — a sandboxed widget launched from a navbar item.
//!   * `#navjs-modal`   — a navitemjs (unsandboxed JS item) launched from the tree.
//!   * `#modal`         — the admin tree editor's modal (target of the ✎ pencils).
//!   * `#confirm-modal` — the promise-based confirm dialog (app.ts
//!                         `EUConfirm(title, message): Promise<boolean>`);
//!                         every destructive action in the app routes
//!                         through it (board / kanban / bookmark /
//!                         widget deletes, tree-item delete, history
//!                         restore) — see app.ts → confirmDialog.
//! The old `#shortcuts-modal` is gone in v0.0.2: `?` navigates to
//! help now (see app.ts), and the table lives in `shortcuts_table`
//! below, shared by the Manage help section and the /help page.
use maud::{DOCTYPE, Markup, PreEscaped, html};
use std::{
    fs,
    path::PathBuf,
    sync::{Arc, RwLock},
};

use crate::{
    AppState,
    auth::Viewer,
    model::{Node, NodeKind},
    prefs::THEMES,
};

pub struct Bundle {
    pub css: String,
    pub search_js: String,
}

/// Loads `app.css` and `search.js` from the frontend build output.
pub struct Assets {
    dir: PathBuf,
    dev: bool,
    cache: RwLock<Option<Arc<Bundle>>>,
}

impl Assets {
    pub fn new(dir: PathBuf, dev: bool) -> Self {
        let a = Assets {
            dir,
            dev,
            cache: RwLock::new(None),
        };
        let b = a.get();
        if b.css.is_empty() || b.search_js.is_empty() {
            eprintln!(
                "WARNING: {}/app.css or search.js missing - did you run `npm run build` in ./frontend ?",
                a.dir.display()
            );
        }
        a
    }
    pub fn get(&self) -> Arc<Bundle> {
        if !self.dev {
            if let Some(b) = &*self.cache.read().unwrap() {
                return b.clone();
            }
        }
        let rd = |f: &str| fs::read_to_string(self.dir.join(f)).unwrap_or_default();
        let b = Arc::new(Bundle {
            css: rd("app.css"),
            search_js: rd("search.js"),
        });
        *self.cache.write().unwrap() = Some(b.clone());
        b
    }
}

pub struct Shell<'a> {
    pub title: &'a str,
    /// The request path of the page being rendered ("/", "/board",
    /// "/copypasta", "/admin/tree", …). v0.0.6 §8: the nav highlights
    /// the link for this page — the matching app link (top bar and
    /// sidebar) gets `.active` + `aria-current="page"`, the brand
    /// gets it on "/" (ButtonBoard is home), and the Manage link on
    /// every /admin/* page. Pages with no nav link ("/help",
    /// "/login") pass their own path and simply match nothing.
    pub current: &'a str,
    /// JSON for the search box. Some = this page has the big search box.
    pub search_index: Option<String>,
    /// true: panels.css loads without blocking first paint (home page).
    pub async_css: bool,
}

/// An icon from the vendored Lucide sprite (`frontend/static/icons.svg`,
/// assembled by `scripts/download-assets.sh` — Lucide icons are MIT).
/// The sprite is served as `/static/icons.svg` (copied into `dist/` by
/// `frontend/build.mjs`); the `.ic` sizing rule lives in `app.css`.
/// Another agent (board icons) uses this too — keep the signature.
pub fn icon(name: &str) -> Markup {
    html! {
        svg class="ic" aria-hidden="true" {
            (PreEscaped(format!("<use href=\"/static/icons.svg#{name}\"/>")))
        }
    }
}

/// Display label for a theme name (the picker shows "Dark", not "dark").
/// Shared with admin.rs (the Manage theme picker reuses it).
pub(crate) fn theme_label(t: &str) -> &'static str {
    match t {
        "dark" => "Dark",
        "light" => "Light",
        "ocean" => "Ocean",
        "forest" => "Forest",
        "sunset" => "Sunset",
        "lavender" => "Lavender",
        "solar" => "Solar",
        "mono" => "Mono",
        "glass-dark" => "Glass Dark",
        "glass-light" => "Glass Light",
        _ => "Dark",
    }
}

/// The node's own icon (v3.1 §6), if it has one: a Lucide name rendered
/// from the sprite. Only plain icon names are accepted (lowercase
/// letters, digits, dashes) — the name comes from the tree editor, and
/// it is interpolated into an href, so anything else renders nothing.
fn valid_icon_name(name: &str) -> bool {
    !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// A custom uploaded icon URL is only trusted when it is an image
/// under `/uploads/` (the only place uploads.rs ever writes): no
/// `..`, no absolute/external URL, no query — so a hand-edited
/// tree section cannot turn the sidebar into an arbitrary `<img>`.
fn valid_custom_icon(url: &str) -> bool {
    if !url.starts_with("/uploads/")
        || url.contains("..")
        || url.contains(['?', '#', ' ', '"', '\''])
    {
        return false;
    }
    matches!(
        url.rsplit('.')
            .next()
            .unwrap_or("")
            .to_ascii_lowercase()
            .as_str(),
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "ico"
    )
}

/// The `type` for the `<link rel="icon">` in the shell, derived
/// from the favicon URL's extension — v0.0.34: the default PNG
/// links as `type="image/png"` so the browser never has to guess
/// the format, and a picked SVG / ICO / uploaded image gets its
/// own correct type too. `None` (no `type` attribute) for an
/// extension this does not know, so an odd-but-valid value is
/// left to content sniffing instead of being mislabelled.
fn favicon_link_type(url: &str) -> Option<&'static str> {
    let ext = url
        .rsplit('.')
        .next()
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "png" => Some("image/png"),
        "ico" => Some("image/x-icon"),
        "svg" => Some("image/svg+xml"),
        "jpg" | "jpeg" => Some("image/jpeg"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}

/// The `sizes` for the `<link rel="icon">`: the generated PNG is
/// 48x48 (scripts/make-favicon.py). Anything else gets no `sizes`
/// attribute — the browser picks from the file itself.
fn favicon_link_sizes(url: &str) -> Option<&'static str> {
    if url == "/static/favicon.png" {
        Some("48x48")
    } else {
        None
    }
}

/// A Lucide icon name, or a custom uploaded icon URL — whichever a
/// record carries. The custom image wins; a Lucide name is only
/// rendered when it is a valid icon name (lowercase letters, digits
/// and dashes). Shared by system bookmarks (node_icon) and user
/// bookmarks (v3.9 §3), so both render the same way.
///
/// v3.12 §3: a record with NO icon still gets its 16px slot (an
/// empty span, same size as an icon, `flex: none`). Without it, a
/// plain link row's label starts 16px further left than a row with
/// an icon, and a bookmark list with mixed icons zig-zags — exactly
/// what Lock hit hand-jamming ~100 bookmarks, most without icons.
/// The spacer is invisible (no glyph, no background), it only holds
/// the alignment; see `.nav-icon-spacer` in app.css.
pub fn icon_or_custom(icon_name: Option<&str>, custom_icon: Option<&str>) -> Markup {
    if let Some(url) = custom_icon.filter(|u| valid_custom_icon(u)) {
        return html! { img class="nav-icon-img" src=(url) alt="" aria-hidden="true" {} };
    }
    match icon_name {
        Some(name) if valid_icon_name(name) => icon(name),
        _ => html! { span class="nav-icon-spacer" aria-hidden="true" {} },
    }
}

fn node_icon(n: &Node) -> Markup {
    // v3.4 §1: a custom uploaded icon wins over the Lucide name.
    icon_or_custom(n.icon.as_deref(), n.custom_icon.as_deref())
}

/// The icon picker (v3.4 §1, shared since v3.9 §3): a searchable,
/// grouped grid of the 177 Lucide icons in the sprite
/// (frontend/src/icons.ts), rendered by app.ts `initIconPicker`
/// after the form lands in #modal-body, plus "Upload your own" for
/// a custom image. The chosen Lucide name goes in the hidden `icon`
/// field; a successful upload writes its URL into the hidden
/// `custom_icon` field. Picking one clears the other, so the two
/// can never fight on save; rendering prefers the custom icon.
/// The grid is JS-rendered, so if app.ts is missing the form still
/// saves whatever icon was already set.
pub fn icon_picker(icon: Option<&str>, custom_icon: Option<&str>) -> Markup {
    html! {
        div.icon-picker {
            label { "Icon (optional)"
                span.icon-picker-preview id="icon-preview" {
                    @if let Some(u) = custom_icon {
                        img class="nav-icon-img" src=(u) alt="" {}
                    } @else if let Some(name) = icon {
                        svg class="ic" aria-hidden="true" { (PreEscaped(format!("<use href=\"/static/icons.svg#{name}\"/>"))) }
                    }
                    span id="icon-selected-name" {
                        @if custom_icon.is_some() { "Custom image" }
                        @else if let Some(name) = icon { (name) }
                        @else { "None" }
                    }
                }
            }
            input type="hidden" name="icon" id="icon-field" value=(icon.unwrap_or(""));
            input type="hidden" name="custom_icon" id="custom-icon-field" value=(custom_icon.unwrap_or(""));
            label { "Search icons"
                input id="icon-search" type="search" placeholder="Filter icons… e.g. server" autocomplete="off";
            }
            div.icon-picker-grid id="icon-grid" role="listbox" aria-label="Icon library" {
                button.icon-picker-item type="button" data-icon="" aria-label="No icon" title="None — no icon" { "None" }
            }
            p.muted id="icon-upload-status" {}
            label { "Upload your own icon (PNG or ICO; JPG, GIF and WEBP also work)"
                input id="icon-upload" type="file" accept=".png,.ico,.jpg,.jpeg,.gif,.webp";
            }
            p.muted { "Transparent PNGs look best — the image is shown at 16×16 in the sidebar. A white-background JPG will show its white box; that is expected, not a bug. Icons must be images of 2 MB or less (SVG is refused: it can contain scripts). " button.btn type="button" id="icon-clear-custom" { "Remove custom image" } }
        }
    }
}

/// The node's icon, or `fallback` when it has none — widget / navitemjs
/// items used to always show a zap, and existing trees have no icon
/// field yet, so the zap stays as their default.
fn node_icon_or(n: &Node, fallback: &str) -> Markup {
    // v3.4 §1: custom icon first, then the chosen Lucide icon, then
    // the fallback (zap for widget / navitemjs items).
    if n.custom_icon
        .as_deref()
        .is_some_and(|u| valid_custom_icon(u))
    {
        return node_icon(n);
    }
    match n.icon.as_deref() {
        Some(name) if valid_icon_name(name) => icon(name),
        _ => icon(fallback),
    }
}

/// The little pencil shown next to a menu item.
/// It opens the same edit form the admin tree editor uses
/// (`GET /admin/nodes/{id}/edit` into `#modal-body`), so a navbar item
/// — or a sub-item, at any depth — can be edited in place without
/// leaving the page. Rendered only for editors/admins; CSS shows it
/// on hover/focus of the row (v3.5 §0: Manage mode is gone — no
/// toggle is needed to see the pencils any more).
fn pencil(id: &str, title: &str, tree_q: &str) -> Markup {
    html! {
        button.nav-edit type="button" title=(format!("Edit “{title}” in place"))
            aria-label=(format!("Edit {title}"))
            hx-get=(format!("/admin/nodes/{id}/edit{tree_q}")) hx-target="#modal-body" { (icon("pencil")) }
    }
}

/// One node of a bookmark tree (Bookmarks or Administrative),
/// rendered as a flyout row (v3.3 §1).
///
/// A node with children opens a flyout panel to the RIGHT of the sidebar
/// (click only, toggle-to-stay-open — no hover, no downward expansion).
/// The row itself toggles the flyout for a node with children and no URL;
/// for a node that also has a URL (or launches a widget / navitemjs) the
/// caret button / row padding toggles while the link text / button still
/// navigates / launches. The ✎ pencil stays outside the toggle path:
/// app.ts stops its clicks from toggling the row.
/// The submenu is rendered once, inside a `.tree-flyout` panel that is
/// hidden until app.ts opens it — app.ts moves the open panel to <body>
/// and positions it `fixed` against the clicked row, so the sidebar's
/// overflow / the glass themes' backdrop-filter can never clip it, and
/// so the sidebar width never changes (no reflow). Deeper nesting
/// renders the same way inside the flyout, so a child with children
/// opens its own flyout further right.
/// `tree_q` (v0.0.14) says which tree the row belongs to — ""
/// for the Bookmarks tree (the editor's default) or "?tree=admin"
/// for the Administrative tree — and is baked into the pencil's
/// edit URL so an in-place edit lands in the right tree's editor.
fn menu_item(
    n: &Node,
    v: &Viewer,
    widgets_vis: crate::model::AppVisibility,
    tree_q: &str,
    hidden_widgets: &std::collections::HashSet<String>,
) -> Markup {
    let has_sub = !n.children.is_empty();
    let can_edit = v.can_edit();
    // Widget-launching items (v3.2 §3, v0.0.5): shown only when the
    // Widgets app is nav-visible to THIS viewer — anonymous visitors
    // get its `navbar_anon` flag, logged-in users its
    // `navbar_logged_in` flag (see `AppVisibility::navbar_visible`).
    // Editors still see a hidden one, muted (v0.0.8 §3 — no badge).
    // (Plain navitemjs items are not widgets and are unaffected.)
    let widgets_nav_visible = widgets_vis.navbar_visible(v.logged_in());
    // v0.0.8 §3 — a widget item whose app is hidden from anonymous
    // visitors renders muted (`.nav-hidden`, no badge, no extra
    // width) for editors, with "Hidden from visitors" in its title.
    let widget_hidden = n.widget_id.is_some() && !widgets_vis.navbar_anon && can_edit;
    if n.widget_id.is_some() && !widgets_nav_visible {
        return html! {};
    }
    // v0.0.16: a login-only widget's nav item is not rendered for
    // anonymous visitors at all (hidden_ids is empty when logged
    // in, so logged-in rendering is untouched).
    if let Some(wid) = &n.widget_id {
        if hidden_widgets.contains(wid) {
            return html! {};
        }
    }
    html! {
        @if n.kind == NodeKind::Divider {
            li.sep role="separator" {}
        } @else {
            li.tree-node.has-sub[has_sub] data-id=(n.id) {
                div.tree-row {
                    @if n.kind == NodeKind::Js {
                        // navitemjs: the node's own HTML/CSS/JS, opened in
                        // its own (unsandboxed) modal. `data-navjs-id` is
                        // what app.ts listens for.
                        button.menu-btn.widget-btn type="button" data-navjs-id=(n.id)
                            title=(format!("Open JavaScript item: {}", n.title)) {
                            (node_icon_or(n, "zap")) span.tree-label { (n.title) }
                        }
                    } @else if let Some(wid) = &n.widget_id {
                        // JavaScript capability: clicking launches the widget
                        // (sandboxed iframe in #widget-modal) instead of
                        // navigating. `data-widget-id` is what app.ts listens for.
                        button.menu-btn.widget-btn.nav-hidden[widget_hidden] type="button" data-widget-id=(wid)
                            title=(if widget_hidden { format!("Open widget: {} — Hidden from visitors", n.title) } else { format!("Open widget: {}", n.title) }) {
                            (node_icon_or(n, "zap")) span.tree-label { (n.title) }
                        }
                    } @else if let Some(u) = n.href() {
                        a href=(u) target=[n.new_window.then_some("_blank")] rel=[n.new_window.then_some("noopener")] title=(n.title) {
                            (node_icon(n)) span.tree-label { (n.title) }
                        }
                    } @else {
                        button.menu-btn type="button" title=(n.title) { (node_icon(n)) span.tree-label { (n.title) } }
                    }
                    // v0.0.27 §10 — the "New!" badge: a tiny "new"
                    // next to the label, for EVERY kind of row
                    // (link, folder, widget, navitemjs) whose flag
                    // is live. `is_new_active` is the expiry check,
                    // so an expired flag never renders here.
                    @if n.is_new_active() { span.new-badge title=(n.new_until_label().map(|u| format!("New until {u}")).unwrap_or_default()) { "new" } }
                    @if can_edit { (pencil(&n.id, &n.title, tree_q)) }
                    @if has_sub {
                        button.tree-toggle type="button" aria-expanded="false"
                            aria-label=(format!("Open submenu: {}", n.title)) title=(format!("Open submenu: {}", n.title)) {
                            (icon("chevron-right"))
                        }
                    }
                }
                @if has_sub {
                    div.tree-flyout hidden role="menu" aria-label=(format!("{} submenu", n.title)) {
                        ul.tree-flyout-list { @for c in &n.children { (menu_item(c, v, widgets_vis, tree_q, hidden_widgets)) } }
                    }
                }
            }
        }
    }
}

/// The 40px user chip (top bar, logged in only): a coloured circle with
/// the user's first letter — NOT a photo. (The xdcode2 dashboard this
/// shell's layout borrows from uses a real photo avatar; we use the
/// letter instead — there is no photo upload.) The hue is derived from
/// the username so each user keeps the same colour. Clicking the chip
/// opens a small menu (role + logout). `.who` is kept: app.ts uses it
/// to tell logged-in from anonymous (panel drag, board prefs, ...).
fn user_chip(u: &crate::auth::User, v: &Viewer) -> Markup {
    let first = u
        .name
        .chars()
        .next()
        .unwrap_or('?')
        .to_uppercase()
        .next()
        .unwrap_or('?');
    let hue: u32 = u.name.bytes().map(u32::from).sum::<u32>() % 360;
    html! {
        details.user-menu {
            summary.user-chip title=(format!("{} ({})", u.name, u.role.label())) {
                span.avatar style=(format!("background: hsl({hue} 55% 42%)")) aria-hidden="true" { (first) }
                span.who { (u.name) @if v.domain { " (Windows)" } }
                (icon("chevron-down"))
            }
            div.user-menu-body {
                // v0.0.16: an ✕ like every dialog's, top right —
                // closes the account panel (it is a <details>, not
                // a <dialog>, so it gets its own data-action).
                button.modal-x type="button" data-action="close-user-menu" aria-label="Close account menu" { "✕" }
                p { "Logged in as " strong { (u.name) } " (" (u.role.label()) ")." }
                @if v.domain {
                    p.muted { "Windows auto-login (domain user)." }
                }
                @if !v.sso {
                    form method="post" action="/logout" {
                        button.btn.small type="submit" { (icon("log-out")) " Log out" }
                    }
                } @else {
                    p.muted { "SSO logins are ended by logging out of Windows / closing the browser." }
                }
            }
        }
    }
}

/// The keyboard-shortcut table (v0.0.2): the content of the old
/// `#shortcuts-modal` dialog, now a plain table shared by the Manage
/// help section (admin.rs `#manage-help`) and the public /help page
/// (pages.rs). One source, so the two can never drift apart; `?`
/// navigates to one of them (app.ts), it no longer opens a dialog.
///
/// v0.0.4: the table renders from the stored registry (the caller
/// passes `model::effective_shortcuts(&site.shortcuts)` — the
/// sanitised list, never the raw stored one), and it inlines that
/// same registry as `#shortcuts-registry` JSON, so app.ts on this
/// page dispatches exactly the keys this table shows. On pages
/// without the table, app.ts fetches GET /api/shortcuts instead
/// (same sanitised list), falling back to the built-in defaults.
/// The rows below the registry are the keys no admin can rebind:
/// Esc, the search-result arrows and modal drag — they are
/// behaviour, not shortcuts, so they are not in the registry.
pub fn shortcuts_table(shortcuts: &[crate::model::Shortcut]) -> Markup {
    let effective = crate::model::effective_shortcuts(shortcuts);
    let json = serde_json::to_string(&effective).unwrap_or_else(|_| "[]".into());
    html! {
        script id="shortcuts-registry" type="application/json" { (PreEscaped(json.replace("</", "<\\/"))) }
        table.history {
            @for s in &effective {
                tr {
                    // v0.0.29: the stored login key stays "\" — but the table
                    // shows BOTH keys for that row (`\ / ¥`), so a JP user
                    // whose keyboard prints ¥ on the backslash key can
                    // find it. Display only; the registry JSON is untouched.
                    td { code { (s.key) } @if s.key == "\\" { " / " code { "¥" } } @if !s.enabled { " (disabled)" } }
                    td { (s.label) }
                }
            }
            tr { td { code { "Esc" } } td { "Close dialog / close the search results (the text stays — clearing is the ✕ button's job)" } }
            tr { td { code { "n" } } td { "New post on the Message Board (opens the composer and focuses the Author field)" } }
            tr { td { code { "Ctrl+Enter" } } td { "Save the post from inside the composer — Author, Title or the message field" } }
            tr { td { code { "Alt+T" } } td { "Enter the editor toolbar (its buttons are not in the Tab order — Tab goes Author → Title → message → Save); ←/→ move between the toolbar buttons" } }
            tr { td { code { "↑ / ↓" } " + " code { "Enter" } } td { "Move in search results / open result" } }
            tr { td { code { "drag title" } } td { "Drag any modal by its title; double-click the title to maximize; resize from the bottom-right corner; click the backdrop to close (if you have typed anything, it asks first so nothing is lost); Esc closes the topmost modal" } }
        }
        p.muted { "Shortcuts never fire while you are typing in a field, while a dialog is open (except Esc / \\ — or ¥ on a Japanese Mac keyboard — to close it), or while the editor is focused. Typing any other key no longer hijacks the search box — that was the bug that swallowed \\ before." }
    }
}

/// One top-navbar dropdown (v0.0.2): a `.tree-node` whose row is the
/// trigger button and whose `.tree-flyout` is the menu. It deliberately
/// reuses the sidebar's flyout machinery — the same delegated
/// hover (150 ms) / click-pin / configurable close-delay handlers in app.ts
/// drive it, and the same `menu_item` rows live inside it, so icons,
/// custom icons, the 16px spacer, widget launch, navitemjs, dividers,
/// new-window, the `in_navbar` filter, the hidden-from-visitors
/// muted treatment and pencils all work exactly as in the sidebar.
/// app.ts positions a flyout whose home row is in the top navbar
/// DOWNWARD (below the row), not rightward — see `positionFlyout`,
/// which marks such panels `data-downward`.
/// v0.0.27 §11 — the pencil that renames a whole TREE (not an
/// item): an admin-only `.nav-edit` button that opens the tree
/// rename modal (`GET /admin/trees/{id}/rename`). Rendered next
/// to the tree's name in the nav (topnav trigger row and sidebar
/// summary) and in Manage. app.ts's `guardNavEditButtons` stops
/// its clicks from toggling the row / `<details>` it sits in, and
/// the flyout click handler ignores `.nav-edit` clicks, so the
/// pencil never pins or opens the menu it sits on. Empty markup
/// for anyone who is not an admin (rename is admin-only).
fn tree_pencil(v: &Viewer, reg_id: &str, name: &str) -> Markup {
    if !v.is_admin() {
        return html! {};
    }
    html! {
        button.nav-edit.tree-name-edit type="button" title=(format!("Rename the “{name}” tree"))
            aria-label=(format!("Rename the {name} tree"))
            hx-get=(format!("/admin/trees/{reg_id}/rename")) hx-target="#modal-body" { (icon("pencil")) }
    }
}

fn topnav_dropdown(
    trigger: &str,
    label: &str,
    icon_name: &str,
    class: &str,
    panel: Markup,
    pencil: Markup,
) -> Markup {
    html! {
        div class=(format!("tree-node topnav-root has-sub {class}")) {
            div.tree-row {
                button.menu-btn.topnav-trigger type="button" aria-haspopup="true"
                    title=(format!("Open the {label} menu")) {
                    (icon(icon_name)) span.tree-label { (trigger) }
                }
                (pencil)
                button.tree-toggle type="button" aria-expanded="false"
                    aria-label=(format!("Open the {label} menu")) title=(format!("Open the {label} menu")) {
                    (icon("chevron-down"))
                }
            }
            div.tree-flyout hidden role="menu" aria-label=(format!("{label} menu")) {
                (panel)
            }
        }
    }
}

/// The search box itself (v0.0.3 §5, v0.0.4 §5, hero home v0.0.8):
/// ONE element, rendered by the server in exactly one home — the
/// top-bar slot in TOP mode (`in_topbar`, compact pill) or the hero
/// in LEFT mode (pages.rs). app.ts then MOVES that one element to
/// its live home (`placeSearchWrap`): the top-bar slot in TOP mode,
/// the hero in LEFT mode at ANY width. The sidebar search slot is
/// gone (v0.0.8): the ~220px sidebar squeezed the results, so the
/// search lives in <main> now and the sidebar keeps only a button
/// that focuses it. search.ts binds to the input / #results /
/// document, so it works identically in either home. `site`
/// supplies the placeholder, the history limit and the three "what
/// the search matches" toggles (v3.16 §3).
/// v0.0.4 §5: the top-bar copy has NO `autofocus` — the expandable
/// search starts collapsed (a magnifier icon), and autofocus would
/// focus the hidden input on load and force it open, defeating the
/// collapse. The hero/sidebar copy keeps autofocus (it is a normal
/// full input there). `/` / Ctrl+K still focus it — app.ts expands
/// the pill first (capture-phase, before search.ts focuses it).
/// `scope` (v0.0.14): the viewer's effective search scope. When
/// it is Administrative-only the wrap carries `.search-scope-admin`
/// (the red search — app.css) and a scope label names the list
/// being searched; Both gets the label without the red; the plain
/// Bookmarks scope renders exactly as before.

/// v0.0.20: compact theme control for both top and left nav.
/// Click opens the list; mousewheel over the control cycles themes.
/// app.ts binds the behaviour and writes localStorage / POST /prefs/theme.
pub fn nav_theme_control() -> Markup {
    html! {
        details.nav-theme title="Theme — click for list, scroll wheel to cycle" {
            summary {
                (icon("paintbrush"))
                span.nav-theme-label { "Theme" }
            }
            div.nav-theme-menu role="menu" {
                // v0.0.24: no "System" entry — it just duplicates
                // whatever the OS already resolves to (Lock). The
                // stored value can still BE system (the site
                // default); it simply is not offered here.
                @for id in crate::prefs::THEMES {
                    button.nav-theme-option type="button" role="menuitem" data-theme-id=(id) { (id) }
                }
            }
        }
    }
}

pub fn search_wrap(
    site: &crate::model::SiteConfig,
    in_topbar: bool,
    scope: crate::model::SearchScope,
    can_edit: bool,
    logged_in: bool,
) -> Markup {
    let scope_class = match scope {
        crate::model::SearchScope::Administrative => " search-scope-admin",
        crate::model::SearchScope::Both => " search-scope-both",
        crate::model::SearchScope::Bookmarks => "",
    };
    html! {
        @if in_topbar {
            div #search-wrap class=(format!("in-topbar{scope_class}")) {
                (search_wrap_inner(site, in_topbar, scope, can_edit, logged_in))
            }
        } @else {
            div #search-wrap class=(scope_class.trim()) {
                (search_wrap_inner(site, in_topbar, scope, can_edit, logged_in))
            }
        }
    }
}

fn search_wrap_inner(
    site: &crate::model::SiteConfig,
    in_topbar: bool,
    scope: crate::model::SearchScope,
    can_edit: bool,
    logged_in: bool,
) -> Markup {
    html! {
        // autocomplete="off" on BOTH the form and the input (v3.6):
        // the input alone already had it, but Chrome still shows
        // its own previous-search popup for a <input type="search">
        // inside a form that does not also say off.
        // autocapitalize/autocorrect off keep mobile keyboards
        // from "helping" with a search query. Our own results list
        // (#results, search.ts) is unaffected.
        form role="search" onsubmit="return false" autocomplete="off" {
            // data-history-limit (v3.7): how many previous searches
            // the empty box shows (site.search_history_limit,
            // Manage page, Site settings; 0
            // hides them). search.ts reads it, default 10.
            // data-search-label/url/tags (v3.16 §3): which fields
            // the search matches (site.search_match_*,
            // Manage page, Site settings; all default on).
            // search.ts reads them, default on.
            // v0.0.4 §5: `autofocus` only when NOT in the top bar.
            // The top-bar copy has NO `autofocus` even though the
            // search now starts OPEN on home (v0.0.7 §2): focusing
            // the input on every home load would swallow the global
            // shortcuts (`\` login, `?` help, `T` theme — they never
            // fire while typing in a field). `/` / Ctrl+K still
            // focus it — app.ts expands the pill first
            // (capture-phase, before search.ts focuses it).
            // (Maud has no conditional bare attribute, so the input
            // is written twice — the two copies differ only in
            // `autofocus`.)
            @if in_topbar {
                input #q type="search" autocomplete="off" spellcheck="false" autocapitalize="off" autocorrect="off"
                    placeholder=(site.search_placeholder) aria-label="Search" data-history-limit=(site.search_history_limit)
                    data-search-label=(if site.search_match_label { "1" } else { "0" })
                    data-search-url=(if site.search_match_url { "1" } else { "0" })
                    data-search-tags=(if site.search_match_tags { "1" } else { "0" })
                    data-search-scope=(scope.as_str())
                    data-can-edit=(if can_edit { "1" } else { "0" });
            } @else {
                input #q type="search" autofocus autocomplete="off" spellcheck="false" autocapitalize="off" autocorrect="off"
                    placeholder=(site.search_placeholder) aria-label="Search" data-history-limit=(site.search_history_limit)
                    data-search-label=(if site.search_match_label { "1" } else { "0" })
                    data-search-url=(if site.search_match_url { "1" } else { "0" })
                    data-search-tags=(if site.search_match_tags { "1" } else { "0" })
                    data-search-scope=(scope.as_str())
                    data-can-edit=(if can_edit { "1" } else { "0" });
            }
        }
        // v0.0.20: logged-in users get a compact scope toggle
        // (Bookmarks / Administrative / Both). Visitors keep the
        // static label when the site scope is not Bookmarks-only.
        @if logged_in && site.search_scope_toggle {
            details.search-scope-toggle {
                summary.search-scope-label title="Which list(s) search looks in — click to change" {
                    (icon("filter"))
                    span.search-scope-text { (match scope {
                        crate::model::SearchScope::Bookmarks => "Bookmarks",
                        crate::model::SearchScope::Administrative => "Admin",
                        crate::model::SearchScope::Both => "Both",
                    }) }
                }
                div.search-scope-menu role="menu" {
                    button type="button" role="menuitem" class="search-scope-option" data-scope="bookmarks"
                        aria-current=[if scope == crate::model::SearchScope::Bookmarks { Some("true") } else { None }]
                        { "Bookmarks only" }
                    button type="button" role="menuitem" class="search-scope-option" data-scope="administrative"
                        aria-current=[if scope == crate::model::SearchScope::Administrative { Some("true") } else { None }]
                        { "Administrative only" }
                    button type="button" role="menuitem" class="search-scope-option" data-scope="both"
                        aria-current=[if scope == crate::model::SearchScope::Both { Some("true") } else { None }]
                        { "Both lists" }
                }
            }
        } @else if scope != crate::model::SearchScope::Bookmarks {
            span.search-scope-label { (icon("shield")) " Searching: " (scope.label()) }
        }
        ul #results role="listbox" hidden {}
    }
}

/// The top navbar's navigation (v0.0.2, `nav-top` mode only): the two
/// bookmark dropdowns + every NAV-VISIBLE app in registry order.
/// Apps come from `st.data.get().apps` (sorted by `order` here — the
/// stored order is not trusted to be sorted). The ButtonBoard is NOT
/// listed: it is the home page, and the brand already goes home
/// (v0.0.3 §3 — the old "Home" app link is gone from the top nav
/// and the sidebar). Nav visibility is per viewer (v0.0.5):
/// anonymous visitors see an app only when its `navbar_anon` flag
/// is on, logged-in users only when `navbar_logged_in` is on — see
/// `nav_apps`. An app whose nav flags are off for this viewer can
/// still be reachable by URL when its homepage flag is on (the
/// route rule in model.rs); the nav is not the route.
/// The route a top-nav app link points at (v0.0.3 §6). The seed
/// still ships board/widgets/links as home anchors ("/#board" …)
/// until the coordinator applies the seed change; the real pages
/// (/board, /widgets, /links) exist now, so the nav normalises the
/// anchors to the pages here — the link is correct either way, and
/// this mapping can go away once the seed carries the real routes.
pub(crate) fn app_route(a: &crate::model::AppEntry) -> &str {
    match a.route.as_str() {
        "/#board" => "/board",
        "/#widgets" => "/widgets",
        "/#links" => "/links",
        other => other,
    }
}

/// The Lucide icon for an app id (v0.0.4 §3). The icon lives HERE,
/// in a small const table in layout.rs, NOT as a field on the app
/// registry — `model.rs` (the registry) belongs to another worker
/// this round, so a registry `icon` field is a follow-up, not a
/// silent cross-file edit. The four names that were missing from
/// the vendored sprite (layout-grid, message-square,
/// layout-template, columns-3) were added via
/// `scripts/download-assets.sh` (manifest + sprite, 182 -> 186
/// symbols); `scripts/check-icons.sh` covers every icon() call, so a typo here fails loudly instead of rendering blank.
/// Kanban uses `columns-3` (the task's mapping) rather than the
/// older `kanban` glyph, which stays in the sprite for the icon
/// picker. Unknown future apps fall back to `layout-dashboard`.
fn app_icon(id: &str) -> &'static str {
    match id {
        "copypasta" => "clipboard",
        "remoteshell" => "terminal",
        "board" => "message-square",
        "widgets" => "layout-template",
        "kanban" => "columns-3",
        "links" => "link",
        "buttonboard" => "layout-grid",
        "dns-dhcp-cleaner" => "network",
        _ => "layout-dashboard",
    }
}

/// Whether a nav link for `route` is the current page (v0.0.6 §8).
/// Exact match, except the Manage link (`/admin/tree`) is active
/// for EVERY /admin/* page — tree, backups, history, AD — so the
/// highlight follows the user through Manage's own sub-pages.
fn nav_active(current: &str, route: &str) -> bool {
    if route == "/admin/tree" {
        current.starts_with("/admin/")
    } else {
        current == route
    }
}

/// The apps the nav shows (v0.0.4 §1/§3, v0.0.5): every
/// NAV-VISIBLE app in registry order, except ButtonBoard (the brand
/// already goes home). Visibility is per viewer: anonymous visitors
/// see an app when its `navbar_anon` flag is on, logged-in users
/// when `navbar_logged_in` is on (see `AppVisibility`). An app that
/// is all-off shows in neither nav — and its route 404s too (the
/// route rule in model.rs). One helper serves BOTH navigations
/// (topnav + sidebar) so the two can never disagree about which
/// apps exist.
fn nav_apps(st: &AppState, v: &Viewer) -> Vec<crate::model::AppEntry> {
    let mut apps = st.data.get().apps.clone();
    apps.sort_by_key(|a| a.order);
    let logged_in = v.logged_in();
    // v0.0.29 §1: the master flag hides the DNS/DHCP cleaner from
    // the nav entirely while it is off — even for admins (its page
    // gate redirects them home with a toast). Every other app
    // follows its visibility row as before.
    // v0.0.30: this filter is NOT the navbar bug — with the master
    // flag on, the stored row is respected exactly (uncheck the
    // box → the link goes, re-check → it comes back, both nav
    // modes). The bug was that the row shipped navbar_logged_in:
    // true while the master flag shipped OFF, so the checkbox
    // *claimed* on while this filter hid the link, with nothing
    // on the Manage row saying why. The row now ships all-off
    // (model::AppEntry::default_visibility) and Manage disables
    // the cleaner's three checkboxes with a note while the master
    // flag is off (admin.rs, update_apps preserves the stored row
    // meanwhile), so a checked box can never again look ignored.
    apps.into_iter()
        .filter(|a| a.visibility.navbar_visible(logged_in))
        .filter(|a| a.id != "dns-dhcp-cleaner" || st.ad_tools_enabled())
        .collect()
}

/// Whether an app link is hidden from anonymous visitors (editors
/// only, v0.0.8 §3): the app is nav-visible to logged-in users but
/// NOT to anonymous visitors (`navbar_anon` off), so a visitor
/// never sees the link while an editor does — the tell is the
/// muted `.nav-hidden` treatment on the link itself (grey text +
/// dimmed icon, "Hidden from visitors" in the title), NOT a badge:
/// a badge costs navbar width. An all-off app shows no link at
/// all, muted or not (see `nav_apps`).
fn app_hidden_from_visitors(st: &AppState, v: &Viewer, id: &str) -> bool {
    let vis = crate::model::AppEntry::visibility(id, &st.data.get().apps);
    v.can_edit() && !vis.navbar_anon && vis.navbar_logged_in
}

fn topnav(st: &AppState, v: &Viewer, current: &str) -> Markup {
    let site = st.site.get();
    // v0.0.15: the position can differ per login state.
    let nav_top = site.navbar_top(v.logged_in());
    let tree = st.tree.get();
    let apps = nav_apps(st, v);
    // v0.0.27 §11: the registry names the trees — a rename shows
    // here without any other change. Cloned trees render as
    // further dropdowns (public clones for everyone, admin-only
    // clones logged-in only, like the Administrative tree).
    let mut registry = tree.trees.clone();
    crate::model::ensure_tree_registry(&mut registry);
    let bookmarks_name =
        crate::model::registry_tree_name(&registry, crate::model::TREE_BOOKMARKS_ID);
    let admin_name =
        crate::model::registry_tree_name(&registry, crate::model::TREE_ADMIN_ID);
    let clones: Vec<crate::model::TreeEntry> = registry
        .iter()
        .filter(|e| !e.builtin)
        .filter(|e| !e.admin_only || v.logged_in())
        .cloned()
        .collect();
    // v0.0.5: widget-launching nav items follow the Widgets app's
    // nav visibility for this viewer (see menu_item).
    let widgets_vis = crate::model::AppEntry::visibility("widgets", &st.data.get().apps);
    html! {
        nav.topnav aria-label="Dashboard navigation" {
            // v0.0.14 — the two tree lists. SHORT LABELS (v0.0.4
            // §2 pattern): the Bookmarks trigger shows the registry
            // name (this list was "System" / "System Bookmarks"
            // before v0.0.14); the second argument is the full name
            // the tooltip / aria-label use. The pencil next to the
            // trigger renames the tree (admin-only, §11).
            (topnav_dropdown(&bookmarks_name, &bookmarks_name, "bookmark", "", html! {
                ul.tree-flyout-list {
                    @for n in tree.nodes.iter().filter(|n| n.in_navbar) { (menu_item(n, v, widgets_vis, "", &crate::apps::widgets::hidden_ids(st, v))) }
                }
            }, tree_pencil(v, crate::model::TREE_BOOKMARKS_ID, &bookmarks_name)))
            @if v.logged_in() {
                // v0.0.14: the Administrative tree (the old
                // ButtonBoard data) — logged-in only, red-tinted
                // (.admin-tree in app.css), shield icon. Unlike the
                // per-user bookmarks section below it carries no
                // singleton id, so it renders in both navs like
                // the Bookmarks tree does.
                (topnav_dropdown(&admin_name, &admin_name, "shield", "admin-tree", html! {
                    ul.tree-flyout-list {
                        @for n in st.admin_tree.get().nodes.iter().filter(|n| n.in_navbar) { (menu_item(n, v, widgets_vis, "?tree=admin", &crate::apps::widgets::hidden_ids(st, v))) }
                    }
                }, tree_pencil(v, crate::model::TREE_ADMIN_ID, &admin_name)))
            }
            @for e in &clones {
                // v0.0.27 §11: a cloned tree is another dropdown,
                // with the same rows, pencils (its own ?tree=) and
                // rename pencil as the built-ins.
                (topnav_dropdown(&e.name, &e.name, "bookmark", "", html! {
                    ul.tree-flyout-list {
                        @for n in e.nodes.iter().filter(|n| n.in_navbar) { (menu_item(n, v, widgets_vis, &format!("?tree=clone:{}", e.id), &crate::apps::widgets::hidden_ids(st, v))) }
                    }
                }, tree_pencil(v, &e.id, &e.name)))
            }
            @if v.logged_in() && nav_top {
                // v0.0.3 §3 — the `nav_top` guard is load-bearing:
                // bookmarks.rs renders ONE id="user-bookmarks"
                // section, and its pin/edit/delete buttons target
                // that id. Both navigations are in the DOM now (so
                // the mode toggle needs no reload), but the section
                // must exist exactly ONCE — rendering it in the
                // hidden nav too would duplicate the id, and htmx
                // would swap the hidden copy instead of the visible
                // one. So the section lives only in the nav the
                // server rendered as visible; after a live mode
                // switch it appears in the other nav on the next
                // full page load. (The tree rows have no ids, so
                // their duplication across the two navs is harmless.)
                // v0.0.14: trigger "Mine", full name "My
                // Bookmarks" — these are the viewer's OWN bookmarks
                // (bookmarks.rs); the "Admin" name moved to the
                // Administrative tree above.
                // v0.0.27 §12: the panel is now a header row
                // (label + ＋ Add, like the sidebar's) over the
                // SAME flat `.tree-row` list the sidebar renders —
                // the same rows, the same styling as Bookmarks /
                // Administrative — instead of the old embedded
                // sidebar section (its own header + `.user-bookmark`
                // flex rows), whose rows never matched the tree
                // rows' height or padding.
                (topnav_dropdown("Mine", "My Bookmarks", "bookmark", "", html! {
                    div.my-bookmarks-head {
                        span.my-bookmarks-title { "My Bookmarks" }
                        button.btn.small type="button" hx-get="/bookmarks/new" hx-target="#modal-body"
                            title="Add a bookmark (plain URL link)" { (icon("plus")) " Add" }
                    }
                    (crate::bookmarks::sidebar_section(st, v))
                }, html! {}))
            }
            nav.topnav-apps aria-label="Applications" {
                @for a in &apps {
                    @let hidden = app_hidden_from_visitors(st, v, &a.id);
                    // v0.0.4 §3 — ICON NAV: every app link is icon +
                    // label (the label in a span so CSS can hide it
                    // below ~1100px, leaving the icon + the title
                    // tooltip). The title carries the full name, so
                    // the icon-only bar still names the app on hover.
                    // v0.0.6 §8 — ACTIVE PAGE: the link for the page
                    // being rendered gets `.active` (accent underline
                    // in the top bar, app.css) + aria-current="page".
                    // Exactly one nav link is active per page (the
                    // brand on "/", Manage on /admin/*); /help and
                    // /login match nothing.
                    // v0.0.8 §3 — hidden from visitors: the link
                    // itself renders muted (`.nav-hidden`), no badge.
                    a.topnav-app.nav-hidden[hidden].active[nav_active(current, app_route(a))] href=(app_route(a)) title=(if hidden { format!("{} — Hidden from visitors", a.name) } else { a.name.clone() })
                        aria-current=[nav_active(current, app_route(a)).then_some("page")] {
                        (icon(app_icon(&a.id))) span.topnav-app-label { (a.name) }
                    }
                }
            }
        }
    }
}

/// The slim top bar (v0.0.4 §1/§4/§5), as a helper so `shell`
/// can render it in exactly one of two places: LIVE as
/// `header.topbar` in TOP mode, or INERT inside
/// `<template id="topbar-template">` in LEFT mode (where the served
/// page has NO live top bar at all — see the shell doc comment for
/// why a template, and not a reload or a hidden live bar).
/// `has_search` is true only for the live top-mode bar on the home
/// page: the template's search slot is deliberately EMPTY — the one
/// #search-wrap lives in the hero (LEFT mode) or the top-bar slot
/// (TOP mode), and app.ts `placeSearchWrap` moves it into the slot
/// when the bar is restored, so there is never a second #search-wrap / #q.
/// Tooltips (v0.0.4 §4): every control names what it does — the
/// toggle names the mode it switches TO ("Switch to left sidebar"
/// / "Switch to top bar", updated live by app.ts
/// `applyNavPosition`), the Menu button, Manage and Login all have
/// titles; the user chip's title is its name + role (see
/// `user_chip`).
fn topbar(st: &AppState, v: &Viewer, nav_top: bool, has_search: bool, current: &str) -> Markup {
    let site = st.site.get();
    html! {
        header.topbar {
            // v0.0.6 §8 — the brand IS the ButtonBoard link (home),
            // so it is the active link on "/" (`.active` = soft
            // tint, NO underline since v0.0.8 §1, app.css) with
            // aria-current="page".
            a.brand.active[nav_active(current, "/")] href="/" title=(format!("{} — home", site.site_title))
                aria-current=[nav_active(current, "/").then_some("page")] { img.brand-icon src=(site.favicon_url.as_str()) alt="" aria-hidden="true" width="20" height="20"; span { (site.site_title) } }
            // v0.0.4 §4: the navigation-mode toggle — visible in
            // BOTH modes, BEFORE login too (it is a plain button, no
            // viewer check). In top mode it lives here; in left mode
            // the live one lives in the sidebar head (this copy,
            // inside the template, is inert until restored).
            // app.ts `applyNavPosition` swaps the body class +
            // localStorage immediately, no reload; the title names
            // the mode it switches TO. The icon is
            // "layout-dashboard", an existing sprite name
            // (frontend/static/icons.svg).
            button.icon-btn #nav-toggle type="button"
                title=(if nav_top { "Switch to left sidebar" } else { "Switch to top bar" })
                aria-label=(if nav_top { "Switch to left sidebar" } else { "Switch to top bar" }) {
                (icon("layout-dashboard"))
            }
            // v0.0.3 §4: the narrow-width Menu button.
            // Hidden at wide widths (app.css); below
            // ~860px it is the only nav control, and it
            // opens nav.topnav as a dropdown panel
            // under the bar (body.topnav-menu-open).
            button.icon-btn.topnav-menu-btn #topnav-menu-btn type="button"
                aria-expanded="false" aria-label="Open navigation menu" title="Open navigation menu" {
                (icon("menu"))
            }
            (topnav(st, v, current))
            // v0.0.8 §2 — SEARCH AT THE RIGHT: the search slot now
            // sits at the RIGHT end of the bar, immediately before
            // Manage / Login, with a flexible `.topbar-spacer`
            // between the nav and the slot taking the free middle
            // space — so the search hugs Login instead of sitting
            // in the middle of the bar. The slot itself is a fixed
            // ~360px home (320px pill + magnifier, app.css), never
            // a flex share. The spacer is rendered ALWAYS (even on
            // pages without search), and the slot div is still
            // rendered empty on those pages — its `:empty` CSS rule
            // gives it back its old flex share (v0.0.7 §5), so the
            // two together still keep Manage / Login at the right
            // edge. The slot is also still the target
            // `placeSearchWrap` moves the wrap into when the bar
            // is restored from the template.
            div.topbar-spacer aria-hidden="true" {}
            // Search slot (v0.0.4 §5 — EXPANDABLE in top mode, v0.0.6
            // §1 — NO FLASH, v0.0.7 §2/§5): on the home page the
            // slot is served OPEN (`.search-expanded` — the pill
            // input is visible from the first paint, no JS fix-up,
            // and the body carries `search-expanded` too as the
            // pill's state marker; see shell()). Without JS there
            // is no `js` class, so the pill stays visible as the
            // plain input. app.ts only ever COLLAPSES it from
            // here (Esc / blur with an empty input, or the
            // magnifier toggle). In LEFT mode (template copy) the
            // slot is empty: the search lives in the sidebar /
            // hero instead, and `placeSearchWrap` moves it here
            // when the bar is restored — which is why the slot div
            // itself is still rendered (as an empty flex spacer)
            // even when there is no search: it keeps Manage /
            // Login at the right edge, and it is the target the
            // wrap moves into.
            // v0.0.7 §5 — NO TOP SEARCH ON MANAGE: the magnifier
            // button lives INSIDE the `has_search` guard now (it
            // used to sit outside it, so /admin/* pages showed a
            // dead magnifier next to an empty slot). On every
            // non-home page the slot is an empty spacer — no
            // button, no search box — and the Manage page's own
            // subnavbar search is the only search there.
            div.topbar-search-slot.search-expandable.search-expanded[has_search] #topbar-search-slot {
                @if has_search {
                    button.icon-btn #search-expand-btn type="button"
                        aria-label="Search" title="Search (/)" {
                        (icon("search"))
                    }
                    (search_wrap(&site, true, site.search_scope(v.logged_in()), v.can_edit(), v.logged_in()))
                }
            }
            // v0.0.3 §9: the Active Directory button
            // is GONE from the top bar (it used to sit
            // here for admins in top mode) — AD lives
            // in Manage only now (/admin/ad).
            // Manage (editors/admins only, v3.5 §0):
            // a plain link to the Manage page
            // (/admin/tree). It is NOT a toggle any
            // more: there is no Manage mode, no
            // body-class state and no localStorage
            // flag for it — the ✎ pencils on navbar
            // items and link cards are shown always
            // to editors/admins (see app.css), so no
            // toggle is needed to see them. (Panel
            // drag handles are unrelated: any
            // logged-in user gets them.)
            // v0.0.2: the clock, the theme picker and
            // the `?` button are GONE from this bar —
            // the clock is removed outright, the theme
            // picker moved to Manage (admin.rs), and
            // `?` navigates to help (app.ts). The page
            // title is gone too: every app page has
            // its own <h1> in <main>.
            // v0.0.20: compact theme control on the navbar (localStorage
            // via app.ts). Hover + mousewheel cycles themes; click opens
            // the full list. Same control is also in the left sidebar.
            (nav_theme_control())
            @if v.can_edit() {
                // v0.0.6 §8 — Manage is active on every /admin/*
                // page (nav_active's prefix rule), with the same
                // `.active` treatment as the app links.
                a.btn.small.active[nav_active(current, "/admin/tree")] href="/admin/tree"
                    aria-current=[nav_active(current, "/admin/tree").then_some("page")]
                    title="Open the Manage page (/admin/tree)" aria-label="Open the Manage page" { "Manage" }
            }
            @if let Some(u) = &v.user {
                (user_chip(u, v))
            } @else {
                // Plain link to /login as the no-JS fallback;
                // app.ts intercepts the click and opens the
                // login modal instead. `\` does the same.
                a.btn.small href="/login" data-action="open-login" title="Log in to admindash4" { "Login" }
            }
        }
    }
}

pub fn shell(st: &AppState, v: &Viewer, opts: Shell, body: Markup) -> Markup {
    let bundle = st.assets.get();
    let site = st.site.get();
    let tree = st.tree.get();
    let widgets = st.widgets.get();
    let ver = &st.cfg.version;
    // v3.9 §1: when saved themes are disallowed (Manage → Site
    // settings), the server renders NO saved theme — the first-paint
    // script and app.ts then follow the OS. Otherwise the saved
    // theme (cookie, else the logged-in user's server-side choice).
    let theme_now = if site.allow_saved_theme {
        v.theme.as_deref()
    } else {
        None
    };
    // v0.0.2: the navbar position (only "left" restores the sidebar;
    // anything else — including a hand-edited typo — is the top
    // navbar) and the default theme for visitors with no saved
    // choice ("system" = follow the OS, else one of the ten names).
    // An invalid stored default is treated as "system" everywhere
    // it is read (here, the head script below, and app.ts).
    // v0.0.15: per-login-state position (SiteConfig::navbar_top).
    let nav_top = site.navbar_top(v.logged_in());
    let nav_class = if nav_top { "nav-top" } else { "nav-left" };
    // v0.0.7 §2 — HOME SEARCH OPEN BY DEFAULT: on the home page in
    // top mode the search pill is served OPEN (the slot carries
    // `.search-expanded`, topbar()), so the body carries
    // `search-expanded` too, as the pill's state marker from the
    // first paint. app.ts `setSearchExpanded` owns the class after
    // that (collapsing removes it). v0.0.10 §1: the class no
    // longer hides the top-nav app labels — icon-only is decided
    // by fit alone (app.css) — it is kept so the served state and
    // the JS state can never disagree about the pill itself.
    let body_class = if nav_top && opts.search_index.is_some() {
        "nav-top search-expanded"
    } else {
        nav_class
    };
    let default_theme = if THEMES.contains(&site.default_theme.as_str()) {
        site.default_theme.as_str()
    } else {
        "system"
    };
    // v0.0.5: widget-launching nav items in the sidebar follow the
    // Widgets app's nav visibility for this viewer (see menu_item).
    let widgets_vis = crate::model::AppEntry::visibility("widgets", &st.data.get().apps);
    // v0.0.27 §11: the trees registry, repaired once here so the
    // sidebar below reads names and clones from one place.
    let mut registry = tree.trees.clone();
    crate::model::ensure_tree_registry(&mut registry);
    let bookmarks_name =
        crate::model::registry_tree_name(&registry, crate::model::TREE_BOOKMARKS_ID);
    let admin_name =
        crate::model::registry_tree_name(&registry, crate::model::TREE_ADMIN_ID);
    let sidebar_clones: Vec<crate::model::TreeEntry> = registry
        .iter()
        .filter(|e| !e.builtin)
        .filter(|e| !e.admin_only || v.logged_in())
        .cloned()
        .collect();
    let title = if opts.title.is_empty() {
        site.site_title.clone()
    } else {
        format!("{} · {}", opts.title, site.site_title)
    };

    html! {
        (DOCTYPE)
        html lang="en" data-theme=[theme_now] data-allow-saved-theme=(site.allow_saved_theme) data-default-theme=(default_theme) data-flyout-close-delay=(site.flyout_close_delay_ms) {
            head {
                meta charset="utf-8";
                meta name="viewport" content="width=device-width, initial-scale=1";
                meta name="eu-version" content=(env!("EU_VERSION"));
                title { (title) }
                // Favicon (v3.6, fixed v0.0.33, reworked v0.0.34): the tab
                // icon is the generated PNG drawn by scripts/make-favicon.py
                // — indigo rounded square, two panels + a wide panel + an
                // amber dot, opaque at every size, so it reads on any tab
                // colour. It MUST be the PNG, not the Lucide outline SVG
                // (the old default: a thin stroke="currentColor" outline on
                // a transparent background, near-invisible as a tab icon)
                // and not the ICO at its old URL: the v0.0.33 ICO was
                // measured working in stock Chromium 157 and real Brave 158
                // (fetched, decoded, stored in the Favicons DB) yet Lock's
                // Brave still shows a globe while Firefox shows the icon,
                // so the cause lives in his long-lived profile, not in the
                // file — the PNG at a NEW URL (/static/favicon.png) forces
                // every browser to treat the icon as brand-new, bypassing
                // any stale favicon-DB mapping for the old URL. The value is
                // site.favicon_url (Manage can point it at a built-in icon
                // or an upload); the code default and the v21->v22
                // migration both land it on /static/favicon.png. The
                // <link> carries an explicit type (and sizes for the PNG)
                // so the browser never has to guess the format from the
                // URL — derived from the extension, so a picked SVG, ICO
                // or uploaded image gets its own correct type too.
                link rel="icon" href=(site.favicon_url.as_str()) type=[favicon_link_type(site.favicon_url.as_str())] sizes=[favicon_link_sizes(site.favicon_url.as_str())];
                link rel="apple-touch-icon" href="/static/apple-touch-icon.png";
                // First paint: set data-theme from the eu_theme cookie
                // BEFORE the CSS paints, so there is no theme flash.
                // No cookie (or an unknown value) = the site default
                // theme (data-default-theme: a concrete theme, or
                // "system" = follow the OS via matchMedia). The cookie
                // is written by app.ts and by POST /prefs/theme; app.ts
                // re-saves it on first load.
                // v0.0.6 §1: the same script also marks <html> with
                // the `js` class the moment any script runs, BEFORE
                // first paint, so CSS can hide the top-bar search
                // pill until JS expands it (the pill must never
                // flash on load) while no-JS still gets the plain
                // visible input — the collapse rule in app.css is
                // gated on `html.js`.
                // v3.9 §1: when the Manage setting disallows saved
                // themes (data-allow-saved-theme="false" on <html>),
                // the cookie is ignored entirely and the OS wins —
                // over the site default too.
                script {
                    (PreEscaped("(function(){try{document.documentElement.classList.add(\"js\");var allow=document.documentElement.getAttribute(\"data-allow-saved-theme\")!==\"false\";var m=allow&&document.cookie.match(/(?:^|; )eu_theme=([^;]*)/);var t=m&&decodeURIComponent(m[1]);var ok=[\"dark\",\"light\",\"ocean\",\"forest\",\"sunset\",\"lavender\",\"solar\",\"mono\",\"glass-dark\",\"glass-light\"];if(ok.indexOf(t)<0){var d=document.documentElement.getAttribute(\"data-default-theme\");if(ok.indexOf(d)>=0){t=d;}else{t=window.matchMedia&&matchMedia(\"(prefers-color-scheme: dark)\").matches?\"dark\":\"light\";}}document.documentElement.setAttribute(\"data-theme\",t);}catch(e){}})();"))
                }
                style { (PreEscaped(&bundle.css)) }
                @if opts.async_css {
                    link rel="stylesheet" href=(format!("/static/panels.css?v={ver}")) media="print" onload="this.media='all'";
                    noscript { link rel="stylesheet" href=(format!("/static/panels.css?v={ver}")); }
                } @else {
                    link rel="stylesheet" href=(format!("/static/panels.css?v={ver}"));
                }
                script src=(format!("/static/htmx.min.js?v={ver}")) defer {}
                script src=(format!("/static/app.js?v={ver}")) defer {}
            }
            body class=(body_class) {
                div.shell {
                    // v0.0.4 §1 — FULL LEFT-NAV MOVE: in left mode
                    // this sidebar is the ONLY navigation (there is
                    // no live header.topbar — see shell-main below),
                    // in this order: brand row + nav-toggle +
                    // collapse, the "System" list (auto-expanded,
                    // v0.0.6 §10), the "Admin" list (logged in only),
                    // every nav-visible app in registry order, the
                    // Search button (home only, v0.0.8 §b), Login /
                    // user chip at the bottom, then the version
                    // footer. In top mode the sidebar is still in
                    // the DOM but hidden by CSS
                    // (`body.nav-top #sidebar { display: none }`).
                    // v0.0.6 §10: the System section is an EXPANDED
                    // <details open> list again (it was a dropdown
                    // in v0.0.4 §1) — its top-level items render
                    // directly under the header, indented, and
                    // nested items fly out RIGHTWARD from their row
                    // (app.ts `positionFlyout` opens panels
                    // rightward for any row not inside
                    // `nav.topnav`, so the sidebar list and the
                    // topnav dropdown share the rule). The top-mode
                    // dropdown in topnav() is unchanged.
                    aside.sidebar #sidebar aria-label="Dashboard navigation" {
                        div.side-head {
                            // Brand row: home link FIRST (icon +
                            // site title), the collapse chevron at
                            // the right of the same row, and — v0.0.9
                            // §1 — the nav-toggle on the NEXT line as
                            // a full-width LABELLED row (icon +
                            // "Toggle navbar"), styled like a nav
                            // row instead of a bare 40px icon button.
                            // The old v0.0.7 order (toggle + collapse
                            // on row 1, brand alone on row 2) read
                            // backwards; app.css (same section) does
                            // the wrapping with flex `order`. The
                            // collapse button is unchanged: a
                            // chevron-down rotated to point left
                            // (right again while collapsed).
                            // v0.0.6 §8 — the sidebar brand is the
                            // home link too, active on "/" like the
                            // top-bar brand.
                            a.brand.side-home.active[nav_active(opts.current, "/")] href="/" title=(format!("{} — home", site.site_title))
                                aria-current=[nav_active(opts.current, "/").then_some("page")] {
                                img.brand-icon src=(site.favicon_url.as_str()) alt="" aria-hidden="true" width="20" height="20"; span.side-label { (site.site_title) }
                            }
                            @if !nav_top {
                                button.icon-btn.side-toggle #nav-toggle type="button"
                                    title="Switch to top bar" aria-label="Switch to top bar" {
                                    (icon("layout-dashboard")) span.side-label { "Toggle navbar" }
                                }
                            }
                            button.icon-btn.side-collapse type="button" data-action="toggle-sidebar-collapse"
                                aria-label="Collapse sidebar" title="Collapse sidebar (icon-only)" {
                                (icon("chevron-down"))
                            }
                        }
                        nav.side-nav {
                            // v0.0.6 §10 — SYSTEM AUTO-EXPANDED: in
                            // the sidebar (which is only ever SEEN in
                            // left mode — in top mode it is
                            // display:none) System is an expanded
                            // <details open> list, not a dropdown: its
                            // top-level items render directly under
                            // the "System" header, indented
                            // (app.css .side-bookmarks-list), and
                            // nested items still open their flyouts
                            // to the RIGHT from their row, exactly as
                            // the dropdown's rows did — the same
                            // menu_item rows, the same positionFlyout
                            // rule (rightward unless the row is inside
                            // nav.topnav). Clicking the header
                            // collapses it (native <details>); the
                            // chevron rotates to match (app.css).
                            // The top-mode dropdown in topnav() is
                            // unchanged. Admin gets the same treatment
                            // below (logged in only).
                            // v0.0.27 §11: the header shows the
                            // REGISTRY name (a rename shows here) and
                            // the pencil next to it renames the tree
                            // (admin-only); cloned trees get the same
                            // expanded-list section below.
                            // v0.0.28 collapsed sidebar: every tree
                            // <details> carries a stable data-tree-id
                            // (bookmarks / admin / clone id /
                            // my-bookmarks), so eu_sidebar_open in
                            // app.ts identifies trees by id, not by
                            // their renameable label — the label
                            // stays only as a fallback for trees
                            // stored before this existed.
                            details.side-bookmarks data-tree-id=(crate::model::TREE_BOOKMARKS_ID) open {
                                summary.side-bookmarks-head {
                                    (icon("bookmark")) span.side-label { (bookmarks_name) }
                                    (tree_pencil(v, crate::model::TREE_BOOKMARKS_ID, &bookmarks_name))
                                    span.tree-toggle aria-hidden="true" { (icon("chevron-down")) }
                                }
                                ul.side-bookmarks-list {
                                    @for n in tree.nodes.iter().filter(|n| n.in_navbar) { (menu_item(n, v, widgets_vis, "", &crate::apps::widgets::hidden_ids(st, v))) }
                                }
                            }
                            // v0.0.14: the Administrative tree —
                            // same expanded-list treatment, logged
                            // in only, red-tinted header + rows
                            // (.admin-tree in app.css).
                            // v0.0.34 — the Administrative tree starts
                            // CLOSED (no `open`): admins open it by
                            // choice; app.ts remembers that choice.
                            @if v.logged_in() {
                                details.side-bookmarks.admin-tree data-tree-id=(crate::model::TREE_ADMIN_ID) {
                                    summary.side-bookmarks-head {
                                        (icon("shield")) span.side-label { (admin_name) }
                                        (tree_pencil(v, crate::model::TREE_ADMIN_ID, &admin_name))
                                        span.tree-toggle aria-hidden="true" { (icon("chevron-down")) }
                                    }
                                    ul.side-bookmarks-list {
                                        @for n in st.admin_tree.get().nodes.iter().filter(|n| n.in_navbar) { (menu_item(n, v, widgets_vis, "?tree=admin", &crate::apps::widgets::hidden_ids(st, v))) }
                                    }
                                }
                            }
                            // v0.0.27 §11: cloned trees — one
                            // expanded-list section each, same rows
                            // and rename pencil as the built-ins
                            // (public clones for everyone, admin-only
                            // clones logged-in only).
                            @for e in &sidebar_clones {
                                details.side-bookmarks data-tree-id=(e.id) open {
                                    summary.side-bookmarks-head {
                                        (icon("bookmark")) span.side-label { (e.name) }
                                        (tree_pencil(v, &e.id, &e.name))
                                        span.tree-toggle aria-hidden="true" { (icon("chevron-down")) }
                                    }
                                    ul.side-bookmarks-list {
                                        @for n in e.nodes.iter().filter(|n| n.in_navbar) { (menu_item(n, v, widgets_vis, &format!("?tree=clone:{}", e.id), &crate::apps::widgets::hidden_ids(st, v))) }
                                    }
                                }
                            }
                            // v0.0.3 §9: the Active Directory link is
                            // GONE from the sidebar (and from the top
                            // bar) — AD stays as configuration in
                            // Manage only (/admin/ad, linked from the
                            // Users section there).
                            // Admin Bookmarks (logged in only) live in
                            // backend/src/bookmarks.rs (another agent):
                            // crate::bookmarks::sidebar_section(st, v).
                            // v0.0.3 §3 — rendered ONLY when the server
                            // rendered LEFT mode (see the same note on
                            // the topnav dropdown above): the section
                            // carries id="user-bookmarks" and must
                            // exist exactly once in the document.
                            @if v.logged_in() && !nav_top {
                                // v0.0.18 — My Bookmarks starts
                                // collapsed by default (no `open`
                                // attribute), so the admin's personal
                                // links do not crowd the sidebar on
                                // login. Same id guard as before:
                                // rendered only when the server
                                // rendered LEFT mode.
                                // v0.0.27 §12: the ＋ Add button is
                                // its OWN row between the summary
                                // and the list — a button inside a
                                // <summary> would toggle the
                                // <details> on click, and the list
                                // itself is now the same flat
                                // `.tree-row` list as Bookmarks /
                                // Administrative (bookmarks.rs), so
                                // the rows line up exactly and the
                                // Add row never disturbs them.
                                details.side-bookmarks data-tree-id="my-bookmarks" {
                                    summary.side-bookmarks-head {
                                        (icon("bookmark")) span.side-label { "My Bookmarks" }
                                        span.tree-toggle aria-hidden="true" { (icon("chevron-down")) }
                                    }
                                    div.my-bookmarks-add {
                                        button.btn.small type="button" hx-get="/bookmarks/new" hx-target="#modal-body"
                                            title="Add a bookmark (plain URL link)" { (icon("plus")) " Add" }
                                    }
                                    (crate::bookmarks::sidebar_section(st, v))
                                }
                            }
                            // v0.0.4 §1/§3 — every nav-visible app in
                            // registry order, icon + label (the
                            // old sidebar only had the Kanban link).
                            // Same visibility rules as the topnav
                            // (see nav_apps); the title tooltip names
                            // the app, which is what the collapsed
                            // icon rail shows on hover.
                            nav.side-apps aria-label="Applications" {
                                @for a in &nav_apps(st, v) {
                                    @let hidden = app_hidden_from_visitors(st, v, &a.id);
                                    // v0.0.6 §8 — same active rule as
                                    // the top-bar app links (accent
                                    // left bar in the sidebar, app.css).
                                    // v0.0.8 §3 — hidden from visitors:
                                    // muted link (`.nav-hidden`), no badge.
                                    a.side-link.nav-hidden[hidden].active[nav_active(opts.current, app_route(a))] href=(app_route(a)) title=(if hidden { format!("{} — Hidden from visitors", a.name) } else { a.name.clone() })
                                        aria-current=[nav_active(opts.current, app_route(a)).then_some("page")] {
                                        (icon(app_icon(&a.id))) span.side-label { (a.name) }
                                    }
                                }
                                // v0.0.6 §8 — the sidebar had NO
                                // Manage link (only the top bar did),
                                // so in left mode there was nothing to
                                // highlight on /admin/* pages. Editors
                                // get one here, same .side-link shape,
                                // same active rule (every /admin/*).
                                @if v.can_edit() {
                                    a.side-link.active[nav_active(opts.current, "/admin/tree")] href="/admin/tree" title="Manage"
                                        aria-current=[nav_active(opts.current, "/admin/tree").then_some("page")] {
                                        (icon("settings")) span.side-label { "Manage" }
                                    }
                                }
                            }
                        }
                        // v0.0.12 \u00a72 \u2014 the sidebar Search
                        // button that lived here (v0.0.8 \u00a7b) is
                        // GONE, at Lock's request: in left mode the
                        // search box itself sits in the hero at the
                        // top of <main>, always visible when the
                        // page loads (and autofocused, \u00a71), so a
                        // sidebar button that merely scrolled to it
                        // was redundant. In top mode the sidebar is
                        // hidden and the search lives in the top
                        // bar, so the button served no mode. The
                        // `/` and Ctrl+K shortcuts (search.ts) still
                        // focus the box from anywhere. Nothing is
                        // rendered here now \u2014 no empty gap.
                        // Login / user chip at the bottom (v0.0.4
                        // §1): the same chip / link as the top bar,
                        // so login works identically in both modes.
                        // v0.0.29 §7: the logged-out Login link
                        // carries a log-in icon + a .side-label
                        // span — the label hides in the collapsed
                        // rail (like every other .side-label) and
                        // the icon is the rail's login entry, so a
                        // chevron-collapsed sidebar can still open
                        // the login modal. The logged-in chip needs
                        // no extra markup: its 40px avatar IS the
                        // rail icon (app.css collapses the chip to
                        // the avatar alone).
                        div.side-user {
                            @if let Some(u) = &v.user {
                                (user_chip(u, v))
                            } @else {
                                a.btn.small href="/login" data-action="open-login" title="Log in to admindash4" { (icon("log-in")) span.side-label { "Login" } }
                            }
                        }
                        // 48px footer block, pinned with margin-top: auto
                        // — it never scrolls away with the nav.
                        // v0.0.21: theme control lives between the
                        // version and the © line so it does not crowd
                        // Login; collapses to icon-only when the
                        // sidebar is narrow (see .nav-theme CSS).
                        div.side-foot {
                            span { "v" (env!("EU_VERSION")) }
                            (nav_theme_control())
                            span { "© " (site.site_title) }
                        }
                        // Drag the right edge to resize the left navbar.
                        div.sidebar-resizer role="separator" aria-orientation="vertical"
                            aria-label="Resize sidebar" title="Drag to resize sidebar" {}
                    }
                    div.shell-main {
                        // v0.0.4 §1 — FULL LEFT-NAV MOVE: in TOP mode
                        // the live top bar renders here, exactly as in
                        // v0.0.3 (brand, toggle, System/Admin
                        // dropdowns, apps, search, Manage, Login).
                        // In LEFT mode there is NO live header.topbar
                        // at all: the same markup rides inside an
                        // inert <template> (see the topbar() doc
                        // comment) so app.ts can restore it without
                        // a reload when the toggle asks for top mode.
                        @if nav_top {
                            (topbar(st, v, true, opts.search_index.is_some(), opts.current))
                        } @else {
                            template #topbar-template {
                                (topbar(st, v, false, false, opts.current))
                            }
                        }
                        (body)
                        footer.site-footer {
                            "© " (site.site_title) " · v" (env!("EU_VERSION")) " · built " (env!("EU_BUILD_DATE")) " · " (env!("EU_GIT_REV"))
                        }
                    }
                }
                // (No scrim: the mobile sidebar is an icon rail, not an
                // overlay, since v3.1 §6 — there is nothing to dismiss.)
                @if let Some(idx) = &opts.search_index {
                    script id="search-index" type="application/json" { (PreEscaped(idx.replace("</", "<\\/"))) }
                    script { (PreEscaped(&bundle.search_js)) }
                }
                // ---- login modal (\) -------------------------------------
                // Every dialog in this shell has the same chrome (see
                // app.ts → modal manager): a red ✕ in the top right, a
                // draggable / double-click-to-maximize title, and native
                // bottom-right resizing (CSS `resize: both`).
                dialog id="login-modal" {
                    button.modal-x type="button" data-action="close-dialog" aria-label="Close login dialog" { "✕" }
                    form.stack method="post" action="/login" {
                        h2.modal-title { "Log in" }
                        input type="hidden" name="next" value="/";
                        label { "Username" input name="username" autocomplete="username" required; }
                        label { "Password" input type="password" name="password" autocomplete="current-password" required; }
                        // Hint above the footer (v3.9 §2): the footer is
                        // a full-bleed sticky bar, so nothing may come
                        // after it in the form — it would scroll under
                        // the footer and be unreadable.
                        p.muted { "Press \\ again or Esc to close. Windows users listed in data/admindash4.json (domain_users) are logged in automatically via the proxy — see the login page." }
                        div.actions {
                            span.actions-left {}
                            span.actions-right {
                                button.btn.primary type="submit" { "Log in" }
                                button.btn type="button" data-action="close-login" { "Cancel" }
                            }
                        }
                    }
                }
                // ---- widget modal (navbar widget items) ------------------
                dialog id="widget-modal" {
                    button.modal-x type="button" data-action="close-dialog" aria-label="Close widget" { "✕" }
                    div id="widget-modal-body" {}
                    div.actions { span.actions-right { button.btn type="button" data-action="close-widget" { "Close" } } }
                }
                // ---- navitemjs modal (unsandboxed JS item) --------------
                dialog id="navjs-modal" {
                    button.modal-x type="button" data-action="close-dialog" aria-label="Close JavaScript item" { "✕" }
                    div id="navjs-modal-body" {}
                    div.actions { span.actions-right { button.btn type="button" data-action="close-navjs" { "Close" } } }
                }
                // The admin tree editor's modal (also the target of the ✎ pencils).
                // Its title lives inside the loaded form (an <h2> in
                // #modal-body); app.ts tags it .modal-title on load.
                dialog id="modal" {
                    button.modal-x type="button" data-action="close-dialog" aria-label="Close editor" { "✕" }
                    div id="modal-body" {}
                }
                // ---- confirm modal (v3.1 §4/§8e) --------------------------
                // The promise-based confirm dialog for destructive
                // actions. Call `await window.EUConfirm(title, message)`
                // from app.ts (kanban.ts and the bookmark / widget /
                // tree-item deletes use the same modal through their
                // own handlers — see app.ts → confirmDialog).
                // Contract: resolves `true` on Confirm, `false` on
                // Cancel, backdrop click, the ✕, or Esc. The buttons
                // are plain buttons (no form): app.ts owns the
                // promise, so no submit can ever fire here.
                dialog id="confirm-modal" {
                    button.modal-x type="button" data-action="close-dialog" aria-label="Close confirm dialog" { "✕" }
                    h2.modal-title id="confirm-title" { "Confirm" }
                    p id="confirm-message" {}
                    div.actions {
                        span.actions-left {}
                        span.actions-right {
                            button.btn.danger type="button" id="confirm-ok" { "Confirm" }
                            button.btn type="button" id="confirm-cancel" { "Cancel" }
                        }
                    }
                }
                // Datalist of widgets, so the tree editor's "Launch widget"
                // field can offer real widget ids (see admin.rs).
                // Editor-only data (v3.2 §0): the node form that uses it
                // requires can_edit anyway, so anonymous visitors and
                // plain users never get the list.
                @if v.can_edit() {
                    datalist id="widget-ids" {
                        @for w in &widgets.widgets { option value=(w.id) { (w.title) } }
                    }
                }
                div id="toasts" aria-live="polite" {}
            }
        }
    }
}


