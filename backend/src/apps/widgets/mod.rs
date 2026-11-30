//! Widgets: user supplied HTML + CSS + JS, rendered inside a sandboxed <iframe srcdoc>.
//!
//! This is the deliberately "unsafe" feature: widget authors can run any JavaScript, but it
//! runs in an opaque origin (`sandbox="allow-scripts"` WITHOUT allow-same-origin), so it
//! cannot touch the homepage's DOM, cookies or storage, and a broken widget cannot break the page.
//!
//! Widgets can call `/api/widget/*` (CORS enabled, see `api_router`). Relative URLs work inside
//! srcdoc iframes because they resolve against the parent page.
use axum::{
    Form, Json, Router,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
};
use chrono::Utc;
use maud::{Markup, html};
use serde::Deserialize;
use serde_json::json;
use tower_http::cors::CorsLayer;

use crate::layout::icon;
use crate::{
    AppState,
    auth::Viewer,
    error::AppError,
    model::{
        ALERT001_ID, ALERT001_NEW_HTML, ALERT001_NEW_JS, ALERT001_OLD_HTML, ALERT001_TITLE,
        ALERT001_V1_HTML, ALERT001_V1_JS, ASYNC001_CSS, ASYNC001_HEIGHT, ASYNC001_HTML,
        ASYNC001_ID, ASYNC001_JS, ASYNC001_TITLE, CLOCK001_ID, CLOCK001_NEW_CSS,
        CLOCK001_NEW_HTML, CLOCK001_NEW_JS, CLOCK001_OLD_CSS, CLOCK001_OLD_HTML,
        CLOCK001_OLD_JS, CLOCK001_TITLE, Widget, WidgetCommand, WidgetHistoryEntry,
        WidgetsFile, new_id,
    },
};




// Widget seed constants (ALERT001_*, CLOCK001_*, ASYNC001_*) now live in
// crate::model (v0.0.28 refactor) — imported at the top of this file.


/// True when `js` is nothing but an alert call (an optional trailing
/// semicolon aside) — the shape an older hand-edit of alert001
/// would have in the `js` field.
fn is_alert_only_js(js: &str) -> bool {
    let t = js.trim();
    let t = t.strip_suffix(';').unwrap_or(t).trim();
    t.starts_with("alert(") && t.ends_with(')') && !t.contains("console.log")
}

/// Rewrite the old alert-only `alert001` in place. Returns true
/// when it changed something. v0.0.13: the v0.0.3 one-button shape
/// (ALERT001_V1_*) upgrades to the three-button shape too — the
/// "already new" test is now "has the v2 wiring" (`dataset.n`).
pub fn migrate_alert001(file: &mut WidgetsFile) -> bool {
    let mut changed = false;
    for w in file.widgets.iter_mut() {
        if w.id != "alert001" {
            continue;
        }
        // Already v2 (three buttons): leave it alone.
        if w.js.contains("dataset.n") {
            continue;
        }
        let old_shape =
            w.html == ALERT001_OLD_HTML && (w.js.trim().is_empty() || is_alert_only_js(&w.js));
        let v1_shape = w.html == ALERT001_V1_HTML && w.js == ALERT001_V1_JS;
        if old_shape || v1_shape {
            w.html = ALERT001_NEW_HTML.to_string();
            w.js = ALERT001_NEW_JS.to_string();
            changed = true;
        }
    }
    changed
}


/// Rewrite the shipped `clock001` in place when it still carries
/// the exact old seed code (a hand-edited clock001 is left
/// alone). Returns true when it changed something.
pub fn migrate_clock001(file: &mut WidgetsFile) -> bool {
    let mut changed = false;
    for w in file.widgets.iter_mut() {
        if w.id != "clock001" {
            continue;
        }
        if w.html == CLOCK001_OLD_HTML && w.css == CLOCK001_OLD_CSS && w.js == CLOCK001_OLD_JS {
            w.html = CLOCK001_NEW_HTML.to_string();
            w.css = CLOCK001_NEW_CSS.to_string();
            w.js = CLOCK001_NEW_JS.to_string();
            changed = true;
        }
    }
    changed
}


/// A copy of the widgets file with migrate_alert001 applied.
/// Read paths render from this copy (see the wiring note above).
fn migrated_widgets(st: &AppState) -> WidgetsFile {
    let mut file = (*st.widgets.get()).clone();
    migrate_alert001(&mut file);
    migrate_clock001(&mut file);
    file
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/panels/widgets", get(panel))
        .route("/panels/widgets/new", get(new_form))
        .route("/panels/widgets/{id}/edit", get(edit_form))
        .route("/panels/widgets", axum::routing::post(create))
        .route("/panels/widgets/{id}", post(update).delete(remove_widget))
        .route("/panels/widgets/{id}/launch", get(launch))
        .route("/panels/widgets/history", get(history_fragment))
        .route("/api/widgets/{id}/history", post(record_widget_history))
        .route("/panels/widgets/{id}/toggle", post(toggle_enabled))
        // v0.0.23: drag-and-drop reorder (the grip on each row).
        .route("/panels/widgets/{id}/move", post(move_widget))
        // v0.0.24: board parity — pin to top / protect.
        .route("/panels/widgets/{id}/pin", post(toggle_pin))
        .route("/panels/widgets/{id}/protect", post(toggle_protect))
        .route("/panels/widgets/{id}/clone", post(clone_widget))
        .route("/panels/widgets/command-row", get(command_row))
        .route("/panels/navjs/{id}/launch", get(navjs_launch))
        .merge(api_router())
}

/// Endpoints that widgets may call from their opaque origin.
fn api_router() -> Router<AppState> {
    Router::new()
        .route(
            "/api/widget/time",
            get(|| async { Json(json!({ "time": chrono::Utc::now().to_rfc3339() })) }),
        )
        .route(
            "/api/widget/echo",
            post(|body: String| async move { Json(json!({ "echo": body })) }),
        )
        .layer(CorsLayer::permissive())
}

/// Console capture (v3.11 §2): the widget iframe is sandboxed
/// (opaque origin), so the page cannot read its `console` directly.
/// This shim runs FIRST (in <head>, before the widget's own script),
/// wraps console.log/info/warn/error, and postMessages every call
/// to the parent — the workbench modal in app.ts listens for them
/// and prints them in its console panel. It still calls the original
/// method too, so the browser devtools console keeps working. A
/// widget could fake a console line by postMessaging the same shape
/// itself — but the widget author is the user, so there is nothing
/// to gain; the shape (type + widget id) is only a filter, not a
/// security boundary. The same shim is rebuilt client-side by
/// app.ts `buildWidgetSrcdoc` when Run is pressed — keep the two in
/// sync (same message shape, same levels).
const CONSOLE_SHIM: &str = r#"<script>(function(){var send=function(l,a){try{parent.postMessage({type:"eu-widget-console",id:"__WIDGET_ID__",level:l,args:Array.prototype.map.call(a,function(x){try{return typeof x==="object"?JSON.stringify(x):String(x)}catch(e){return String(x)}})},"*")}catch(e){}};["log","info","warn","error"].forEach(function(l){var o=console[l].bind(console);console[l]=function(){send(l,arguments);o.apply(console,arguments)}});window.addEventListener("error",function(e){send("error",[e.message+" ("+(e.filename||"")+":"+(e.lineno||"")+")"])})})();</script>"#;

/// The iframe document for a widget: its HTML + CSS + the JavaScript
/// to run (`js` — the main script, or one command's script when a
/// command is being launched). The console shim is always included,
/// so any parent that listens (the workbench modal) gets the output.
fn srcdoc(w: &Widget, js: &str) -> String {
    let shim = CONSOLE_SHIM.replace("__WIDGET_ID__", &w.id);
    let script = if js.trim().is_empty() {
        String::new()
    } else {
        format!("<script>{}</script>", js)
    };
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"color-scheme\" content=\"light dark\">\
         <style>body{{font-family:system-ui,sans-serif;margin:10px}}{}</style>{}</head><body>{}{}</body></html>",
        w.css, shim, w.html, script
    )
}

fn can_manage(v: &Viewer, w: &Widget) -> bool {
    // v0.0.24: protection is absolute for non-admins (board parity).
    if w.protected {
        return v.is_admin();
    }
    v.is_admin() || (v.can_edit() && v.name() == Some(w.owner.as_str()))
}

/// Whether this viewer can see and launch a widget. Disabled widgets
/// are admin-visible only; login-only widgets require a session.
pub fn visible_to(w: &Widget, v: &Viewer) -> bool {
    // Admins can inspect and run disabled widgets; everyone else sees
    // only enabled widgets, and login-only widgets still require a session.
    (w.enabled || v.is_admin()) && (!w.login_only || v.logged_in())
}

/// Widgets exist but none is visible to this viewer — the home page
/// drops the Widgets section entirely then.
pub fn all_hidden(st: &AppState, v: &Viewer) -> bool {
    let file = migrated_widgets(st);
    !file.widgets.is_empty() && !file.widgets.iter().any(|w| visible_to(w, v))
}

/// Widget ids hidden from this viewer; the search index and navbar
/// use this set so hidden widgets cannot be discovered or launched.
pub fn disabled_ids(st: &AppState, v: &Viewer) -> std::collections::HashSet<String> {
    if !v.is_admin() {
        return std::collections::HashSet::new();
    }
    migrated_widgets(st)
        .widgets
        .iter()
        .filter(|w| !w.enabled)
        .map(|w| w.id.clone())
        .collect()
}

pub fn hidden_ids(st: &AppState, v: &Viewer) -> std::collections::HashSet<String> {
    if v.is_admin() {
        return std::collections::HashSet::new();
    }
    migrated_widgets(st)
        .widgets
        .iter()
        .filter(|w| !w.enabled || (w.login_only && !v.logged_in()))
        .map(|w| w.id.clone())
        .collect()
}

/// v0.0.30 — "New widget from template". The three templates ARE
/// the three widgets the app already ships, built from the SAME
/// seed constants in `crate::model` that the seed file and the
/// migrate_alert001 / migrate_clock001 rewrites use — never a
/// second copy of the code, so a template cannot drift from the
/// shipped widget. The picker (render_panel / panel below) opens
/// the ordinary "New widget" form pre-filled from the chosen
/// template; the admin edits it first and saves it like any new
/// widget (same flow as "+New widget", same endpoint).
pub struct WidgetTemplate {
    pub id: &'static str,
    pub title: &'static str,
    pub html: &'static str,
    pub css: &'static str,
    pub js: &'static str,
    pub height: u32,
}

pub fn widget_templates() -> [WidgetTemplate; 3] {
    [
        WidgetTemplate {
            id: CLOCK001_ID,
            title: CLOCK001_TITLE,
            html: CLOCK001_NEW_HTML,
            css: CLOCK001_NEW_CSS,
            js: CLOCK001_NEW_JS,
            height: 130,
        },
        WidgetTemplate {
            id: ALERT001_ID,
            title: ALERT001_TITLE,
            html: ALERT001_NEW_HTML,
            css: "",
            js: ALERT001_NEW_JS,
            height: 80,
        },
        WidgetTemplate {
            id: ASYNC001_ID,
            title: ASYNC001_TITLE,
            html: ASYNC001_HTML,
            css: ASYNC001_CSS,
            js: ASYNC001_JS,
            height: ASYNC001_HEIGHT,
        },
    ]
}

pub fn widget_template(id: &str) -> Option<WidgetTemplate> {
    widget_templates().into_iter().find(|t| t.id == id)
}

/// The two "new widget" buttons in the Widgets panel head: the
/// plain "+New widget" and the template picker next to it. The
/// picker is a plain <details> — no JavaScript, no app.ts edit:
/// each template is an hx-get for the pre-filled new form into
/// #widget-form, exactly like "+New widget" itself.
fn new_widget_buttons() -> Markup {
    html! {
        button.btn.primary.small hx-get="/panels/widgets/new" hx-target="#widget-form" { "＋ New widget" }
        details.widget-template-picker {
            summary.btn.small { "＋ New widget from template" }
            div.stack.widget-template-list {
                @for t in widget_templates() {
                    button.btn.small type="button"
                        hx-get=(format!("/panels/widgets/new?template={}", t.id))
                        hx-target="#widget-form"
                        title=(format!("Start a new widget from the “{}” example", t.title)) { (t.title) }
                }
            }
        }
    }
}

/// The widgets LIST (v3.11 §2): the panel is a list now, like the
/// message board — one row per widget, no iframes on the page. An
/// iframe per widget made the home page heavy (each one boots a
/// document) and you could not tell what a widget did without
/// scrolling it. A row shows the name, a one-line preview of the
/// JavaScript, and a button per command (or a single Launch button
/// when the widget has no commands). Clicking the launcher opens
/// the workbench modal
/// (launch, below) with the code, the rendered frame and the
/// console output. Running is a separate, explicit sandbox action. Edit / Clone / Delete are for managers only.
fn list_markup(file: &WidgetsFile, v: &Viewer) -> Markup {
    // Disabled widgets remain visible to admins, who can toggle them
    // back on; other viewers get only enabled widgets.
    // v0.0.24: pinned widgets float to the top (stable — file order
    // inside each group), like the board's resolve_view.
    let mut visible: Vec<&Widget> = file.widgets.iter().filter(|w| visible_to(w, v)).collect();
    visible.sort_by_key(|w| !w.pinned);
    html! {
        @if visible.is_empty() { p.muted { "No widgets yet." } }
        ul.widget-list {
            @for w in visible {
                // v0.0.30 §protected-delete: data-protected="1" is
                // what the delete button's hx-on--confirm handler
                // reads (via its row) to decide whether the widget
                // gets the second, protection-specific confirm.
                li.widget-row data-widget-row=(w.id) data-pinned=(if w.pinned { "1" } else { "0" }) data-protected=[w.protected.then_some("1")] {
                    // v0.0.23: drag grip — app.ts makes the row
                    // draggable from here (the board's pattern) and
                    // posts the new order to /panels/widgets/{id}/move.
                    // v0.0.24: managers only (a protected widget's
                    // grip answers to admins, via can_manage).
                    @if can_manage(v, w) {
                        span.widget-drag title="Drag to re-order" { (crate::layout::icon("grip-vertical")) }
                    }
                    div.widget-main {
                        strong.widget-name { (w.title) }
                        // One-line preview of the JavaScript that will
                        // run — the main script, or the first command's.
                        @let preview = if w.commands.is_empty() { w.js.clone() } else { w.commands[0].js.clone() };
                        @let first = preview.lines().find(|l| !l.trim().is_empty()).unwrap_or("").trim();
                        @if !first.is_empty() {
                            code.widget-preview title=(first) {
                                @if first.chars().count() > 80 { (first.chars().take(80).collect::<String>()) "…" } @else { (first) }
                            }
                        }
                        span.muted {
                            @if w.commands.is_empty() { "JavaScript" } @else { (w.commands.len()) @if w.commands.len() == 1 { " command" } @else { " commands" } }
                            " · by " (w.owner)
                            @if w.pinned { " · " span title="Pinned to the top" { "📌 Pinned" } }
                            @if w.protected && v.is_admin() { " · " span title="Protected — only admins can edit or delete this widget" { (icon("lock")) } }
                            @if w.login_only { " · " span title="This widget only shows when logged in" { (icon("lock")) } }
                            @if !w.enabled { " · " span.chip.off { "Disabled" } }
                        }
                    }
                    span.actions {
                        @if v.is_admin() {
                            form.inline hx-post=(format!("/panels/widgets/{}/toggle", w.id)) hx-target="#widget-list" hx-swap="innerHTML" {
                                button.btn.small type="submit" title=(if w.enabled { "Disable this widget for visitors" } else { "Enable this widget for visitors" }) {
                                    @if w.enabled { {(icon("pause"))} " Disable" } @else { {(icon("play"))} " Enable" }
                                }
                            }
                        }
                        @if w.commands.is_empty() {
                            button.btn.small.primary type="button" data-widget-launch=(w.id)
                                title=(format!("Open “{}” in the workbench", w.title)) { {(icon("play"))} " Open Widget Launcher" }
                        } @else {
                            @for (i, c) in w.commands.iter().enumerate() {
                                button.btn.small.primary type="button" data-widget-launch=(w.id) data-widget-command=(i)
                                    title=(format!("Run “{}” — {}", c.label, w.title)) {
                                    @if c.label.trim().is_empty() { "Run " (i + 1) } @else { (c.label) }
                                }
                            }
                        }
                        @if can_manage(v, w) {
                            // v0.0.24: Pin to top (board parity).
                            form.inline hx-post=(format!("/panels/widgets/{}/pin", w.id)) hx-target="#widget-list" hx-swap="innerHTML" {
                                button.btn.small type="submit" aria-pressed=(w.pinned)
                                    title=(if w.pinned { "Unpin this widget" } else { "Pin this widget to the top" }) {
                                    @if w.pinned { "📌 Pinned" } @else { "📌 Pin" }
                                }
                            }
                            button.btn.small type="button" hx-get=(format!("/panels/widgets/{}/edit", w.id)) hx-target="#widget-form" {(icon("pencil"))}
                            // Clone asks first, like the board's
                            // (v0.0.24): the same EUConfirm gate the
                            // Delete button below uses.
                            button.btn.small type="button" hx-post=(format!("/panels/widgets/{}/clone", w.id))
                                hx-on--confirm="event.preventDefault(); var c=window.EUConfirm; if(c){c('Clone widget?','Clone this widget? A copy will be added to the list.').then(function(ok){if(ok)event.detail.issueRequest();});}else{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}"
                                hx-target="#widget-list" hx-swap="innerHTML" title="Clone this widget" {(icon("copy"))}
                            @if v.is_admin() {
                                // v0.0.24: Protect (board parity) —
                                // while protected, only admins can
                                // edit, clone, pin, move or delete
                                // this widget.
                                form.inline hx-post=(format!("/panels/widgets/{}/protect", w.id)) hx-target="#widget-list" hx-swap="innerHTML" {
                                    button.btn.small type="submit" aria-pressed=(w.protected)
                                        title=(if w.protected { "Unprotect this widget" } else { "Protect this widget (only admins can then edit/delete it)" }) {
                                        @if w.protected { (icon("lock")) } @else { (icon("lock-open")) }
                                    }
                                }
                            }
                            // No native dialog: htmx fires its confirm
                            // event first, so this asks the shared
                            // promise-based modal (window.EUConfirm,
                            // built by the shell in app.ts) and only
                            // issues the DELETE when it resolves true —
                            // the same pattern as the bookmark delete
                            // in bookmarks.rs.
                            // v0.0.30 §protected-delete: the ask is
                            // the shared two-step Ad4ConfirmDelete
                            // (app.ts) — the normal "Delete widget?"
                            // first, then, when this row carries
                            // data-protected="1", a second modal
                            // naming the widget and saying it was
                            // protected. The name + flag are read off
                            // the row at click time (event.detail.elt
                            // is the button htmx is confirming for),
                            // so no title ever has to be escaped
                            // into this inline handler. When
                            // Ad4ConfirmDelete is missing (app.js
                            // half-loaded) it falls back to the old
                            // single EUConfirm, exactly as before.
                            button.btn.small.danger hx-delete=(format!("/panels/widgets/{}", w.id))
                                hx-on--confirm="event.preventDefault(); var h=window.Ad4ConfirmDelete; var row=(event.detail.elt||event.target).closest('li[data-widget-row]'); var n=row?row.querySelector('.widget-name'):null; var name=n&&n.textContent?n.textContent.trim():'this widget'; var prot=row&&row.dataset.protected==='1'; if(h){h('widget',name,prot,'Delete widget?','Delete this widget?').then(function(ok){if(ok)event.detail.issueRequest();});}else{var c=window.EUConfirm; if(c){c('Delete widget?','Delete this widget?').then(function(ok){if(ok)event.detail.issueRequest();});}else{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}}"
                                hx-target="#widget-list" hx-swap="innerHTML" {(icon("x"))}
                        }
                    }
                }
            }
        }
    }
}

/// The panel the home page renders INLINE (v3.11 §1): the Widgets
/// section is back on the home page. It was removed in the Round 2
/// redesign, which left the Manage "Page sections" Widgets toggle
/// flipping a flag (`widgets_hidden`) that only hid widget-launching
/// nav items — so hiding then showing Widgets changed nothing
/// visible, and the section looked like it had disappeared. Now the
/// Widgets app's `homepage` visibility flag hides/shows this panel
/// (v0.0.5 — see panels::enabled), like board and links.
pub fn render_panel(st: &AppState, v: &Viewer) -> Markup {
    html! {
        div.panel-head {
            h2 { "Widgets" }
            @if v.can_edit() {
                (new_widget_buttons())
            }
        }
        div id="widget-form" {}
        div id="widget-list" { (list_markup(&migrated_widgets(&st), &v)) }
    }
}

/// The widget WORKBENCH (v3.11 §2) — GET /panels/widgets/{id}/launch.
/// The fragment `launchWidget` (app.ts) puts into `#widget-modal-body`.
/// Any visitor may launch a widget that is already linked from the
/// navbar/cards (the widget itself is public content, like a link);
/// creating or editing widgets still needs an editor.
///
/// One modal, three panes:
///   * the CODE — HTML, CSS and JavaScript in editable, syntax
///     highlighted fields (the overlay textarea + <pre> pattern;
///     app.ts `initWidgetWorkbench` wires the highlighting). `?command=N`
///     selects which command's JavaScript is in the JS field — the
///     widget's main script otherwise. The fields are the editing
///     surface; Save reads them and POSTs to the update endpoint.
///   * the PREVIEW — the same sandboxed iframe the old launch used,
///     now with the console-capture shim (srcdoc) so its output
///     reaches the console pane. Run rebuilds it from the fields.
///   * the CONSOLE — console.log/info/warn/error (and uncaught
///     errors) from the iframe, via postMessage. The iframe is
///     sandboxed, so the page cannot read its console any other way.
#[derive(Deserialize, Default)]
struct LaunchQuery {
    command: Option<usize>,
}

async fn launch(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<LaunchQuery>,
) -> Result<Markup, AppError> {
    let file = migrated_widgets(&st);
    let w = file
        .widgets
        .iter()
        .find(|w| w.id == id)
        .ok_or_else(|| AppError::not_found("widget not found"))?;
    // v0.0.16: a login-only widget does not exist for anonymous
    // visitors — 404, the same as a wrong id.
    if !visible_to(w, &v) {
        return Err(AppError::not_found("widget not found"));
    }
    // v0.0.13 §4b: the workbench is READ-ONLY for anyone who
    // cannot manage this widget — above all for logged-out
    // visitors. They still SEE the HTML/CSS/JavaScript (that is
    // the point of the examples) and can Run the widget, but the
    // fields are readonly, the title/height inputs are disabled
    // and there is no Save button. (The update endpoint already
    // refused them; now the UI stops pretending otherwise.)
    let editable = can_manage(&v, w);
    let cmd = q.command.and_then(|i| w.commands.get(i));
    let (active_js, active_label): (&str, String) = match cmd {
        Some(c) => (
            c.js.as_str(),
            if c.label.trim().is_empty() {
                "JavaScript".to_string()
            } else {
                c.label.clone()
            },
        ),
        None => (w.js.as_str(), "JavaScript".to_string()),
    };
    // The modal preview is at least 300px tall, so the widget is
    // actually usable in the workbench even when its saved height is small.
    let height = w.height.max(300);
    let commands_json = serde_json::to_string(&w.commands).unwrap_or_else(|_| "[]".to_string());
    let cmd_idx = q.command.and_then(|i| {
        if w.commands.get(i).is_some() {
            Some(i)
        } else {
            None
        }
    });
    let history_entry = WidgetHistoryEntry {
        timestamp: Utc::now().to_rfc3339(),
        widget_id: w.id.clone(),
        widget_title: w.title.clone(),
        username: v.name().map(str::to_string),
        event: "launch".into(),
        command: if cmd_idx.is_some() {
            active_label.clone()
        } else {
            "Main widget".into()
        },
        level: String::new(),
        message: "Opened widget workbench".into(),
    };
    // v0.0.28: the CHEAP write path (store.rs `update_cheap`) —
    // a launch must not create a full-system backup folder.
    if let Err(e) = st.widget_history.update_cheap(|h| {
        h.insert(0, history_entry);
        Ok(())
    }) {
        eprintln!("warning: widget launch history write failed: {e:#}");
    }
    Ok(html! {
        div.widget-workbench data-wb-id=(w.id) data-widget-command=(cmd_idx.map(|i| i.to_string()).unwrap_or_default())
            data-commands=(commands_json) data-main-js=(w.js) {
            h2 { (w.title) @if cmd.is_some() { " — " (active_label) } }
            p.muted {
                "Runs sandboxed — its JavaScript cannot touch this page, your cookies or your storage. "
                @if editable {
                    "Edit the code, press Render to preview it, Save to keep it. "
                    "Closing with unsaved edits asks first, like every other dialog."
                } @else if v.logged_in() {
                    "You are viewing it read-only — log in as its owner or an admin to edit and save."
                } @else {
                    "You are viewing it read-only — log in as its owner or an admin to edit, save, and run it."
                }
            }
            // v0.0.27 §15 — Preview + Console are FIRST, in both
            // cases, and they are ALL a logged-out visitor sees:
            // the code editors and the toolbar (Render / Save /
            // height / title) only render when logged in. The
            // preview still renders from the server-built srcdoc
            // and the console still receives the iframe's output,
            // so a visitor can watch the widget run — they just
            // cannot see or change its code. initWidgetWorkbench
            // (app.ts) queries every control with `?.`, so a
            // missing Run/Save/editors degrades instead of
            // throwing; the alert shim (buildWidgetSrcdoc) is only
            // reached from Run / live typing, which do not exist
            // for a logged-out visitor, so its allowModals split
            // is untouched.
            div.widget-preview {
                div.widget-preview-head { strong { "Preview" } span.muted { " — the widget, running in a sandboxed frame" } }
                iframe.widget-frame sandbox="allow-scripts allow-modals allow-forms allow-popups allow-downloads" loading="lazy"
                    srcdoc=(srcdoc(w, active_js)) style=(format!("height:{}px", height)) title=(w.title) {}
            }
            div.widget-console {
                div.widget-console-head {
                    strong { "Console" }
                    span.muted { " — console.log / warn / error from the widget" }
                    button.btn.small type="button" data-widget-clear-console { "Clear" }
                }
                pre.widget-console-log aria-live="polite" { "Console output will appear here" @if v.logged_in() { " — press Render, then use the widget." } @else { " — use the widget." } }
            }
            @if v.logged_in() {
                div.workbench-toolbar {
                    button.btn.primary type="button" data-widget-run title="Render the current HTML, CSS and JavaScript in the sandbox iframe" { {(icon("play"))} "Render view in sandbox iframe…" }
                    @if editable {
                        button.btn type="button" data-widget-save title="Save this widget (title, HTML, CSS, JavaScript, height)" { "Save widget" }
                    }
                    label.workbench-height { "Height (px)" input type="number" name="height" min="60" max="1200" value=(w.height) disabled[!editable]; }
                    label.workbench-title { "Title" input name="title" required maxlength="200" value=(w.title) disabled[!editable]; }
                }
                div.code-editors {
                    (code_editor("HTML", "html", &w.html, !editable))
                    (code_editor("CSS", "css", &w.css, !editable))
                    (code_editor(&active_label, "js", active_js, !editable))
                }
            }
        }
    })
}

#[derive(Deserialize)]
struct WidgetHistoryInput {
    #[serde(default)]
    event: String,
    #[serde(default)]
    level: String,
    #[serde(default)]
    message: String,
    #[serde(default)]
    command: String,
}

/// Persist a Run action or one console line emitted by the sandboxed
/// workbench iframe. The widget must be visible to this viewer; output
/// is capped before writing so a runaway console loop cannot grow the
/// log without bound.
async fn record_widget_history(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Json(input): Json<WidgetHistoryInput>,
) -> Result<StatusCode, AppError> {
    let file = migrated_widgets(&st);
    let w = file
        .widgets
        .iter()
        .find(|w| w.id == id)
        .ok_or_else(|| AppError::not_found("widget not found"))?;
    if !visible_to(w, &v) {
        return Err(AppError::not_found("widget not found"));
    }
    let level = match input.level.as_str() {
        "info" | "warn" | "error" => input.level.as_str(),
        _ => "log",
    };
    let message: String = input.message.chars().take(2000).collect();
    let entry = WidgetHistoryEntry {
        timestamp: Utc::now().to_rfc3339(),
        widget_id: w.id.clone(),
        widget_title: w.title.clone(),
        username: v.name().map(str::to_string),
        event: if input.event == "run" {
            "run".into()
        } else {
            "console".into()
        },
        command: input.command.chars().take(120).collect(),
        level: if input.event == "run" {
            String::new()
        } else {
            level.into()
        },
        message,
    };
    // v0.0.28: the CHEAP write path — a console line must not
    // create a full-system backup folder (see store.rs).
    st.widget_history.update_cheap(|h| {
        h.insert(0, entry);
        Ok(())
    }).map_err(|e| {
        eprintln!("warning: widget console history write failed: {e:#}");
        AppError(
            StatusCode::INTERNAL_SERVER_ERROR,
            "could not save widget history".into(),
        )
    })?;
    Ok(StatusCode::NO_CONTENT)
}

/// GET /panels/widgets/history — the "Recent widget activity"
/// fragment (v0.0.30 §2). The home page and /widgets both render
/// this list server-side at page load (`render_history_panel`,
/// below), and a launch used to leave it stale until F5 because
/// nothing re-fetched it. The client (`refreshHomeWidgetActivity`
/// in app.ts) re-fetches just this fragment after a launch and
/// when the workbench closes, and swaps it in place — the same
/// re-fetch-a-fragment pattern the board and the widget list
/// already use, and no new SSE hub: CopyPasta's is per-app and
/// does not fit here. Admin-only, like the panel itself:
/// `render_history_panel` returns empty markup for anyone else,
/// so a non-admin fetch swaps nothing in.
async fn history_fragment(State(st): State<AppState>, v: Viewer) -> Markup {
    render_history_panel(&st, &v)
}

/// Admin-only history view, embedded at the bottom of the Widgets page.
pub fn render_history_panel(st: &AppState, v: &Viewer) -> Markup {
    if !v.is_admin() {
        return html! {};
    }
    let entries: Vec<WidgetHistoryEntry> =
        st.widget_history.get().iter().take(100).cloned().collect();
    html! {
        details.widget-history {
            summary { "Recent widget activity (last 100 events)" }
            @if entries.is_empty() {
                p.muted { "No widget launches or console output have been recorded yet." }
            } @else {
                div.table-wrap {
                    table.history {
                        thead { tr { th { "Time (UTC)" } th { "User" } th { "Widget / button" } th { "Event / output" } } }
                        tbody {
                            @for entry in entries {
                                tr class=(if entry.event == "console" { format!("widget-log-{}", entry.level) } else { "widget-log-launch".into() }) {
                                    td { (entry.timestamp.replace('T', " ")) }
                                    td { (entry.username.as_deref().unwrap_or("Anonymous")) }
                                    td { (entry.widget_title) " " code { (entry.widget_id) } @if !entry.command.is_empty() { p.muted { (entry.command) } } }
                                    td {
                                        @if entry.event == "launch" || entry.event == "run" { span.chip { (entry.event.to_uppercase()) } " " (entry.message) }
                                        @else { span.chip { (entry.level.to_uppercase()) } " " code { (entry.message) } }
                                    }
                                }
                            }
                        }
                    }
                }
                p.muted { "History is capped at 500 events and lives in data/admindash4.json, so it is included in every system backup automatically." }
            }
        }
    }
}

/// One syntax-highlighted code field (v3.11 §2/§4): the overlay
/// pattern. A <pre> shows the highlighted code and a <textarea> sits
/// on top of it with transparent text — you see the colours, you type
/// in the textarea, and the caret is visible. Both share the same
/// font, padding and line-height, so the highlight never drifts from
/// the text. The <pre> is prefilled with the escaped code, so the
/// field is readable even before the client highlights it; app.ts
/// re-highlights on every keystroke and keeps the two scrolled
/// together. The textarea carries the field name, so the form (and
/// the Save handler) reads the code from it.
fn code_editor(label: &str, lang: &str, code: &str, readonly: bool) -> Markup {
    html! {
        div.code-field {
            label.code-label { (label) @if readonly { span.muted { " (read-only)" } } }
            div.code-editor data-lang=(lang) {
                pre.code-highlight aria-hidden="true" { code { (code) } }
                textarea.code-input name=(lang) spellcheck="false" readonly[readonly] { (code) }
            }
        }
    }
}

fn navjs_srcdoc(n: &crate::model::Node) -> String {
    let script = if n.js.trim().is_empty() {
        String::new()
    } else {
        format!("<script>{}</script>", n.js)
    };
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"color-scheme\" content=\"light dark\">\
         <style>body{{font-family:system-ui,sans-serif;margin:10px}}{}</style></head><body>{}{}</body></html>",
        n.css, n.html, script
    )
}

/// GET /panels/navjs/{id}/launch — the fragment for a "navitemjs"
/// modal: the node's own HTML/CSS/JS in an iframe.
///
/// ⚠️ DELIBERATELY UNSANDBOXED, as requested: this iframe has NO
/// `sandbox` attribute, so its JavaScript runs with the dashboard's
/// origin — it can fetch, post, and reach the page and its cookies,
/// exactly like code pasted into the page itself. Only editors can
/// create a navitemjs (the tree editor checks `can_edit()`), and the
/// modal says so. Never paste code you have not read.
async fn navjs_launch(
    State(st): State<AppState>,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    // v0.0.14: a navitemjs can live in either tree now — look in
    // the Bookmarks tree first, then the Administrative tree.
    let tree = st.tree.get();
    let admin_tree = st.admin_tree.get();
    let n = crate::model::find(&tree.nodes, &id)
        .or_else(|| crate::model::find(&admin_tree.nodes, &id))
        .ok_or_else(|| AppError::not_found("nav item not found"))?;
    if n.kind != crate::model::NodeKind::Js {
        return Err(AppError::bad("That nav item is not a JavaScript item."));
    }
    Ok(html! {
        h2.modal-title { (n.title) }
        p.banner { "⚠️ This JavaScript item runs UNSANDBOXED in this modal — its code can fetch, post and touch this page. Only run code you trust." }
        iframe loading="lazy" srcdoc=(navjs_srcdoc(n))
            style="height:420px" title=(n.title) {}
    })
}

async fn panel(State(st): State<AppState>, v: Viewer) -> Markup {
    html! {
        div.panel-head {
            h2 { "Widgets" }
            @if v.can_edit() {
                (new_widget_buttons())
            }
        }
        div id="widget-form" {}
        div id="widget-list" { (list_markup(&migrated_widgets(&st), &v)) }
    }
}

fn form_markup(w: Option<&Widget>, prefill: Option<&Widget>) -> Markup {
    let action = match w {
        Some(w) => format!("/panels/widgets/{}", w.id),
        None => "/panels/widgets".to_string(),
    };
    // Values come from the widget being edited, else from a
    // template prefill (v0.0.30), else empty — the action stays
    // the create endpoint unless `w` is set, so a pre-filled
    // form still CREATES a new widget on save.
    let g = |f: fn(&Widget) -> &str| w.map(f).or_else(|| prefill.map(f)).unwrap_or("");
    html! {
        form.stack.composer hx-post=(action) hx-target="#widget-list" hx-swap="innerHTML" {
            // v0.0.33 autofocus sweep: Title carries `autofocus` so
            // the #widget-form focus in app.ts (htmx:afterSwap)
            // lands here. This form is INLINE (not a dialog), so
            // openDialog's rule never ran for it — "+ New widget"
            // used to open with focus nowhere at all.
            label { "Title" input name="title" required autofocus value=(g(|w| &w.title)); }
            label { "HTML" textarea name="html" rows="5" spellcheck="false" { (g(|w| &w.html)) } }
            label { "CSS" textarea name="css" rows="3" spellcheck="false" { (g(|w| &w.css)) } }
            label { "JavaScript (runs sandboxed; /api/widget/time and /api/widget/echo are available)" textarea name="js" rows="6" spellcheck="false" { (g(|w| &w.js)) } }
            // Commands (v3.11 §2): extra buttons in the widgets list,
            // each running its own JavaScript against this widget's
            // HTML/CSS. One row per command (label + script); "Add
            // command" appends a blank row (GET /panels/widgets/
            // command-row, htmx), the ✕ removes the row (app.ts).
            // A widget with no commands shows a single Launch button
            // that runs the JavaScript above.
            fieldset.widget-commands {
                legend { "Command buttons" }
                p.muted { "Optional — one button per command in the widgets list. Each runs its JavaScript against this widget's HTML and CSS, in the workbench modal." }
                div id="widget-command-rows" {
                    @if let Some(w) = w {
                        @for c in &w.commands { (command_row_markup(&c.label, &c.js)) }
                    }
                }
                button.btn.small type="button" hx-get="/panels/widgets/command-row" hx-target="#widget-command-rows" hx-swap="beforeend" { "＋ Add command" }
            }
            label { "Height (px)" input type="number" name="height" min="60" max="1200" value=(w.map(|w| w.height).or_else(|| prefill.map(|w| w.height)).unwrap_or(180)); }
            // v0.0.16: the login-only toggle. The hidden marker
            // lets update tell "the form was shown and the box
            // unticked" (apply false) from "the workbench saved,
            // no toggle in that form" (keep the stored value).
            label.check {
                input type="checkbox" name="login_only" value="1" checked[w.map(|w| w.login_only).or_else(|| prefill.map(|w| w.login_only)).unwrap_or(false)];
                " Only show when logged in (hidden from visitors — list, navigation and search)"
            }
            input type="hidden" name="login_only_present" value="1";
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { "Save widget" }
                    button.btn type="button" data-action="close-widget-form" { "Cancel" }
                }
            }
        }
    }
}

#[derive(Deserialize, Default)]
struct NewWidgetQuery {
    template: Option<String>,
}

async fn new_form(v: Viewer, Query(q): Query<NewWidgetQuery>) -> Result<Markup, AppError> {
    if !v.can_edit() {
        return Err(AppError::forbidden());
    }
    // v0.0.30: ?template=<id> pre-fills the blank form from one
    // of the shipped templates (same seed constants as the
    // widgets themselves). An unknown id is ignored — the form
    // just opens blank, like "+New widget".
    let prefill = q
        .template
        .as_deref()
        .and_then(widget_template)
        .map(|t| Widget {
            id: String::new(),
            title: t.title.to_string(),
            html: t.html.to_string(),
            css: t.css.to_string(),
            js: t.js.to_string(),
            owner: String::new(),
            height: t.height,
            commands: vec![],
            login_only: false,
            enabled: true,
            pinned: false,
            protected: false,
            tags: vec![],
        });
    Ok(form_markup(None, prefill.as_ref()))
}

async fn edit_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    let file = migrated_widgets(&st);
    let w = file
        .widgets
        .iter()
        .find(|w| w.id == id)
        .ok_or_else(|| AppError::not_found("widget not found"))?;
    if !can_manage(&v, w) {
        return Err(AppError::forbidden());
    }
    Ok(form_markup(Some(w), None))
}

/// The widget form, as plain data (no Deserialize). It is built by
/// `parse_widget_form` below, NOT by axum's `Form<WidgetForm>`.
/// `serde_urlencoded` cannot deserialise a `Vec<String>` field from
/// repeated form keys: a single `command_label` — or several, grouped
/// or interleaved (label, js, label, js, exactly as the browser
/// sends them) — fails with "invalid type: string \"Run 1\", expected
/// a sequence" (v3.12 §1: Lock's screenshot, two command rows).
/// Only zero commands worked. So the handlers take the raw pairs
/// (`Form<Vec<(String, String)>>`, which serde_urlencoded DOES
/// support — it is just the list of key/value pairs in order) and
/// this function collects the command labels/scripts in encounter
/// order and zips them by index, which is immune to interleaving.
/// The same parser serves the HTML form and the workbench Save
/// (app.ts posts the same url-encoded fields).
struct WidgetForm {
    title: String,
    html: Option<String>,
    css: Option<String>,
    js: Option<String>,
    height: Option<u32>,
    command_label: Vec<String>,
    command_js: Vec<String>,
    /// v0.0.16: the login-only checkbox, plus whether the form
    /// that was submitted even HAD the toggle (see form_markup).
    login_only: bool,
    login_only_present: bool,
}

fn parse_widget_form(pairs: &[(String, String)]) -> Result<WidgetForm, AppError> {
    let mut title: Option<String> = None;
    let mut html = String::new();
    let mut css = String::new();
    let mut js = String::new();
    let mut height: Option<u32> = None;
    let mut labels: Vec<String> = Vec::new();
    let mut scripts: Vec<String> = Vec::new();
    let mut login_only = false;
    let mut login_only_present = false;
    for (k, v) in pairs {
        match k.as_str() {
            "title" => title = Some(v.clone()),
            "html" => html = v.clone(),
            "css" => css = v.clone(),
            "js" => js = v.clone(),
            "height" => height = v.parse().ok(),
            "command_label" => labels.push(v.clone()),
            "command_js" => scripts.push(v.clone()),
            "login_only" => login_only = v == "1" || v == "on" || v == "true",
            "login_only_present" => login_only_present = true,
            _ => {}
        }
    }
    let title = title
        .map(|t| t.trim().to_string())
        .filter(|t| !t.is_empty())
        .ok_or_else(|| AppError::bad("Title is required."))?;
    Ok(WidgetForm {
        title,
        html: if html.is_empty() { None } else { Some(html) },
        css: if css.is_empty() { None } else { Some(css) },
        js: if js.is_empty() { None } else { Some(js) },
        height,
        command_label: labels,
        command_js: scripts,
        login_only,
        login_only_present,
    })
}

/// Zip the two repeated command fields into WidgetCommands. A row
/// with an empty label AND empty JS is dropped (a blank row the user
/// added and never filled in); a row with only a label keeps its
/// (empty) script, and a row with only a script gets the label
/// "Run N" at render time.
fn form_commands(f: &WidgetForm) -> Vec<WidgetCommand> {
    f.command_label
        .iter()
        .zip(f.command_js.iter().chain(std::iter::repeat(&String::new())))
        .filter(|(l, j)| !(l.trim().is_empty() && j.trim().is_empty()))
        .map(|(l, j)| WidgetCommand {
            label: l.trim().to_string(),
            js: j.clone(),
        })
        .collect()
}

fn done(st: &AppState, v: &Viewer) -> Markup {
    html! {
        (list_markup(&migrated_widgets(&st), v))
        div id="widget-form" hx-swap-oob="true" {}
    }
}

async fn create(
    State(st): State<AppState>,
    v: Viewer,
    Form(pairs): Form<Vec<(String, String)>>,
) -> Result<Markup, AppError> {
    if !v.can_edit() {
        return Err(AppError::forbidden());
    }
    // v3.12 §1: parse the pairs by hand (see parse_widget_form) —
    // Form<WidgetForm> cannot hold the repeated command fields.
    let f = parse_widget_form(&pairs)?;
    if f.title.trim().is_empty() {
        return Err(AppError::bad("Title is required."));
    }
    let owner = v.name().unwrap_or_default().to_string();
    // Compute the commands first: form_commands borrows `f`, and
    // the field moves below (unwrap_or_default) would end the borrow.
    let commands = form_commands(&f);
    st.widgets.update(|file| {
        file.widgets.push(Widget {
            id: new_id(),
            title: f.title.trim().to_string(),
            html: f.html.unwrap_or_default(),
            css: f.css.unwrap_or_default(),
            js: f.js.unwrap_or_default(),
            owner,
            height: f.height.unwrap_or(180).clamp(60, 1200),
            commands,
            login_only: f.login_only,
            enabled: true,
            pinned: false,
            protected: false,
            tags: vec![],
        });
        Ok(())
    })?;
    Ok(done(&st, &v))
}

async fn update(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(pairs): Form<Vec<(String, String)>>,
) -> Result<Markup, AppError> {
    // v3.12 §1: parse the pairs by hand (see parse_widget_form) —
    // Form<WidgetForm> cannot hold the repeated command fields.
    let f = parse_widget_form(&pairs)?;
    let commands = form_commands(&f);
    st.widgets.update(|file| {
        let w = file
            .widgets
            .iter_mut()
            .find(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        if !can_manage(&v, w) {
            anyhow::bail!("You are not allowed to edit this widget.");
        }
        w.title = f.title.trim().to_string();
        w.html = f.html.unwrap_or_default();
        w.css = f.css.unwrap_or_default();
        w.js = f.js.unwrap_or_default();
        w.height = f.height.unwrap_or(180).clamp(60, 1200);
        w.commands = commands;
        // v0.0.16: only a form that HAS the toggle may change it
        // (the workbench Save must not silently un-hide a widget).
        if f.login_only_present {
            w.login_only = f.login_only;
        }
        Ok(())
    })?;
    Ok(done(&st, &v))
}

/// One command row in the widget form: a label input, a script
/// textarea, and a remove button. The two fields share the repeated
/// names `command_label` / `command_js`, so the form posts two Vecs
/// (see WidgetForm + form_commands). The remove button is plain JS
/// (app.ts `[data-remove-command-row]`) — it only touches the DOM,
/// so no round trip is needed to drop a row.
fn command_row_markup(label: &str, js: &str) -> Markup {
    html! {
        div.command-row {
            label { "Button label" input name="command_label" placeholder="Run 1" maxlength="60" value=(label); }
            label { "JavaScript" textarea name="command_js" rows="3" spellcheck="false" placeholder="console.log('hello')" { (js) } }
            button.btn.small.danger type="button" data-remove-command-row title="Remove this command" { "✕" }
        }
    }
}

/// GET /panels/widgets/command-row — a blank command row for the
/// "Add command" button (htmx appends it to #widget-command-rows).
async fn command_row() -> Markup {
    command_row_markup("", "")
}

#[derive(Deserialize)]
struct WidgetMoveForm {
    /// The widget to land in front of; null/absent = the end.
    before: Option<String>,
}

/// POST /panels/widgets/{id}/move — drag-and-drop reorder
/// (v0.0.23), the board's move contract on the widgets list:
/// `{before: <id|null>}`. Editors and admins (the same people
/// who can create widgets); the list order is the file order, so
/// the home panel and /widgets page agree. Answers the fresh
/// `#widget-list` fragment like the other row actions.
async fn move_widget(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Json(f): Json<WidgetMoveForm>,
) -> Result<Markup, AppError> {
    // v0.0.24: moving is managing — owner/admin, and a protected
    // widget answers only to admins (can_manage).
    let file0 = migrated_widgets(&st);
    let w0 = file0
        .widgets
        .iter()
        .find(|w| w.id == id)
        .ok_or_else(|| AppError::bad("widget not found"))?;
    if !can_manage(&v, w0) {
        return Err(AppError::forbidden());
    }
    st.widgets.update(|file| {
        let from = file
            .widgets
            .iter()
            .position(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        let w = file.widgets.remove(from);
        let at = match f.before.as_deref() {
            Some(b) if b != id => file
                .widgets
                .iter()
                .position(|x| x.id == b)
                .unwrap_or(file.widgets.len()),
            _ => file.widgets.len(),
        };
        file.widgets.insert(at, w);
        Ok(())
    })?;
    Ok(list_markup(&migrated_widgets(&st), &v))
}

/// POST /panels/widgets/{id}/toggle — admin-only enable/disable switch.
async fn toggle_enabled(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    if !v.is_admin() {
        return Err(AppError::forbidden());
    }
    st.widgets.update(|file| {
        let w = file
            .widgets
            .iter_mut()
            .find(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        w.enabled = !w.enabled;
        Ok(())
    })?;
    Ok(list_markup(&migrated_widgets(&st), &v))
}

/// v0.0.24: pin / unpin (board parity). Managers only — and a
/// protected widget answers only to admins, via can_manage.
async fn toggle_pin(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    let file0 = migrated_widgets(&st);
    let w0 = file0
        .widgets
        .iter()
        .find(|w| w.id == id)
        .ok_or_else(|| AppError::bad("widget not found"))?;
    if !can_manage(&v, w0) {
        return Err(AppError::forbidden());
    }
    st.widgets.update(|file| {
        let w = file
            .widgets
            .iter_mut()
            .find(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        w.pinned = !w.pinned;
        Ok(())
    })?;
    Ok(list_markup(&migrated_widgets(&st), &v))
}

/// v0.0.24: protect / unprotect (board parity) — admin only,
/// exactly like the board's toggle_protect.
async fn toggle_protect(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    if !v.is_admin() {
        return Err(AppError::forbidden());
    }
    st.widgets.update(|file| {
        let w = file
            .widgets
            .iter_mut()
            .find(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        w.protected = !w.protected;
        Ok(())
    })?;
    Ok(list_markup(&migrated_widgets(&st), &v))
}

/// POST /panels/widgets/{id}/clone — duplicate a widget (with its
/// commands) under a unique "(copy)" title, like the node clone.
/// Returns the refreshed list; the clone is owned by the cloner.
async fn clone_widget(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    if !v.can_edit() {
        return Err(AppError::forbidden());
    }
    st.widgets.update(|file| {
        let i = file
            .widgets
            .iter()
            .position(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        let mut copy = file.widgets[i].clone();
        copy.id = new_id();
        copy.owner = v.name().unwrap_or_default().to_string();
        let base = copy.title.clone();
        let first = format!("{base} (copy)");
        copy.title = if !file.widgets.iter().any(|w| w.title == first) {
            first
        } else {
            let mut n = 2;
            loop {
                let cand = format!("{base} (copy {n})");
                if !file.widgets.iter().any(|w| w.title == cand) {
                    break cand;
                }
                n += 1;
            }
        };
        file.widgets.insert(i + 1, copy);
        Ok(())
    })?;
    Ok(list_markup(&migrated_widgets(&st), &v))
}

async fn remove_widget(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<(HeaderMap, Markup), AppError> {
    // v0.0.30 §undo-delete: stash the whole widget (title, html,
    // css, js, commands, login-only flag, protection, pin, tags)
    // + its slot BEFORE removing it, so Undo brings it back whole.
    // can_manage is checked inside the update below, as before —
    // the stash happens first, but only the delete's own token
    // can restore it, and a refused delete never shows a toast.
    let (widget, index) = {
        let file = st.widgets.get();
        let Some(i) = file.widgets.iter().position(|w| w.id == id) else {
            return Err(AppError::not_found("widget not found"));
        };
        (file.widgets[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "widget",
        &widget.title,
        serde_json::to_value(&widget)?,
        serde_json::json!({ "index": index }),
    )?;
    st.widgets.update(|file| {
        let i = file
            .widgets
            .iter()
            .position(|w| w.id == id)
            .ok_or_else(|| anyhow::anyhow!("widget not found"))?;
        if !can_manage(&v, &file.widgets[i]) {
            anyhow::bail!("You are not allowed to delete this widget.");
        }
        file.widgets.remove(i);
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &widget.title), list_markup(&migrated_widgets(&st), &v)))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs(raw: &[(&str, &str)]) -> Vec<(String, String)> {
        raw.iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    /// v3.12 §1: the exact body Lock's screenshot sent — two command
    /// rows, interleaved (label, js, label, js) as the browser sends
    /// them. serde_urlencoded refused this with "invalid type: string
    /// \"Run 1\", expected a sequence"; the pairs parser must keep
    /// both commands, in order, label matched to its own script.
    /// v0.0.16: the login-only toggle — the Edit form sends the
    /// checkbox + a presence marker; the workbench Save sends
    /// neither, and update() must then keep the stored value
    /// (login_only_present == false is what protects it).
    #[test]
    fn legacy_widget_defaults_to_enabled() {
        let w: Widget = serde_json::from_str(r#"{"id":"old","title":"Old widget"}"#).unwrap();
        assert!(w.enabled, "widgets saved before v0.0.17 remain enabled");
        assert!(!w.login_only);
    }

    #[test]
    fn parse_widget_form_login_only() {
        let f = parse_widget_form(&pairs(&[
            ("title", "t"),
            ("login_only", "1"),
            ("login_only_present", "1"),
        ]))
        .unwrap();
        assert!(f.login_only && f.login_only_present);
        let f = parse_widget_form(&pairs(&[("title", "t"), ("login_only_present", "1")])).unwrap();
        assert!(
            !f.login_only && f.login_only_present,
            "form shown, box unticked"
        );
        let f = parse_widget_form(&pairs(&[("title", "t")])).unwrap();
        assert!(
            !f.login_only && !f.login_only_present,
            "workbench save: no toggle fields at all"
        );
    }

    #[test]
    fn parse_widget_form_two_commands_interleaved() {
        let f = parse_widget_form(&pairs(&[
            ("title", "hellows..."),
            ("html", "ok here we go..."),
            ("css", ""),
            ("js", ""),
            ("command_label", "Run 1"),
            ("command_js", "console.log(\"hello\");"),
            ("command_label", "HELLO ALERT THING"),
            ("command_js", "alert(\"helloz\");"),
            ("height", "180"),
        ]))
        .unwrap();
        let cmds = form_commands(&f);
        assert_eq!(cmds.len(), 2);
        assert_eq!(cmds[0].label, "Run 1");
        assert_eq!(cmds[0].js, "console.log(\"hello\");");
        assert_eq!(cmds[1].label, "HELLO ALERT THING");
        assert_eq!(cmds[1].js, "alert(\"helloz\");");
    }

    /// One command row must work too (a lone `command_label` used to
    /// fail the same way), and zero commands must still work.
    #[test]
    fn parse_widget_form_one_and_zero_commands() {
        let f = parse_widget_form(&pairs(&[
            ("title", "one"),
            ("command_label", "Run 1"),
            ("command_js", "console.log(1);"),
        ]))
        .unwrap();
        assert_eq!(form_commands(&f).len(), 1);
        let f = parse_widget_form(&pairs(&[("title", "zero")])).unwrap();
        assert!(form_commands(&f).is_empty());
    }

    /// A blank row (added and never filled in) is dropped; a row with
    /// only a script keeps it (label becomes "Run N" at render).
    #[test]
    fn form_commands_drops_blank_rows() {
        let f = parse_widget_form(&pairs(&[
            ("title", "t"),
            ("command_label", ""),
            ("command_js", ""),
            ("command_label", ""),
            ("command_js", "alert(1);"),
        ]))
        .unwrap();
        let cmds = form_commands(&f);
        assert_eq!(cmds.len(), 1);
        assert_eq!(cmds[0].js, "alert(1);");
    }

    #[test]
    fn parse_widget_form_requires_title() {
        assert!(parse_widget_form(&pairs(&[("html", "x")])).is_err());
        assert!(parse_widget_form(&pairs(&[("title", "   ")])).is_err());
    }

    fn alert_widget(js: &str) -> WidgetsFile {
        WidgetsFile {
            widgets: vec![Widget {
                id: "alert001".to_string(),
                title: "Plain JavaScript button".to_string(),
                html: ALERT001_OLD_HTML.to_string(),
                css: String::new(),
                js: js.to_string(),
                owner: "admin".to_string(),
                height: 80,
                commands: vec![],
                login_only: false,
                enabled: true,
                pinned: false,
                protected: false,
                tags: vec![],
            }],
        }
    }

    /// v0.0.3 §h shape (alert in the html onclick, `js` empty)
    /// rewrites to the CURRENT shape — since v0.0.13 that is the
    /// three-button hello1/2/3 version.
    #[test]
    fn migrate_alert001_seed_shape() {
        let mut f = alert_widget("");
        assert!(migrate_alert001(&mut f));
        assert_eq!(f.widgets[0].html, ALERT001_NEW_HTML);
        assert_eq!(f.widgets[0].js, ALERT001_NEW_JS);
        assert!(f.widgets[0].html.contains("data-n=\"3\""));
        assert!(f.widgets[0].js.contains("dataset.n"));
        // Idempotent: a second run changes nothing.
        assert!(!migrate_alert001(&mut f));
        assert_eq!(f.widgets[0].js, ALERT001_NEW_JS);
    }

    /// v0.0.13 §5b: the v0.0.3 one-button shape upgrades to the
    /// three-button shape too.
    #[test]
    fn migrate_alert001_v1_shape_upgrades() {
        let mut f = alert_widget(ALERT001_V1_JS);
        f.widgets[0].html = ALERT001_V1_HTML.to_string();
        assert!(migrate_alert001(&mut f));
        assert_eq!(f.widgets[0].html, ALERT001_NEW_HTML);
        assert_eq!(f.widgets[0].js, ALERT001_NEW_JS);
    }

    /// v0.0.13 §5a: the shipped clock001 upgrades to the hardened
    /// script; a hand-edited clock001 is left alone.
    #[test]
    fn migrate_clock001_seed_shape() {
        let mut f = WidgetsFile {
            widgets: vec![Widget {
                id: "clock001".to_string(),
                title: "Server time".to_string(),
                html: CLOCK001_OLD_HTML.to_string(),
                css: CLOCK001_OLD_CSS.to_string(),
                js: CLOCK001_OLD_JS.to_string(),
                owner: "admin".to_string(),
                height: 130,
                commands: vec![],
                login_only: false,
                enabled: true,
                pinned: false,
                protected: false,
                tags: vec![],
            }],
        };
        assert!(migrate_clock001(&mut f));
        assert_eq!(f.widgets[0].js, CLOCK001_NEW_JS);
        assert!(f.widgets[0].css.contains("#spin[hidden]"));
        assert!(!migrate_clock001(&mut f), "idempotent");
        f.widgets[0].js = "console.log('mine');".to_string();
        assert!(
            !migrate_clock001(&mut f),
            "customised clock001 is left alone"
        );
    }

    /// An alert-only `js` (an older hand-edit) migrates the same way.
    #[test]
    fn migrate_alert001_alert_only_js() {
        let mut f = alert_widget("alert(\"hello world\");");
        assert!(migrate_alert001(&mut f));
        assert_eq!(f.widgets[0].js, ALERT001_NEW_JS);
    }

    /// Anything else is left alone: a custom alert001, another
    /// widget, and one that is already migrated.
    #[test]
    fn migrate_alert001_leaves_custom_widgets_alone() {
        // Custom html: Lock edited the button — not the old default.
        let mut f = alert_widget("");
        f.widgets[0].html = "<button>Something else</button>".to_string();
        assert!(!migrate_alert001(&mut f));
        assert!(f.widgets[0].js.is_empty());
        // A different widget id is never touched.
        let mut f = alert_widget("");
        f.widgets[0].id = "clock001".to_string();
        assert!(!migrate_alert001(&mut f));
        assert!(f.widgets[0].js.is_empty());
        // Already migrated: both calls present, nothing to do.
        let mut f = alert_widget(ALERT001_NEW_JS);
        f.widgets[0].html = ALERT001_NEW_HTML.to_string();
        assert!(!migrate_alert001(&mut f));
    }

    /// v0.0.24: protection locks a widget to admins (even its
    /// owner), and pinned widgets render first in the list.
    #[test]
    fn protected_widget_is_admin_only_and_pinned_sorts_first() {
        use crate::auth::{Role, User};
        let mk = |user: Option<User>| Viewer {
            user,
            theme: None,
            sso: false,
            domain: false,
        };
        let admin = mk(Some(User {
            name: "admin".into(),
            role: Role::Admin,
        }));
        let owner = mk(Some(User {
            name: "admin".into(),
            role: Role::Editor,
        }));
        let mut f = alert_widget("");
        f.widgets[0].owner = "admin".to_string();
        assert!(
            can_manage(&owner, &f.widgets[0]),
            "owner manages their own widget"
        );
        f.widgets[0].protected = true;
        assert!(
            !can_manage(&owner, &f.widgets[0]),
            "protected: even the owner is locked out"
        );
        assert!(
            can_manage(&admin, &f.widgets[0]),
            "protected: admins still manage"
        );
        // A second, pinned widget renders before the unpinned one.
        let mut second = f.widgets[0].clone();
        second.id = "zzpinned".to_string();
        second.title = "Pinned one".to_string();
        second.protected = false;
        second.pinned = true;
        f.widgets.push(second);
        let out = list_markup(&f, &admin).into_string();
        let pin_at = out.find("Pinned one").unwrap();
        let plain_at = out.find("Plain JavaScript button").unwrap();
        assert!(pin_at < plain_at, "pinned widget renders first: {out}");
        assert!(
            out.contains("data-pinned=\"1\""),
            "row carries data-pinned for the drag guard"
        );
    }

    /// v0.0.30 TRUE-CLONE: cloning a widget keeps EVERYTHING —
    /// code (html/css/js), commands, height, login_only, enabled,
    /// tags, pinned, protected. Only the id, the owner (the
    /// cloner) and the title (" (copy)") are new. This pins the
    /// behaviour that was already correct (the clone handler
    /// copies the whole struct) so a later "fresh copy" reset
    /// like the board's cannot sneak back in. Driven through the
    /// REAL router (tower oneshot, same harness as the shortcut
    /// test in admin.rs): a throwaway data dir seeded from the
    /// seed JSON, admin session created directly in
    /// AppState.sessions.
    #[tokio::test]
    async fn clone_keeps_code_settings_and_flags() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-widget-clone-test-{}",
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
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        st.widgets
            .update(|file| {
                file.widgets.push(Widget {
                    id: "w1".to_string(),
                    title: "Secret Widget".to_string(),
                    html: "<b>hi</b>".to_string(),
                    css: ".x{color:red}".to_string(),
                    js: "alert(1)".to_string(),
                    owner: "admin".to_string(),
                    height: 300,
                    commands: vec![WidgetCommand {
                        label: "Run".to_string(),
                        js: "alert(2)".to_string(),
                    }],
                    login_only: true,
                    enabled: false,
                    tags: vec!["example".to_string()],
                    pinned: true,
                    protected: true,
                });
                Ok(())
            })
            .unwrap();
        let token = st.sessions.create(crate::auth::User {
            name: "admin".into(),
            role: crate::auth::Role::Admin,
        });
        let cookie = format!("{}={token}", crate::auth::SESSION_COOKIE);
        let res = crate::router(st.clone())
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/panels/widgets/w1/clone")
                    .header("cookie", cookie)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK, "clone must succeed");
        let widgets = st.widgets.get().widgets.clone();
        let copy = widgets
            .iter()
            .find(|w| w.title == "Secret Widget (copy)")
            .expect("the clone is stored");
        assert_eq!(copy.html, "<b>hi</b>", "html survives the clone");
        assert_eq!(copy.css, ".x{color:red}", "css survives the clone");
        assert_eq!(copy.js, "alert(1)", "js survives the clone");
        assert_eq!(copy.commands.len(), 1, "commands survive the clone");
        assert_eq!(copy.commands[0].label, "Run");
        assert_eq!(copy.commands[0].js, "alert(2)");
        assert_eq!(copy.height, 300, "height survives the clone");
        assert!(copy.login_only, "login_only survives the clone");
        assert!(!copy.enabled, "disabled stays disabled in the clone");
        assert_eq!(copy.tags, vec!["example".to_string()], "tags survive the clone");
        assert!(copy.pinned, "pinned survives the clone");
        assert!(copy.protected, "protected survives the clone");
        assert_ne!(copy.id, "w1", "the clone gets a fresh id");
        assert_eq!(copy.owner, "admin", "the clone is owned by the cloner");
        let pos = widgets.iter().position(|w| w.id == "w1").unwrap();
        assert_eq!(
            widgets[pos + 1].id, copy.id,
            "the clone is inserted right after the original"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// v0.0.30 — the "New widget from template" picker lists
    /// exactly the three shipped widgets, built from the SAME
    /// seed constants the seed file and the migrate_* rewrites
    /// use, so a template cannot drift from the shipped widget.
    #[test]
    fn widget_templates_are_the_shipped_seed_widgets() {
        let ts = widget_templates();
        assert_eq!(ts.len(), 3);
        let ids: Vec<&str> = ts.iter().map(|t| t.id).collect();
        assert_eq!(ids, vec!["clock001", "alert001", "async001"]);
        let clock = &ts[0];
        assert_eq!(clock.title, CLOCK001_TITLE);
        assert_eq!(clock.html, CLOCK001_NEW_HTML);
        assert_eq!(clock.css, CLOCK001_NEW_CSS);
        assert_eq!(clock.js, CLOCK001_NEW_JS);
        assert_eq!(clock.height, 130);
        let alert = &ts[1];
        assert_eq!(alert.title, ALERT001_TITLE);
        assert_eq!(alert.html, ALERT001_NEW_HTML);
        assert_eq!(alert.css, "");
        assert_eq!(alert.js, ALERT001_NEW_JS);
        assert_eq!(alert.height, 80);
        let async_ = &ts[2];
        assert_eq!(async_.title, ASYNC001_TITLE);
        assert_eq!(async_.html, ASYNC001_HTML);
        assert_eq!(async_.css, ASYNC001_CSS);
        assert_eq!(async_.js, ASYNC001_JS);
        assert_eq!(async_.height, ASYNC001_HEIGHT);
        assert_eq!(widget_template("alert001").map(|t| t.id), Some("alert001"));
        assert!(widget_template("nope").is_none(), "unknown template: no prefill");
    }
}
