

//! The "Links" panel: top-level tree nodes with `in_cards = true`, shown as cards.
//!
//! Editors/admins can take this whole panel off the home page:
//! the "Pages & sections" table on `/admin/tree` flips the Links
//! app's `homepage` visibility flag (v0.0.5). While off home,
//! editors still see the page itself at /links, with a banner
//! saying so, so they can flip it back from the Manage page.
use axum::{Router, extract::State, routing::get};
use maud::{Markup, html};

use crate::{
    AppState,
    auth::Viewer,
    layout::icon,
    model::{AppEntry, AppVisibility, Node, NodeKind},
};

pub fn router() -> Router<AppState> {
    Router::new().route("/panels/links", get(render))
}

// v0.0.71 (item 4): the placeholder-title rule moved to
// model::divider_label so every surface (navbar, board,
// Links) agrees on when a divider title is a label.

fn link(n: &Node) -> Markup {
    html! {
        @if n.kind == NodeKind::Js {
            button.lnk.widget-btn type="button" data-navjs-id=(n.id)
                title=(crate::i18n::tf("links.open_js_item", &[("title", &n.title)])) { (icon("zap")) " " (n.title) }
        } @else if let Some(wid) = &n.widget_id {
            // Same JavaScript capability as the navbar: launch the widget.
            button.lnk.widget-btn type="button" data-widget-id=(wid)
                title=(crate::i18n::tf("links.open_widget", &[("title", &n.title)])) { (icon("zap")) " " (n.title) }
        } @else {
            // v0.0.52 (item 6): iframe-mode nodes navigate
            // same-tab to /open/{id}; ordinary nodes keep
            // their new_window behaviour.
            @let framed = n.is_iframe();
            a.lnk href=(n.nav_href().as_deref().unwrap_or("#")) title=[(!n.comments.is_empty()).then_some(n.comments.as_str())]
                target=[(!framed && n.new_window).then_some("_blank")] rel=[(!framed && n.new_window).then_some("noopener")]
                data-nonstandard-url=[n.nonstandard_url()]
                data-nonstandard-comments=[n.nonstandard_url().and_then(|_| (!n.comments.is_empty()).then_some(n.comments.as_str()))] { (n.title) (crate::layout::iframe_badge(n)) }
        }
    }
}

/// Pencil for a card item (same in-place edit as the navbar
/// pencils — see layout.rs). Shown always to editors/admins
/// (v3.5 §0: there is no Manage mode any more — no toggle is needed
/// to see the pencils). `depth` is only used for the `details` open
/// state below.
fn pencil(n: &Node, v: &Viewer) -> Markup {
    // v0.0.73: the pencil edits a navbar node, so both rows must
    // be read/write for it to show on the Links page.
    if !v.can_edit() || !v.can_write("links") {
        return html! {};
    }
    html! {
        button.nav-edit type="button" title=(crate::i18n::tf("links.edit_in_place", &[("title", &n.title)]))
            aria-label=(crate::i18n::tf("links.edit", &[("title", &n.title)]))
            hx-get=(format!("/admin/nodes/{}/edit", n.id)) hx-target="#modal-body" { "✎" }
    }
}

fn item(n: &Node, v: &Viewer, depth: usize, widgets_vis: AppVisibility) -> Markup {
    // Widget-launching items (v3.2 §3, v0.0.5): shown only when the
    // Widgets app is nav-visible to THIS viewer (anonymous visitors
    // get its `navbar_anon` flag, logged-in users its
    // `navbar_logged_in` flag). Editors still see a hidden one,
    // with a badge. (Plain navitemjs items are not widgets and are
    // unaffected.)
    if n.widget_id.is_some() && !widgets_vis.navbar_visible(v.logged_in()) {
        return html! {};
    }
    html! {
        @if n.kind == NodeKind::Divider {
            // v0.0.71 (item 4): the divider line, its label
            // (when the title is a real one), and — for
            // editors — the same hover pencil the link rows
            // carry, so it can be edited / switched back to a
            // URL / deleted from here too.
            li.sep {
                span.sep-line aria-hidden="true" {}
                @if let Some(label) = crate::model::divider_label(&n.title) {
                    span.sep-label { (label) }
                    span.sep-line aria-hidden="true" {}
                }
                (pencil(n, v))
            }
        } @else {
            li {
                @if n.children.is_empty() {
                    @if n.href().is_some() || n.widget_id.is_some() || n.kind == NodeKind::Js { (link(n)) } @else { span.lnk { (n.title) } }
                    (pencil(n, v))
                    @if n.widget_id.is_some() && !widgets_vis.navbar_anon && v.can_edit() { span.hidden-badge { (crate::i18n::t("links.hidden_from_visitors")) } }
                    @for t in &n.tags { span.chip { "#" (t) } }
                    @if !n.secret.is_empty() {
                        // v0.0.46 (item 7): a revealed secret shows
                        // the key icon AND the secret text together
                        // (icon first) — the text used to REPLACE
                        // the key. Logged-out rendering unchanged:
                        // the key alone, never the text.
                        @if v.can_edit() { span.secret-revealed { (icon("key")) code.secret { (n.secret) } } } @else { span.chip title=(crate::i18n::t("links.secret_hidden")) { (icon("key")) } }
                    }
                } @else {
                    details open[depth <= 1] {
                        summary { @if n.href().is_some() || n.widget_id.is_some() || n.kind == NodeKind::Js { (link(n)) } @else { (n.title) } (pencil(n, v)) @if n.widget_id.is_some() && !widgets_vis.navbar_anon && v.can_edit() { span.hidden-badge { (crate::i18n::t("links.hidden_from_visitors")) } } }
                        ul.links { @for c in &n.children { (item(c, &v, depth + 1, widgets_vis)) } }
                    }
                }
            }
        }
    }
}

pub async fn render(State(st): State<AppState>, v: Viewer) -> Markup {
    render_panel(&st, &v)
}

/// Render the links panel. `render` (above) is the htmx fragment
/// endpoint; `pages::home` calls this directly so the links ship
/// INLINE in the first response — no extra GET after first paint.
pub fn render_panel(st: &AppState, v: &Viewer) -> Markup {
    let tree = st.tree.get();
    let site = st.site.get();
    let data = st.data.get();
    let widgets_vis = AppEntry::visibility("widgets", &data.apps);
    let links_vis = AppEntry::visibility("links", &data.apps);
    let cards: Vec<&Node> = tree
        .nodes
        .iter()
        .filter(|n| {
            n.in_cards
                && n.kind == NodeKind::Link
                && !(n.widget_id.is_some() && !widgets_vis.navbar_visible(v.logged_in()))
        })
        .collect();
    let (groups, singles): (Vec<&Node>, Vec<&Node>) = cards.into_iter().partition(|n| !n.children.is_empty());
    html! {
        div.panel-head {
            h2 { (crate::i18n::t("links.title")) }
            span.actions {
                @if v.can_edit() {
                    // No hide/show button here any more (v3.2 §3):
                    // the per-panel hide buttons were consolidated
                    // into "Page sections" on /admin/tree.
                    a.btn.small href="/admin/tree" { (icon("pencil")) (crate::i18n::tf("links.manage_site", &[("site", &crate::layout::display_site_title(&st, &site))])) }
                }
            }
        }
        // v0.0.52 (item 1): the shared 2×2-accurate
        // visibility notice (layout::vis_banner), under the
        // panel heading where the old sentence sat.
        @if v.can_edit() { (crate::layout::vis_banner(&links_vis, "Links")) }
        div.cards {
            @for g in &groups {
                article.card {
                    h3 { @if g.href().is_some() || g.widget_id.is_some() || g.kind == NodeKind::Js { (link(g)) } @else { (g.title) } (pencil(g, &v)) @if g.widget_id.is_some() && !widgets_vis.navbar_anon && v.can_edit() { span.hidden-badge { (crate::i18n::t("links.hidden_from_visitors")) } } }
                    ul.links { @for c in &g.children { (item(c, &v, 1, widgets_vis)) } }
                }
            }
            @if !singles.is_empty() {
                article.card {
                    h3 { (crate::i18n::t("links.other_links")) }
                    ul.links { @for s in &singles { (item(s, &v, 1, widgets_vis)) } }
                }
            }
        }
    }
}








