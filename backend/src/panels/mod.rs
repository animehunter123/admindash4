

//! # Home page panels ("cards")
//!
//! A panel is an independent block of the home page. It renders INLINE
//! in the first response (`pages::home` calls each panel's
//! `render_panel` directly) — the home page waits on no extra GETs.
//! `GET /panels/<id>` still exists as an HTML fragment endpoint, for
//! later htmx swaps (board paging, the links hide/show toggle).
//!
//! ## Add a new panel in 3 steps
//!   1. Create `apps/mything/mod.rs` with `pub fn router() -> Router<AppState>` containing at least
//!      `GET /panels/mything` that returns a `Markup` fragment (look at `apps/links/mod.rs`, the simplest one).
//!   2. Add `pub mod mything;` below, one line in `REGISTRY`, and `.merge(mything::router())` in `router()`.
//!   3. (optional) list it in data/admindash4.json -> "apps" to change order or disable it.
//!      Panels missing from the apps list are appended automatically, enabled.
use axum::Router;

use crate::{AppState, model::SiteConfig};

// The panel apps live in `crate::apps` (one folder per webapp,
// v0.0.28 refactor); this module only re-exports them, so the
// `crate::panels::board` / `::widgets` / `::links` paths other
// files use keep working. New code should use `crate::apps::*`.
pub use crate::apps::{board, links, widgets};

pub struct PanelDef {
    pub id: &'static str,
    pub title: &'static str,
}

// The home page panels, board first: a dashboard is a navbar + a
// search box + the message board, then the links and the widgets.
// The Widgets panel was removed from the home page in the Round 2
// redesign (its job moved into nav items as "navitemjs"), which left
// the Manage "Page sections" Widgets toggle flipping a flag that
// only hid widget-launching nav items — so hiding then showing
// Widgets changed nothing visible, and the section looked like it
// had disappeared (v3.11 §1). It is back now, as a LIST (one row per
// widget with Launch buttons — see widgets.rs), and the Widgets
// app's `homepage` visibility flag hides/shows it (v0.0.5), like
// board and links.
pub const REGISTRY: &[PanelDef] = &[
    PanelDef { id: "board", title: "Message board" },
    PanelDef { id: "widgets", title: "Widgets" },
    PanelDef { id: "links", title: "Links" },
    PanelDef { id: "buttonboard", title: "Button Board" },
    // v0.0.30: the DNS/DHCP Cleaner home panel — the second half
    // of the navbar bug. The cleaner's "Shown on Homepage" box in
    // Manage flipped a flag no panel ever read (it was not in
    // this registry), so checking it changed nothing on home.
    // The panel is a link card (status + last run), shown only
    // when the homepage flag is on — panels::enabled enforces
    // that, like board/links/buttonboard.
    PanelDef { id: "dns-dhcp-cleaner", title: "DNS/DHCP Cleaner" },
];

pub fn router() -> Router<AppState> {
    Router::new().merge(links::router()).merge(board::router()).merge(widgets::router())
}

/// (id, title) of the panels to show, in order.
///
/// Order of precedence:
///   1. the logged-in user's saved order (`user_order`, from
///      data/admindash4.json -> user_prefs) — a dragged order follows the user;
///   2. the site config order (`data/admindash4.json -> apps`);
///   3. registry order for anything not mentioned anywhere.
///
/// v0.0.5: a panel shows only when its app's homepage visibility
/// flag is on. v0.0.45: the homepage flag is per-audience
/// (`homepage_anon` / `homepage_user`), so `logged_in` (the
/// viewer's login state, passed by pages::home) picks the slot.
/// Turning a panel's homepage flag off for an audience hides it
/// from home for that audience; the page itself stays reachable
/// for a viewer while it is reachable for them (their homepage
/// slot on, or the nav flag for their login state — the route
/// rule in model.rs). `apps` is the registry from the single
/// JSON file (`st.data.get().apps` at the call site).
pub fn enabled(apps: &[crate::model::AppEntry], site: &SiteConfig, user_order: &[String], logged_in: bool) -> Vec<(&'static str, String)> {
    let mut out: Vec<(&'static str, String)> = vec![];
    let push = |id: &'static str, out: &mut Vec<(&'static str, String)>| {
        if out.iter().any(|(i, _)| *i == id) {
            return;
        }
        if !crate::model::AppEntry::visibility(id, apps).homepage_visible(logged_in) {
            return;
        }
        let def = match REGISTRY.iter().find(|d| d.id == id) {
            Some(d) => d,
            None => return,
        };
        let title = site
            .panels
            .iter()
            .find(|p| p.id == id)
            .and_then(|p| p.title.clone())
            .unwrap_or_else(|| match id {
                // v0.0.44: the built-in fallback titles are UI
                // text; a title stored in the site config is data
                // and stays as written above.
                "board" => crate::i18n::t("home.panel.message_board"),
                "widgets" => crate::i18n::t("home.panel.widgets"),
                "links" => crate::i18n::t("home.panel.links"),
                "buttonboard" => crate::i18n::t("home.panel.button_board"),
                "dns-dhcp-cleaner" => crate::i18n::t("home.panel.dns_dhcp_cleaner"),
                _ => def.title.to_string(),
            });
        out.push((def.id, title));
    };
    // 1. the user's own order (dragged on home)
    for id in user_order {
        if let Some(def) = REGISTRY.iter().find(|d| d.id == id) {
            push(def.id, &mut out);
        }
    }
    // 2. apps registry order from Manage → Pages & sections
    //    (the same list the admin edits; homepage flag is checked in push)
    for a in apps {
        if let Some(def) = REGISTRY.iter().find(|d| d.id == a.id) {
            push(def.id, &mut out);
        }
    }
    // 3. site.panels legacy order
    for cfg in &site.panels {
        if let Some(def) = REGISTRY.iter().find(|d| d.id == cfg.id) {
            if cfg.enabled {
                push(def.id, &mut out);
            }
        }
    }
    // 4. anything not mentioned yet
    for def in REGISTRY {
        push(def.id, &mut out);
    }
    out
}








