//! Kanban board page (`/kanban`, SPEC §8).
//!
//! PUBLIC READ-ONLY: anonymous visitors can SEE the board (the page and
//! the `GET /kanban/board` fragment need no login). Mutations
//! (add/edit/move/delete/columns) still require login (403 otherwise)
//! and the add/edit/drag handles are only rendered when logged in.
//!
//! Storage: `data/kanban.json` (`JsonStore<KanbanFile>`, opened by the
//! coordinator in `main.rs` from `backend/seed/kanban.json` — the store
//! field this module expects on `AppState` is `kanban`).
//!
//! Drag-and-drop lives in `frontend/src/apps/kanban.ts` (its own bundle,
//! wired by the coordinator in `build.mjs`). It follows the board's
//! proven pattern (see `app.ts` panel/post dragging): the card/column
//! is NOT draggable by default — a `mousedown` on the grip (card) or
//! on the column header sets `draggable = true`, and `dragstart` trusts
//! that mousedown decision. The previous code checked
//! `target.closest(".kanban-grip")` inside `dragstart`, but `dragstart`
//! fires on the draggable element itself (the card), never on the grip
//! child, so that check was always null and `preventDefault()` cancelled
//! every drag. See the notes in `kanban.ts`.
//!
//! Card moves POST JSON `{column_id, before}` to
//! `POST /kanban/cards/{id}/move`; column moves POST `{before}` to
//! `POST /kanban/columns/{id}/move`. Both return the re-rendered board
//! fragment, which `kanban.ts` swaps in while preserving the board's
//! horizontal scroll.
//!
//! Adds do NOT reload the page. The card form and the add-column form
//! are plain forms submitted by `kanban.ts` via `fetch` (not htmx):
//! `app.ts` has an `htmx:afterRequest` handler that calls
//! `location.reload()` for ANY form submitted from inside `#modal` on
//! a page without a `#tree` element — which is exactly the kanban
//! page — so an htmx card save would reload the whole page. The
//! fetch path sidesteps that and lets `kanban.ts` close the modal
//! itself after a successful save.
//!
//! Cards can carry attachments (`Card.attachments`, uploaded through
//! the shared `/api/uploads` endpoint, 50 MB): images render as
//! thumbnails, other files as download links. Old cards without the
//! field load fine (`#[serde(default)]`).
//!
//! Deletes go through the shared promise-based confirm modal
//! (`window.EUConfirm`, built by the shell in `app.ts`): the buttons
//! below carry `data-kanban-delete-*` attributes and `kanban.ts` asks
//! first. There is no native alert call and no htmx confirm
//! attribute in this module.
//!
//! CSS lives in `frontend/src/styles/kanban.css` (own file, wired by
//! the coordinator in `build.mjs` + this page's `<link>`); there are
//! no inline styles in this module.
use axum::{
    Form, Json, Router,
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use maud::{Markup, PreEscaped, html};
use serde::Deserialize;

use crate::{
    AppState,
    auth::Viewer,
    error::AppError,
    layout::{self, Shell, icon},
    model::{AttachmentKind, CardAttachment, KanbanCard, KanbanColumn, KanbanFile, new_id, now_iso, short_time},
};







pub fn router() -> Router<AppState> {
    Router::new()
        .route("/kanban", get(page))
        .route("/kanban/board", get(board_fragment))
        .route("/kanban/cards/new", get(new_card_form))
        .route("/kanban/cards", post(create_card))
        .route("/kanban/cards/{id}/edit", get(edit_card_form))
        .route("/kanban/cards/{id}", post(update_card).delete(delete_card))
        .route("/kanban/cards/{id}/clone", post(clone_card))
        .route("/kanban/cards/{id}/move", post(move_card))
        .route("/kanban/columns", post(create_column))
        .route("/kanban/columns/{id}/edit", get(edit_column_form))
        .route("/kanban/columns/{id}", post(update_column).delete(delete_column))
        .route("/kanban/columns/{id}/clone", post(clone_column))
        .route("/kanban/columns/{id}/move", post(move_column))
}

/// The card/column colour palette (v0.0.30): (label, hex). The
/// same list renders the swatches in the card and column forms
/// and the swatch classes in kanban.css — keep the three in sync.
pub const KANBAN_COLORS: &[(&str, &str)] = &[
    ("None", ""),
    ("Red", "#e5484d"),
    ("Orange", "#f76b15"),
    ("Yellow", "#eab308"),
    ("Green", "#46a758"),
    ("Blue", "#3e63dd"),
    ("Purple", "#8e4ec6"),
    ("Pink", "#d6409f"),
];

/// A colour is valid when it is empty (no accent) or exactly
/// `#rrggbb`. Anything else is refused at the form handlers, so
/// a hand-posted value can never smuggle a `style` string into
/// the stored colour (which is rendered as a CSS variable).
pub fn valid_color(s: &str) -> bool {
    s.is_empty()
        || (s.len() == 7
            && s.starts_with('#')
            && s[1..].chars().all(|c| c.is_ascii_hexdigit()))
}

fn normalise_color(raw: &str) -> Result<String, AppError> {
    let c = raw.trim().to_string();
    if valid_color(&c) {
        Ok(c)
    } else {
        Err(AppError::bad(
            "That colour is not a valid #rrggbb colour — pick one from the palette or the colour picker.",
        ))
    }
}

/// Sanitise rich-text Contents for display: the SAME sanitiser
/// the board uses (`ammonia::Builder::default()`), plus a `style`
/// attribute on `<span>` only — that is the one place the Tiptap
/// text-colour extension writes (`<span style="color: #…">`),
/// and the board's default build would strip it. The style is
/// then scrubbed (below) so ONLY a `color:` declaration survives:
/// no positioning, no backgrounds, no URLs. Stored HTML is
/// sanitised on save AND on render, so a hand-edited JSON file
/// cannot smuggle anything past it either.
fn sanitize_html(h: &str) -> String {
    let clean = ammonia::Builder::default()
        .add_tag_attributes("span", &["style"])
        .clean(h)
        .to_string();
    scrub_span_styles(&clean)
}

/// Keep only a `color: <safe colour>` declaration in every
/// `style="…"` attribute; drop the attribute entirely when it
/// holds anything else. A safe colour is `#rgb` / `#rrggbb` /
/// `#rrggbbaa`, an `rgb(…)` / `rgba(…)` value, or a plain named
/// colour — nothing that can position, size, hide, or load
/// anything. Runs on the ammonia-cleaned output (well-formed,
/// double-quoted attributes).
fn scrub_span_styles(html: &str) -> String {
    let mut out = String::with_capacity(html.len());
    let mut rest = html;
    while let Some(at) = rest.find("style=") {
        let (before, after_eq) = rest.split_at(at);
        out.push_str(before);
        let after_eq = &after_eq["style=".len()..];
        let Some((quote, after_quote)) = after_eq.chars().next().map(|q| (q, &after_eq[q.len_utf8()..]))
        else {
            out.push_str("style=");
            rest = after_eq;
            continue;
        };
        if quote != '"' && quote != '\'' {
            out.push_str("style=");
            rest = after_eq;
            continue;
        }
        let Some(end) = after_quote.find(quote) else {
            out.push_str("style=");
            rest = after_eq;
            continue;
        };
        let value = &after_quote[..end];
        if let Some(kept) = safe_color_style(value) {
            out.push_str("style=\"");
            out.push_str(&kept);
            out.push('"');
        }
        rest = &after_quote[end + quote.len_utf8()..];
    }
    out.push_str(rest);
    out
}

/// The whole `style` value must be exactly one `color: <safe>`
/// declaration (an optional trailing `;` aside) — anything else
/// returns None (drop the attribute).
fn safe_color_style(value: &str) -> Option<String> {
    let v = value.trim().strip_suffix(';').unwrap_or(value.trim()).trim();
    let v = v.strip_prefix("color").or_else(|| v.strip_prefix("COLOR"))?;
    let v = v.trim_start();
    let v = v.strip_prefix(':')?;
    let colour = v.trim();
    if colour.is_empty() {
        return None;
    }
    let ok = if let Some(hex) = colour.strip_prefix('#') {
        matches!(hex.len(), 3 | 4 | 6 | 8) && hex.chars().all(|c| c.is_ascii_hexdigit())
    } else if colour.starts_with("rgb(") || colour.starts_with("rgba(") {
        colour.ends_with(')')
            && colour[4..]
                .chars()
                .all(|c| c.is_ascii_digit() || c == ',' || c == ' ' || c == '.' || c == '%' || c == '(' || c == ')')
    } else {
        colour.chars().all(|c| c.is_ascii_alphabetic())
    };
    if ok {
        Some(format!("color: {colour}"))
    } else {
        None
    }
}

/// "a, b ,a" -> ["a", "b"] (trimmed, deduplicated case-insensitively, order kept).
fn parse_tags(s: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for t in s.split(',') {
        let t = t.trim();
        if !t.is_empty() && !out.iter().any(|x| x.eq_ignore_ascii_case(t)) {
            out.push(t.to_string());
        }
    }
    out
}

/// Validate the `attachments` form values (one JSON object per hidden
/// input, written by the server when the form was rendered, or by
/// `kanban.ts` after a successful `/api/uploads` call). Only our own
/// upload URLs are accepted.
fn parse_attachments(raw: &[String]) -> Result<Vec<CardAttachment>, AppError> {
    if raw.len() > 20 {
        return Err(AppError::bad("Too many attachments (max 20 per card)."));
    }
    let mut out = Vec::with_capacity(raw.len());
    for s in raw {
        let a: CardAttachment =
            serde_json::from_str(s).map_err(|_| AppError::bad("Bad attachment data — please re-add the file."))?;
        if !a.url.starts_with("/uploads/") || a.url.contains("..") || a.name.trim().is_empty() || a.name.len() > 200 {
            return Err(AppError::bad("Bad attachment data — please re-add the file."));
        }
        out.push(a);
    }
    Ok(out)
}

fn require_login(v: &Viewer) -> Result<(), AppError> {
    if v.logged_in() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

/// Locate a card: (column index, card index). `None` when it does not exist.
fn find_card(file: &KanbanFile, id: &str) -> Option<(usize, usize)> {
    for (ci, col) in file.columns.iter().enumerate() {
        if let Some(ri) = col.cards.iter().position(|c| c.id == id) {
            return Some((ci, ri));
        }
    }
    None
}

// ---------------------------------------------------------------------------
// markup
// ---------------------------------------------------------------------------

/// One colour picker: the palette swatches plus a native colour
/// picker, driving ONE hidden input named `field` (the value the
/// server reads). The radios and the picker carry no `name` of
/// their own — kanban.ts keeps them and the hidden input in sync
/// — so the form can never post two competing values. `current`
/// is the stored colour ("" = none).
fn color_field(label: &str, field: &str, current: &str) -> Markup {
    // The native picker always needs a valid colour value, even
    // when no accent is set — fall back to blue for the picker
    // itself (the hidden input still says "none" until the user
    // picks something).
    let picker_value = if valid_color(current) && !current.is_empty() {
        current
    } else {
        "#3e63dd"
    };
    html! {
        div.kanban-color-field data-color-field {
            span.kanban-color-label { (label) }
            input type="hidden" name=(field) value=(current);
            div.kanban-palette {
                @for (name, hex) in KANBAN_COLORS {
                    label.kanban-swatch title=(name) {
                        input type="radio" data-color-swatch value=(hex) checked[*hex == current];
                        @if hex.is_empty() {
                            span.kanban-swatch-none { "✕" }
                        } @else {
                            span class=(format!("kanban-swatch-dot kanban-swatch-{}", name.to_lowercase())) {}
                        }
                    }
                }
            }
            label.kanban-custom {
                "Custom" input type="color" data-color-picker value=(picker_value) title="Pick any colour";
            }
        }
    }
}

fn card_markup(c: &KanbanCard, can_edit: bool) -> Markup {
    let due = c.due.as_deref().unwrap_or("").trim();
    // The colour is a CSS *variable*, not a presentational inline
    // style: kanban.css turns it into the left border + tint, in
    // both themes. The value is validated `#rrggbb`-or-empty on
    // every save, so it cannot smuggle anything into the style.
    let color_style = if c.color.is_empty() {
        None
    } else {
        Some(format!("--kanban-card-color:{};", c.color))
    };
    html! {
        // v0.0.30: the WHOLE card is the drag handle (kanban.ts
        // sets `draggable` on mousedown anywhere on the card
        // except its buttons/links/inputs), so text selection
        // still works and a drag can start from the body, the
        // title or the grip. The grip stays as the visual
        // affordance. `kanban-draggable` (logged in only) is what
        // gives the card its grab cursor + hover lift.
        article.kanban-card.kanban-draggable[can_edit] id=(format!("kanban-card-{}", c.id)) data-card-id=(c.id) style=[color_style] {
            @if can_edit {
                span.kanban-grip title="Drag to move this card" { (icon("grip-vertical")) }
            }
            // Clicking the body opens the edit form in #modal — logged
            // in only; anonymous visitors get a plain, inert body.
            div.kanban-card-body.editable[can_edit]
                hx-get=[can_edit.then(|| format!("/kanban/cards/{}/edit", c.id))]
                hx-target=[can_edit.then_some("#modal-body")] {
                h3.kanban-card-title { (c.title) }
                @if !c.contents.is_empty() {
                    // Rich-text Contents: sanitised HTML (same
                    // ammonia sanitiser as the board, + a
                    // colour-only style scrub) — never raw.
                    div.kanban-card-contents { (PreEscaped(sanitize_html(&c.contents))) }
                }
                @if !c.tags.is_empty() {
                    div.kanban-tags { @for t in &c.tags { span.kanban-tag { (t) } } }
                }
                @if !due.is_empty() || !c.assignee.is_empty() {
                    div.kanban-meta {
                        @if !due.is_empty() { span.kanban-due title="Due date" { "Due " (due) } }
                        @if !c.assignee.is_empty() { span.kanban-assignee title="Assignee" { (c.assignee) } }
                    }
                }
                @if !c.attachments.is_empty() {
                    div.kanban-attachments {
                        @for a in &c.attachments {
                            @if a.kind == AttachmentKind::Image {
                                a.kanban-attachment-image href=(a.url) target="_blank" rel="noopener" title=(a.name) {
                                    img.kanban-thumb src=(a.url) alt=(a.name) loading="lazy";
                                }
                            } @else {
                                a.kanban-file href=(a.url) download=(a.name) title=(format!("Download {}", a.name)) {
                                    (icon("external-link")) " " (a.name)
                                }
                            }
                        }
                    }
                }
            }
            @if can_edit {
                span.kanban-card-actions {
                    // No htmx delete/confirm attributes: kanban.ts asks
                    // window.EUConfirm first, then DELETEs via fetch.
                    button.icon-btn.danger type="button"
                        data-kanban-delete-card=(c.id)
                        data-confirm-title="Delete card?"
                        data-confirm-message=(format!("Delete “{}”?", c.title))
                        title="Delete this card" { (icon("x")) }
                }
            }
        }
    }
}

/// The whole board: columns + the add-column form. This is both the
/// content of `#kanban-board` on the full page and the `GET
/// /kanban/board` fragment (kanban.ts swaps it in after a drag-move or
/// a save, preserving the board's horizontal scroll).
fn board_markup(file: &KanbanFile, v: &Viewer) -> Markup {
    let can_edit = v.logged_in();
    html! {
        div.kanban-board {
            @for col in &file.columns {
                // Column colour: same CSS-variable pattern as the
                // card (kanban.css turns it into the header accent).
                @let col_style = if col.color.is_empty() { None } else { Some(format!("--kanban-column-color:{};", col.color)) };
                section.kanban-column data-column-id=(col.id) style=[col_style] {
                    header.kanban-column-head {
                        @if can_edit {
                            span.kanban-column-grip title="Drag to move this column" { (icon("grip-vertical")) }
                        }
                        h2 { (col.title) " " span.kanban-count { "(" (col.cards.len()) ")" } }
                        span.kanban-column-actions {
                            @if can_edit {
                                button.btn.small.kanban-add type="button"
                                    hx-get=(format!("/kanban/cards/new?column_id={}", col.id))
                                    hx-target="#modal-body"
                                    title=(format!("Add a card to “{}”", col.title)) { (icon("plus")) " Add card" }
                                // v0.0.30: edit the column (rename,
                                // colour, clone). A button, so the
                                // column-drag mousedown (which
                                // refuses drags starting on a button)
                                // never swallows the click.
                                button.btn.small type="button"
                                    hx-get=(format!("/kanban/columns/{}/edit", col.id))
                                    hx-target="#modal-body"
                                    data-kanban-edit-column=(col.id)
                                    title=(format!("Edit the “{}” column — rename, colour, clone", col.title)) { (icon("pencil")) }
                            }
                            @if v.is_admin() {
                                // No htmx delete/confirm attributes: kanban.ts asks
                                // window.EUConfirm first, then DELETEs.
                                button.btn.small type="button"
                                    data-kanban-delete-column=(col.id)
                                    data-confirm-title="Delete column?"
                                    data-confirm-message=(format!("Delete the “{}” column and all its cards?", col.title))
                                    title="Delete this column (admin only)" { (icon("x")) }
                            }
                        }
                    }
                    div.kanban-cards data-column-id=(col.id) {
                        @for card in &col.cards { (card_markup(card, can_edit)) }
                        @if col.cards.is_empty() { p.kanban-empty.muted { "No cards yet — drop one here." } }
                    }
                }
            }
            @if can_edit {
                // Plain form, submitted by kanban.ts via fetch (see the
                // module docs: an htmx save from #modal would reload
                // the page, and the fragment swap must preserve scroll).
                form.kanban-add-column data-kanban-add-column method="post" action="/kanban/columns" {
                    input name="title" placeholder="New column…" maxlength="80" required aria-label="New column title";
                    button.btn.small type="submit" { (icon("plus")) " Add column" }
                }
            }
        }
    }
}

fn card_form(action: &str, column_id: &str, card: Option<&KanbanCard>, heading: &str) -> Markup {
    let (title, contents, color, tags, due, assignee, attachments) = match card {
        Some(c) => (
            c.title.clone(),
            c.contents.clone(),
            c.color.clone(),
            c.tags.join(", "),
            c.due.clone().unwrap_or_default(),
            c.assignee.clone(),
            c.attachments.clone(),
        ),
        None => (
            String::new(),
            String::new(),
            String::new(),
            String::new(),
            String::new(),
            String::new(),
            Vec::new(),
        ),
    };
    html! {
        // Plain form (no hx-post): kanban.ts submits it via fetch so a
        // save never triggers app.ts's `location.reload()` for #modal
        // forms (see the module docs), uploads pending files first,
        // and closes #modal itself on success. `data-kanban-modal-form`
        // is what kanban.ts listens for.
        form.kanban-form data-kanban-modal-form method="post" action=(action) {
            h2.modal-title { (heading) }
            // v3.8 §5: show when this card last changed (only when
            // editing a card that has a stamp).
            @if let Some(c) = card {
                @if !c.updated_at.is_empty() {
                    p.muted { "Last changed: " (short_time(&c.updated_at)) }
                }
            }
            input type="hidden" name="column_id" value=(column_id);
            // v0.0.33 autofocus sweep: Title carries `autofocus` so
            // the #modal first-field focus (app.ts
            // focusDialogFirstField) lands here, not on the first
            // button — the new-card modal used to open focused on a
            // button. (The attribute alone would not do it: it only
            // fires on page load, and this form arrives by htmx.)
            label { "Title" input name="title" maxlength="200" required autofocus value=(title); }
            // v0.0.30: Contents is rich text — the SAME Tiptap
            // island the board composer uses (editor.ts). The div
            // is what app.ts/kanban.ts mount the editor into; the
            // hidden input is what the editor syncs its HTML into
            // (`data-hidden-name` tells editor.ts the field is
            // called "contents" here, not the board's "html").
            // Ctrl+Enter saves + closes (kanban.ts, like every
            // other editor). If the editor bundle fails to load,
            // kanban.ts swaps in a plain textarea instead, so the
            // card is still editable.
            label { "Contents"
                div.editor data-editor data-kanban="1" data-hidden-name="contents"
                    data-upload-url="/api/uploads" data-initial-html=(sanitize_html(&contents)) { "Loading editor…" }
                input type="hidden" name="contents" value=(contents);
            }
            (color_field("Colour", "color", &color))
            label { "Tags (comma-separated)" input name="tags" value=(tags) placeholder="e.g. servers, urgent"; }
            label { "Due date" input type="date" name="due" value=(due); }
            label { "Assignee" input name="assignee" maxlength="80" value=(assignee) placeholder="username (optional)"; }
            // Existing attachments: one hidden JSON input each, so a
            // save round-trips them unchanged. The ✕ removes the row
            // (and its hidden input) — kanban.ts handles the click.
            div.kanban-attachments-edit data-attachments {
                @for a in &attachments {
                    div.kanban-attachment-row data-attachment-row {
                        input type="hidden" name="attachments" value=(serde_json::to_string(a).unwrap_or_default());
                        span.kanban-attachment-name { (a.name) }
                        span.muted { "(" (a.kind.label()) ")" }
                        button.icon-btn type="button" data-remove-attachment title="Remove this attachment" { (icon("x")) }
                    }
                }
            }
            label {
                "Attachments"
                input type="file" name="files" multiple accept="image/*,.pdf,.txt,.md,.csv,.zip";
            }
            p.muted { "Images and documents, up to 50 MB each. Files are uploaded when you save the card." }
            p.error data-form-error hidden {}
            div.actions {
                span.actions-left {
                    @if let Some(c) = card {
                        button.btn type="button" data-action="clone-item" data-url=(format!("/kanban/cards/{}/clone", c.id)) data-method="post" title="Clone this card (clones the saved card; unsaved edits in this form are not included)" { (icon("copy")) " Clone" }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/kanban/cards/{}", c.id)) data-method="delete" title="Delete this card" { (icon("trash-2")) " Delete" }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { "Save" }
                    button.btn type="button" data-action="close-dialog" { "Cancel" }
                }
            }
        }
    }
}

/// v0.0.30: the column edit form (rename, colour, clone). Same
/// plain-form-via-fetch shape as the card form, so a save swaps
/// the board fragment in and closes #modal itself — kanban.ts
/// listens for `data-kanban-column-form`.
fn column_form(action: &str, col: Option<&KanbanColumn>, heading: &str) -> Markup {
    let (title, color) = match col {
        Some(c) => (c.title.clone(), c.color.clone()),
        None => (String::new(), String::new()),
    };
    html! {
        form.kanban-form data-kanban-column-form method="post" action=(action) {
            h2.modal-title { (heading) }
            @if let Some(c) = col {
                @if !c.updated_at.is_empty() {
                    p.muted { "Last changed: " (short_time(&c.updated_at)) }
                }
            }
            // v0.0.33 autofocus sweep: same `autofocus` on Title as
            // the card form (see above) — the column edit form
            // opens in #modal too.
            label { "Title" input name="title" maxlength="80" required autofocus value=(title); }
            (color_field("Colour", "color", &color))
            p.error data-form-error hidden {}
            div.actions {
                span.actions-left {
                    @if let Some(c) = col {
                        // Column-only clone (v0.0.30 decision):
                        // the column definition (name + colour)
                        // is cloned, its cards are NOT — cloning
                        // the cards too would duplicate every card
                        // in the column. kanban.ts handles the
                        // click (POST + board swap + close).
                        button.btn type="button" data-kanban-clone-column=(c.id) title="Clone this column (name + colour only — its cards are not cloned)" { (icon("copy")) " Clone column" }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { "Save" }
                    button.btn type="button" data-action="close-dialog" { "Cancel" }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// page + fragment
// ---------------------------------------------------------------------------

async fn page(State(st): State<AppState>, v: Viewer) -> Response {
    // v0.0.5: all-off (every visibility box unchecked — see
    // `AppVisibility` in model.rs) or not reachable for this
    // viewer (the route rule: home serves everyone, a navbar flag
    // serves only its login state). v0.0.29 §3: either denial now
    // answers 303 home + a toast (pages::hidden_app_redirect),
    // not a bare 404.
    let vis = st.app_visibility("kanban");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return crate::pages::hidden_app_redirect("kanban", &v);
    }
    let file = st.kanban.get();
    let ver = &st.cfg.version;
    layout::shell(
        &st,
        &v,
        Shell { title: "Kanban", current: "/kanban", search_index: None, async_css: false },
        html! {
            // `main.wide`: the kanban page uses the full width of the
            // main column (kanban.css lifts the 900px cap for this
            // page only — the shell CSS in app.css is untouched).
            main.wide {
                div.panel-head {
                    h1 { "Kanban" }
                    span.actions { a.btn.small href="/" { "← Home" } }
                }
                p.muted {
                    "A shared board, like the message board: any logged-in user can add, edit, move and delete cards "
                    "and add columns; only admins can delete a column. Drag a card from anywhere on the card, drag a column by its "
                    "header, and click a card to edit it."
                }
                @if !v.logged_in() {
                    p.muted { "You are viewing the public board — log in to add, move or edit cards." }
                }
                @if !vis.navbar_anon && v.can_edit() {
                    div.banner { "Kanban is not shown in the navbar to visitors right now — only logged-in users see the link. Change it from “Pages & sections” on /admin/tree." }
                }
                div id="kanban-board" { (board_markup(&file, &v)) }
            }
            // kanban.css / kanban.js are their own build entries
            // (frontend/build.mjs, wired by the coordinator).
            link rel="stylesheet" href=(format!("/static/kanban.css?v={ver}"));
            script src=(format!("/static/kanban.js?v={ver}")) defer {};
        },
    )
    .into_response()
}

/// Public read: the board fragment needs no login (anonymous visitors
/// see the same read-only board as the full page). All-off, or not
/// reachable for this viewer, answers 404, like the page itself
/// (v0.0.5).
async fn board_fragment(State(st): State<AppState>, v: Viewer) -> Response {
    let vis = st.app_visibility("kanban");
    if vis.is_off() {
        return (
            StatusCode::NOT_FOUND,
            "Kanban is off — turn on at least one visibility box on Manage (/admin/tree), in the Pages & sections section.",
        )
            .into_response();
    }
    if !vis.reachable_for(v.logged_in()) {
        return (
            StatusCode::NOT_FOUND,
            "Kanban is not available to you right now — its visibility settings do not include this login state. An admin can change them on Manage (/admin/tree), in the Pages & sections section.",
        )
            .into_response();
    }
    board_markup(&st.kanban.get(), &v).into_response()
}

// ---------------------------------------------------------------------------
// cards
// ---------------------------------------------------------------------------

#[derive(Deserialize, Default)]
struct NewCardQuery {
    column_id: Option<String>,
}

async fn new_card_form(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<NewCardQuery>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let column_id = q
        .column_id
        .filter(|id| file.columns.iter().any(|c| &c.id == id))
        .or_else(|| file.columns.first().map(|c| c.id.clone()))
        .ok_or_else(|| AppError::bad("There are no columns yet — add one first."))?;
    Ok(card_form("/kanban/cards", &column_id, None, "New card"))
}

#[derive(Deserialize)]
struct CardForm {
    column_id: Option<String>,
    title: Option<String>,
    contents: Option<String>,
    color: Option<String>,
    tags: Option<String>,
    due: Option<String>,
    assignee: Option<String>,
    #[serde(default)]
    attachments: Vec<String>,
}

async fn create_card(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<CardForm>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The card needs a title."));
    }
    let column_id = f.column_id.unwrap_or_default();
    // Contents is sanitised on save (and again on render): the
    // Tiptap HTML is trusted no further than the board's posts.
    let contents = sanitize_html(&f.contents.unwrap_or_default());
    let color = normalise_color(f.color.as_deref().unwrap_or(""))?;
    let tags = parse_tags(&f.tags.unwrap_or_default());
    let due = f
        .due
        .filter(|d| !d.trim().is_empty())
        .map(|d| d.trim().to_string());
    let assignee = f.assignee.unwrap_or_default().trim().to_string();
    let attachments = parse_attachments(&f.attachments)?;
    st.kanban.update(|file| {
        let col = file
            .columns
            .iter_mut()
            .find(|c| c.id == column_id)
            .ok_or_else(|| anyhow::anyhow!("column not found"))?;
        // One timestamp for both fields: a new card was just changed.
        // The column gains a card, so its stamp moves too.
        let now = now_iso();
        col.cards.push(KanbanCard {
            id: new_id(),
            title,
            contents,
            color,
            tags,
            due,
            assignee,
            attachments,
            created_at: now.clone(),
            updated_at: now.clone(),
        });
        col.updated_at = now;
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

async fn edit_card_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let (ci, ri) = find_card(&file, &id).ok_or_else(|| AppError::not_found("card not found"))?;
    let col_id = file.columns[ci].id.clone();
    let card = file.columns[ci].cards[ri].clone();
    Ok(card_form(
        &format!("/kanban/cards/{id}"),
        &col_id,
        Some(&card),
        "Edit card",
    ))
}

async fn update_card(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<CardForm>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The card needs a title."));
    }
    let contents = sanitize_html(&f.contents.unwrap_or_default());
    let color = normalise_color(f.color.as_deref().unwrap_or(""))?;
    let tags = parse_tags(&f.tags.unwrap_or_default());
    let due = f
        .due
        .filter(|d| !d.trim().is_empty())
        .map(|d| d.trim().to_string());
    let assignee = f.assignee.unwrap_or_default().trim().to_string();
    let attachments = parse_attachments(&f.attachments)?;
    st.kanban.update(|file| {
        let (ci, ri) = find_card(file, &id).ok_or_else(|| anyhow::anyhow!("card not found"))?;
        let c = &mut file.columns[ci].cards[ri];
        c.title = title;
        c.contents = contents;
        c.color = color;
        c.tags = tags;
        c.due = due;
        c.assignee = assignee;
        c.attachments = attachments;
        // One timestamp for the card and its column: both changed.
        let now = now_iso();
        c.updated_at = now.clone();
        file.columns[ci].updated_at = now;
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

async fn delete_card(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    // v0.0.30 §undo-delete: stash the WHOLE card (contents, colour,
    // tags, due, assignee, attachments) + its column and slot
    // BEFORE removing it, so the Undo toast can put it back exactly.
    // The stash happens before the mutation on purpose — a failed
    // delete leaves an orphan entry that expires in 5 minutes and
    // nobody ever sees the token for.
    let (card, column_id, index) = {
        let file = st.kanban.get();
        let (ci, ri) = find_card(&file, &id).ok_or_else(|| anyhow::anyhow!("card not found"))?;
        (file.columns[ci].cards[ri].clone(), file.columns[ci].id.clone(), ri)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-card",
        &card.title,
        serde_json::to_value(&card)?,
        serde_json::json!({ "column_id": column_id, "index": index }),
    )?;
    st.kanban.update(|file| {
        let (ci, ri) = find_card(file, &id).ok_or_else(|| anyhow::anyhow!("card not found"))?;
        file.columns[ci].cards.remove(ri);
        file.columns[ci].updated_at = now_iso();
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &card.title), board_markup(&st.kanban.get(), &v)))
}

/// POST /kanban/cards/{id}/clone — duplicate a card into the same
/// column, right after the original (v3.6: the Clone button in the
/// card edit modal). Logged-in users only. TRUE-CLONE RULE: the
/// copy is a struct clone, so it carries every user-visible field
/// and state flag — contents, colour, attachments, tags, due date
/// — with only a new id, " (copy)" in its title, and fresh
/// created/updated stamps.
async fn clone_card(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    st.kanban.update(|file| {
        let (ci, ri) = find_card(file, &id).ok_or_else(|| anyhow::anyhow!("card not found"))?;
        let mut copy = file.columns[ci].cards[ri].clone();
        copy.id = new_id();
        copy.title = format!("{} (copy)", copy.title);
        // The copy is a new card: fresh created AND updated stamps.
        let now = now_iso();
        copy.created_at = now.clone();
        copy.updated_at = now.clone();
        file.columns[ci].cards.insert(ri + 1, copy);
        file.columns[ci].updated_at = now;
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

#[derive(Deserialize)]
struct MoveForm {
    column_id: String,
    /// Insert the card immediately before this card (in the destination
    /// column), or at the end of the column when null. Same shape as
    /// the board's post move (`POST /panels/board/posts/{id}/move`).
    before: Option<String>,
}

/// POST /kanban/cards/{id}/move — drag-and-drop target for cards.
/// Logged-in users only. Moves the card to another column and/or
/// re-orders it within its column, server-side.
async fn move_card(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Json(f): Json<MoveForm>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    st.kanban.update(|file| {
        let mut card = None;
        let mut src_col: Option<usize> = None;
        for (idx, col) in file.columns.iter_mut().enumerate() {
            if let Some(i) = col.cards.iter().position(|c| c.id == id) {
                card = Some(col.cards.remove(i));
                src_col = Some(idx);
                break;
            }
        }
        let mut card = card.ok_or_else(|| anyhow::anyhow!("card not found"))?;
        // A drag is a change to the card and to both columns it touches.
        let now = now_iso();
        card.updated_at = now.clone();
        if let Some(s) = src_col {
            file.columns[s].updated_at = now.clone();
        }
        let dest = file
            .columns
            .iter_mut()
            .find(|c| c.id == f.column_id)
            .ok_or_else(|| anyhow::anyhow!("column not found"))?;
        let at = match &f.before {
            Some(b) => dest
                .cards
                .iter()
                .position(|c| &c.id == b)
                .unwrap_or(dest.cards.len()),
            None => dest.cards.len(),
        };
        dest.cards.insert(at, card);
        dest.updated_at = now;
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

// ---------------------------------------------------------------------------
// columns
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct ColumnForm {
    title: String,
    #[serde(default)]
    color: Option<String>,
}

async fn create_column(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<ColumnForm>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let title = f.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The column needs a title."));
    }
    let color = normalise_color(f.color.as_deref().unwrap_or(""))?;
    st.kanban.update(|file| {
        file.columns.push(KanbanColumn {
            id: new_id(),
            title,
            cards: vec![],
            color,
            updated_at: now_iso(),
        });
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

/// GET /kanban/columns/{id}/edit — the column edit form in #modal.
async fn edit_column_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let col = file
        .columns
        .iter()
        .find(|c| c.id == id)
        .ok_or_else(|| AppError::not_found("column not found"))?;
    Ok(column_form(
        &format!("/kanban/columns/{id}"),
        Some(col),
        "Edit column",
    ))
}

/// POST /kanban/columns/{id} — rename the column and/or change
/// its colour. Logged-in users only.
async fn update_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<ColumnForm>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let title = f.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The column needs a title."));
    }
    let color = normalise_color(f.color.as_deref().unwrap_or(""))?;
    st.kanban.update(|file| {
        let col = file
            .columns
            .iter_mut()
            .find(|c| c.id == id)
            .ok_or_else(|| anyhow::anyhow!("column not found"))?;
        col.title = title;
        col.color = color;
        col.updated_at = now_iso();
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

/// POST /kanban/columns/{id}/clone — duplicate a column
/// (TRUE-CLONE RULE: every user-visible field + every state flag
/// is copied, regenerating only id + creation timestamp, and a
/// colliding name gets " (copy)"). DECISION (v0.0.30): the clone
/// is column-ONLY — name + colour, no cards. Cloning the cards
/// too would duplicate every card in the column, which is never
/// what "clone this column" means; a card is cloned from its own
/// Clone button. Logged-in users only.
async fn clone_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    st.kanban.update(|file| {
        let i = file
            .columns
            .iter()
            .position(|c| c.id == id)
            .ok_or_else(|| anyhow::anyhow!("column not found"))?;
        let mut copy = file.columns[i].clone();
        copy.id = new_id();
        copy.cards = vec![];
        let base = copy.title.clone();
        let first = format!("{base} (copy)");
        copy.title = if !file.columns.iter().any(|c| c.title == first) {
            first
        } else {
            let mut n = 2;
            loop {
                let cand = format!("{base} (copy {n})");
                if !file.columns.iter().any(|c| c.title == cand) {
                    break cand;
                }
                n += 1;
            }
        };
        copy.updated_at = now_iso();
        file.columns.insert(i + 1, copy);
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

async fn delete_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<(HeaderMap, Markup), AppError> {
    if !v.is_admin() {
        return Err(AppError::forbidden());
    }
    // v0.0.30 §undo-delete: a column delete takes its cards with
    // it, so the stash is the whole column struct (cards included)
    // + its slot — one Undo brings the column AND its cards back.
    let (column, index) = {
        let file = st.kanban.get();
        let Some(i) = file.columns.iter().position(|c| c.id == id) else {
            return Err(AppError::not_found("column not found"));
        };
        (file.columns[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-column",
        &column.title,
        serde_json::to_value(&column)?,
        serde_json::json!({ "index": index }),
    )?;
    st.kanban.update(|file| {
        let Some(i) = file.columns.iter().position(|c| c.id == id) else {
            anyhow::bail!("column not found");
        };
        file.columns.remove(i);
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &column.title), board_markup(&st.kanban.get(), &v)))
}

#[derive(Deserialize)]
struct ColumnMoveForm {
    /// Insert the column immediately before this column, or at the end
    /// when null. Same shape as the card move.
    before: Option<String>,
}

/// POST /kanban/columns/{id}/move — drag-and-drop target for columns.
/// Logged-in users only. Re-orders the column server-side.
async fn move_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Json(f): Json<ColumnMoveForm>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    // Dropping a column on itself is a no-op (kanban.ts never sends
    // it, but a stray request must not move the column to the end).
    if f.before.as_deref() == Some(id.as_str()) {
        return Ok(board_markup(&st.kanban.get(), &v));
    }
    st.kanban.update(|file| {
        let Some(i) = file.columns.iter().position(|c| c.id == id) else {
            anyhow::bail!("column not found");
        };
        let mut col = file.columns.remove(i);
        // A drag is a change to the column itself.
        col.updated_at = now_iso();
        let at = match &f.before {
            Some(b) => file
                .columns
                .iter()
                .position(|c| &c.id == b)
                .unwrap_or(file.columns.len()),
            None => file.columns.len(),
        };
        file.columns.insert(at, col);
        Ok(())
    })?;
    Ok(board_markup(&st.kanban.get(), &v))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// v0.0.30: a colour is "" (none) or exactly #rrggbb —
    /// anything else is refused, so a hand-posted value can never
    /// smuggle a style string into the stored colour.
    #[test]
    fn colour_validation_accepts_only_hex_or_empty() {
        assert!(valid_color(""));
        assert!(valid_color("#e5484d"));
        assert!(valid_color("#3E63DD"));
        assert!(!valid_color("#e54"), "short hex is not a card colour");
        assert!(!valid_color("red"), "named colours are not card colours");
        assert!(!valid_color("#e5484d; background:red"), "no smuggling");
        assert!(!valid_color("javascript:alert(1)"));
        assert!(normalise_color("  #e5484d ").unwrap() == "#e5484d", "whitespace is trimmed");
        assert!(normalise_color("nope").is_err());
    }

    /// v0.0.30: Contents keeps the board's formatting (bold,
    /// lists, links, coloured spans) and loses everything else —
    /// scripts, event handlers, and any style that is not a plain
    /// `color:` declaration.
    #[test]
    fn contents_sanitiser_keeps_formatting_and_colour_only() {
        let clean = sanitize_html("<p>Hello <strong>bold</strong> and <span style=\"color: #e5484d\">red</span></p>");
        assert!(clean.contains("<strong>bold</strong>"), "bold survives: {clean}");
        assert!(clean.contains("color: #e5484d"), "text colour survives: {clean}");
        let stripped = sanitize_html("<p onclick=\"alert(1)\">x</p><script>alert(1)</script><span style=\"position:fixed;inset:0;background:red\">y</span>");
        assert!(!stripped.contains("script"), "scripts are stripped: {stripped}");
        assert!(!stripped.contains("onclick"), "event handlers are stripped: {stripped}");
        assert!(!stripped.contains("position"), "positioning styles are stripped: {stripped}");
        assert!(!stripped.contains("background"), "background styles are stripped: {stripped}");
        let rgb = sanitize_html("<span style=\"color: rgb(10, 20, 30)\">c</span>");
        assert!(rgb.contains("color: rgb(10, 20, 30)"), "rgb() colours survive: {rgb}");
        let empty = sanitize_html("");
        assert_eq!(empty, "");
    }
}
