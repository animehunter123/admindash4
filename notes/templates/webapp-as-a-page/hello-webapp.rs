//! Minimal webapp-as-a-page template (v0.0.28 refactor).
//!
//! A tiny "Hello" page: one handler + one API fragment. Copy this file
//! to `backend/src/apps/<your-app>/mod.rs`, rename `hello` /
//! `HelloWebapp` / `/hello-webapp` to your page, and wire the five
//! registration spots (marked 1–5 below — see notes/WEBAPP-AS-A-PAGE.md).
//! Nothing else in the dashboard changes.
//!
//! The five spots:
//!   1. Handler — this file (`backend/src/apps/<your-app>/mod.rs`).
//!   2. Route — `backend/src/main.rs`, `router()`.
//!   3. Apps row — the `apps` array in the data file / seed.
//!   4. Icon — `backend/src/layout.rs`, `app_icon(id)`.
//!   5. Frontend entry — `frontend/build.mjs`, ONLY if the page ships
//!      its own TypeScript (`frontend/src/apps/<your-app>.ts`).
//!      This template has none: htmx + the shell cover it.

use axum::{extract::{Form, State}, response::{IntoResponse, Response}};
use maud::{Markup, html};
use serde::Deserialize;

use crate::{AppState, auth::Viewer, layout::{self, Shell}, pages::section_hidden};

/// 1. Handler — GET /hello-webapp. Logged-in only (the gate first,
/// render second: `section_hidden` is the shared 404 helper in
/// `pages.rs` — it names Manage so an admin can flip the page on).
pub async fn hello_webapp_page(State(st): State<AppState>, v: Viewer) -> Response {
    if !v.logged_in() {
        return section_hidden("Hello Webapp");
    }
    layout::shell(
        &st,
        &v,
        Shell { title: "Hello Webapp", current: "/hello-webapp",
                search_index: None, async_css: true },
        html! {
            main.wide {
                h1 { "Hello Webapp" }
                p.muted { "Your page content goes here." }
                // The form posts with htmx; the API fragment below
                // swaps into #hello-result. No page reload, no TypeScript.
                form hx-post="/hello-webapp/api/hello" hx-target="#hello-result" hx-swap="innerHTML" {
                    label { "Your name " input name="name" required maxlength="100" placeholder="Lock" autocomplete="off"; }
                    div.actions { button.btn.primary type="submit" { "Say hello" } }
                }
                div #hello-result {}
            }
        },
    )
    .into_response()
}

#[derive(Deserialize)]
pub struct HelloForm {
    name: String,
}

/// 1. API fragment — POST /hello-webapp/api/hello. Logged-in only;
/// answers with just the fragment's markup, not a whole page.
pub async fn hello_webapp_check(
    State(_st): State<AppState>,
    v: Viewer,
    Form(f): Form<HelloForm>,
) -> Markup {
    if !v.logged_in() {
        return html! { p.err { "Log in to say hello." } };
    }
    let name = f.name.trim();
    html! { p { "Hello, " strong { (name) } "!" } }
}

// 2. Route — in `backend/src/main.rs`, `router()`, next to the other
//    page routes:
//      .route("/hello-webapp", get(apps::hello::hello_webapp_page))
//      .route("/hello-webapp/api/hello", post(apps::hello::hello_webapp_check))
//    (and `pub mod hello;` is not needed — the folder is declared in
//    `backend/src/apps/mod.rs`.)
//
// 3. Apps row — one row in the `apps` array (data file or seed):
//      { "id": "hello-webapp", "name": "Hello Webapp",
//        "route": "/hello-webapp",
//        "visibility": { "homepage": false, "navbar_anon": false,
//                        "navbar_logged_in": true }, "order": 9 }
//
// 4. Icon — one match arm in `backend/src/layout.rs`, `app_icon(id)`:
//      "hello-webapp" => "smile",
//
// 5. Frontend entry — only if the page ships its own TypeScript:
//    `frontend/src/apps/hello-webapp.ts` + one line in
//    `frontend/build.mjs` (`hello: "src/apps/hello-webapp.ts"`).
//    This template needs none.

#[cfg(test)]
mod tests {
    // Test the fragment at handler level, like the dns-dhcp-cleaner
    // tests in `backend/src/apps/dnsdhcp/mod.rs`: build an AppState
    // from a temp dir (`AppState::open`), call the handler with a
    // logged-in `Viewer`, and assert on the status + body. The
    // fragment itself needs no server.
}
