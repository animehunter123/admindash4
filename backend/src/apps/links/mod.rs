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

fn placeholder_divider(title: &str) -> bool {
    title.trim().to_uppercase().starts_with("DIVIDER") || title.trim().is_empty()
}

fn link(n: &Node) -> Markup {
    html! {
        @if n.kind == NodeKind::Js {
            button.lnk.widget-btn type="button" data-navjs-id=(n.id)
                title=(format!("Open JavaScript item: {}", n.title)) { (icon("zap")) " " (n.title) }
        } @else if let Some(wid) = &n.widget_id {
            // Same JavaScript capability as the navbar: launch the widget.
            button.lnk.widget-btn type="button" data-widget-id=(wid)
                title=(format!("Open widget: {}", n.title)) { (icon("zap")) " " (n.title) }
        } @else {
            a.lnk href=(n.href().unwrap_or("#")) title=[(!n.comments.is_empty()).then_some(n.comments.as_str())]
                target=[n.new_window.then_some("_blank")] rel=[n.new_window.then_some("noopener")] { (n.title) }
        }
    }
}

/// Pencil for a card item (same in-place edit as the navbar
/// pencils — see layout.rs). Shown always to editors/admins
/// (v3.5 §0: there is no Manage mode any more — no toggle is needed
/// to see the pencils). `depth` is only used for the `details` open
/// state below.
fn pencil(n: &Node, v: &Viewer) -> Markup {
    if !v.can_edit() {
        return html! {};
    }
    html! {
        button.nav-edit type="button" title=(format!("Edit “{}” in place", n.title))
            aria-label=(format!("Edit {}", n.title))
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
            li.sep { @if !placeholder_divider(&n.title) { span { (n.title) } } }
        } @else {
            li {
                @if n.children.is_empty() {
                    @if n.href().is_some() || n.widget_id.is_some() || n.kind == NodeKind::Js { (link(n)) } @else { span.lnk { (n.title) } }
                    (pencil(n, v))
                    @if n.widget_id.is_some() && !widgets_vis.navbar_anon && v.can_edit() { span.hidden-badge { "hidden from visitors" } }
                    @for t in &n.tags { span.chip { "#" (t) } }
                    @if !n.secret.is_empty() {
                        @if v.can_edit() { code.secret { (n.secret) } } @else { span.chip title="Secret hidden" { (icon("key")) } }
                    }
                } @else {
                    details open[depth <= 1] {
                        summary { @if n.href().is_some() || n.widget_id.is_some() || n.kind == NodeKind::Js { (link(n)) } @else { (n.title) } (pencil(n, v)) @if n.widget_id.is_some() && !widgets_vis.navbar_anon && v.can_edit() { span.hidden-badge { "hidden from visitors" } } }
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
            h2 { "Links" }
            span.actions {
                @if v.can_edit() {
                    // No hide/show button here any more (v3.2 §3):
                    // the per-panel hide buttons were consolidated
                    // into "Page sections" on /admin/tree.
                    a.btn.small href="/admin/tree" { (icon("pencil")) " Manage " (site.site_title) }
                }
            }
        }
        @if !links_vis.navbar_anon && v.can_edit() {
            div.banner { "Links are not shown in the navbar to visitors right now — only logged-in users see the link. Change it from “Pages & sections” on /admin/tree." }
        }
        div.cards {
            @for g in &groups {
                article.card {
                    h3 { @if g.href().is_some() || g.widget_id.is_some() || g.kind == NodeKind::Js { (link(g)) } @else { (g.title) } (pencil(g, &v)) @if g.widget_id.is_some() && !widgets_vis.navbar_anon && v.can_edit() { span.hidden-badge { "hidden from visitors" } } }
                    ul.links { @for c in &g.children { (item(c, &v, 1, widgets_vis)) } }
                }
            }
            @if !singles.is_empty() {
                article.card {
                    h3 { "Other links" }
                    ul.links { @for s in &singles { (item(s, &v, 1, widgets_vis)) } }
                }
            }
        }
    }
}




