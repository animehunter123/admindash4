

//! Kanban board page (`/kanban`, SPEC §8).
//!
//! PUBLIC READ-ONLY: anonymous visitors can SEE the board (the page and
//! the `GET /kanban/board` fragment need no login). Two modes
//! (v0.0.75, same as the Message Board): kanban read/write in
//! Manage -> Role access may do everything here, column delete
//! included; read-only/anonymous may only look (writes 403/401,
//! no edit handles rendered).
//!
//! Storage (corrected in v0.0.37): the kanban data lives in the
//! SINGLE data file (`data/admindash4.json`, its `kanban` section)
//! via `JsonStore::section` — there is no separate `kanban.json`
//! file at runtime (the old doc comment claiming one was stale).
//! The store field this module expects on `AppState` is `kanban`.
//!
//! v0.0.37: MULTIPLE BOARDS. `KanbanFile.boards` holds one
//! `KanbanBoard` per board (own columns/cards); the page shows a
//! subnav with one tab per board, like CopyPasta's. Board
//! create/clone/delete live at `/kanban/boards…`; card/column
//! handlers take an optional `board` query / `board_id` form field
//! and default to the FIRST board, so every pre-v0.0.37 URL and
//! form keeps working on the first board. The v22 -> v23 schema
//! step wraps a legacy single board (`kanban.columns`) as
//! boards[0] ("Main Board"); `KanbanFile::effective_boards` does
//! the same fold on read for an un-migrated file.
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
    model::{AttachmentKind, CardAttachment, KanbanBoard, KanbanCard, KanbanColumn, KanbanFile, new_id, now_iso, short_time},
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
        // v0.0.37: multiple boards.
        .route("/kanban/boards", post(create_board))
        .route("/kanban/boards/{id}/edit", get(edit_board_form))
        .route("/kanban/boards/{id}", post(update_board).delete(delete_board))
        .route("/kanban/boards/{id}/clone", post(clone_board))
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
            crate::i18n::t("kanban.err_bad_color"),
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
        return Err(AppError::bad(crate::i18n::t("kanban.err_too_many_attachments")));
    }
    let mut out = Vec::with_capacity(raw.len());
    for s in raw {
        let a: CardAttachment =
            serde_json::from_str(s).map_err(|_| AppError::bad(crate::i18n::t("kanban.err_bad_attachment")))?;
        if !a.url.starts_with("/uploads/") || a.url.contains("..") || a.name.trim().is_empty() || a.name.len() > 200 {
            return Err(AppError::bad(crate::i18n::t("kanban.err_bad_attachment")));
        }
        out.push(a);
    }
    Ok(out)
}

fn require_login(v: &Viewer) -> Result<(), AppError> {
    // v0.0.73: logged in AND the kanban row is read/write.
    if v.can_write("kanban") {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

/// Locate a card in ONE board: (column index, card index).
fn find_card(board: &KanbanBoard, id: &str) -> Option<(usize, usize)> {
    for (ci, col) in board.columns.iter().enumerate() {
        if let Some(ri) = col.cards.iter().position(|c| c.id == id) {
            return Some((ci, ri));
        }
    }
    None
}

/// v0.0.37: the board a request means — the one named by `want`
/// when it exists, otherwise the FIRST board. Returns a clone.
fn selected_board(file: &KanbanFile, want: Option<&str>) -> KanbanBoard {
    let boards = file.effective_boards();
    if let Some(w) = want {
        if let Some(b) = boards.iter().find(|b| b.id == w) {
            return b.clone();
        }
    }
    boards.into_iter().next().unwrap_or_default()
}

/// v0.0.37: mutable access to the selected board inside an
/// update closure (normalises legacy columns into boards first).
/// v0.0.41: returns None when the file has NO boards at all
/// (the user deleted the last one) — callers bail with
/// "board not found" instead of panicking on `boards[0]` or
/// resurrecting a phantom board.
fn board_mut<'a>(file: &'a mut KanbanFile, want: Option<&str>) -> Option<&'a mut KanbanBoard> {
    file.normalise_boards();
    if file.boards.is_empty() {
        return None;
    }
    let idx = want
        .and_then(|w| file.boards.iter().position(|b| b.id == w))
        .unwrap_or(0);
    file.boards.get_mut(idx)
}

/// v0.0.37: re-render the selected board fragment.
/// v0.0.41: with no boards at all, the fragment is the empty
/// state (a default board must never be rendered as a phantom).
fn render_board(st: &AppState, v: &Viewer, want: Option<&str>) -> Markup {
    let file = st.kanban.get();
    match selected_board_opt(&file, want) {
        Some(board) => board_markup(&board, v),
        None => no_boards_markup(v),
    }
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
/// v0.0.44: the palette names are swatch tooltips — translated
/// here (the name itself still keys the CSS class in the markup
/// below, so it is never translated there).
fn color_title(name: &str) -> String {
    match name {
        "None" => crate::i18n::t("kanban.color_none"),
        "Red" => crate::i18n::t("kanban.color_red"),
        "Orange" => crate::i18n::t("kanban.color_orange"),
        "Yellow" => crate::i18n::t("kanban.color_yellow"),
        "Green" => crate::i18n::t("kanban.color_green"),
        "Blue" => crate::i18n::t("kanban.color_blue"),
        "Purple" => crate::i18n::t("kanban.color_purple"),
        "Pink" => crate::i18n::t("kanban.color_pink"),
        _ => name.to_string(),
    }
}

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
                    label.kanban-swatch title=(color_title(name)) {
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
                (crate::i18n::t("kanban.custom_color")) input type="color" data-color-picker value=(picker_value) title=(crate::i18n::t("kanban.pick_color"));
            }
        }
    }
}

fn card_markup(c: &KanbanCard, can_edit: bool, board_id: &str) -> Markup {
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
                span.kanban-grip title=(crate::i18n::t("kanban.drag_card")) { (icon("grip-vertical")) }
            }
            // Clicking the body opens the edit form in #modal — logged
            // in only; anonymous visitors get a plain, inert body.
            div.kanban-card-body.editable[can_edit]
                hx-get=[can_edit.then(|| format!("/kanban/cards/{}/edit?board={}", c.id, board_id))]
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
                        @if !due.is_empty() { span.kanban-due title=(crate::i18n::t("kanban.due_date_title")) { (crate::i18n::tf("kanban.due", &[("date", due)])) } }
                        @if !c.assignee.is_empty() { span.kanban-assignee title=(crate::i18n::t("kanban.assignee")) { (c.assignee) } }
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
                                a.kanban-file href=(a.url) download=(a.name) title=(crate::i18n::tf("kanban.download_file", &[("name", &a.name)])) {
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
                        data-confirm-title=(crate::i18n::t("kanban.delete_card_q"))
                        data-confirm-message=(crate::i18n::tf("kanban.delete_card_msg", &[("title", &c.title)]))
                        title=(crate::i18n::t("kanban.delete_card")) { (icon("x")) }
                }
            }
        }
    }
}

/// The whole board: columns + the add-column form. This is both the
/// content of `#kanban-board` on the full page and the `GET
/// /kanban/board` fragment (kanban.ts swaps it in after a drag-move or
/// a save, preserving the board's horizontal scroll).
fn board_markup(board: &KanbanBoard, v: &Viewer) -> Markup {
    let can_edit = v.can_write("kanban");
    let board_id = board.id.clone();
    html! {
        div.kanban-board data-board-id=(board_id) {
            @for col in &board.columns {
                // Column colour: same CSS-variable pattern as the
                // card (kanban.css turns it into the header accent).
                @let col_style = if col.color.is_empty() { None } else { Some(format!("--kanban-column-color:{};", col.color)) };
                section.kanban-column data-column-id=(col.id) style=[col_style] {
                    // v0.0.49 (item 3): title on its OWN full-width line
                    // BELOW the grip/actions toolbar row — previously
                    // grip | H2 | actions shared one flex row and the
                    // H2 was crushed/ellipsised between them.
                    header.kanban-column-head {
                        div.kanban-column-toolbar {
                        @if can_edit {
                            span.kanban-column-grip title=(crate::i18n::t("kanban.drag_column")) { (icon("grip-vertical")) }
                        }
                        span.kanban-column-actions {
                            @if can_edit {
                                button.btn.small.kanban-add type="button"
                                    hx-get=(format!("/kanban/cards/new?column_id={}&board={}", col.id, board_id))
                                    hx-target="#modal-body"
                                    title=(crate::i18n::tf("kanban.add_card_to", &[("title", &col.title)])) { (icon("plus")) (crate::i18n::t("kanban.add_card")) }
                                // v0.0.30: edit the column (rename,
                                // colour, clone). A button, so the
                                // column-drag mousedown (which
                                // refuses drags starting on a button)
                                // never swallows the click.
                                button.btn.small type="button"
                                    hx-get=(format!("/kanban/columns/{}/edit?board={}", col.id, board_id))
                                    hx-target="#modal-body"
                                    data-kanban-edit-column=(col.id)
                                    title=(crate::i18n::tf("kanban.edit_column_title", &[("title", &col.title)])) { (icon("pencil")) }
                            }
                            @if can_edit {
                                // v0.0.75: column delete follows the
                                // kanban matrix row, like card/board
                                // delete already did (was admin-only).
                                // No htmx delete/confirm attributes: kanban.ts asks
                                // window.EUConfirm first, then DELETEs.
                                button.btn.small type="button"
                                    data-kanban-delete-column=(col.id)
                                    data-confirm-title=(crate::i18n::t("kanban.delete_column_q"))
                                    data-confirm-message=(crate::i18n::tf("kanban.delete_column_msg", &[("title", &col.title)]))
                                    title=(crate::i18n::t("kanban.delete_column")) { (icon("x")) }
                            }
                        }
                        }
                        h2.kanban-column-title { (col.title) " " span.kanban-count { "(" (col.cards.len()) ")" } }
                    }
                    div.kanban-cards data-column-id=(col.id) {
                        @for card in &col.cards { (card_markup(card, can_edit, &board_id)) }
                        @if col.cards.is_empty() { p.kanban-empty.muted { (crate::i18n::t("kanban.no_cards")) } }
                    }
                }
            }
            @if can_edit {
                // Plain form, submitted by kanban.ts via fetch (see the
                // module docs: an htmx save from #modal would reload
                // the page, and the fragment swap must preserve scroll).
                // v0.0.57 (item 1): column names are unique within
                // the board — the live check flags a duplicate in red
                // as you type; the server refuses it as the backstop.
                @let col_dup_titles = column_dup_titles_json(board, None);
                form.kanban-add-column data-kanban-add-column method="post" action="/kanban/columns" {
                    input type="hidden" name="board_id" value=(board_id);
                    input name="title" placeholder=(crate::i18n::t("kanban.new_column_placeholder")) maxlength="80" required data-dup-titles=(col_dup_titles) aria-label=(crate::i18n::t("kanban.new_column_title"));
                    button.btn.small type="submit" { (icon("plus")) (crate::i18n::t("kanban.add_column")) }
                }
            }
        }
    }
}

fn card_form(action: &str, column_id: &str, card: Option<&KanbanCard>, heading: &str, board_id: &str) -> Markup {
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
                    p.muted { (crate::i18n::t("kanban.last_changed")) (short_time(&c.updated_at)) }
                }
            }
            input type="hidden" name="column_id" value=(column_id);
            input type="hidden" name="board_id" value=(board_id);
            // v0.0.33 autofocus sweep: Title carries `autofocus` so
            // the #modal first-field focus (app.ts
            // focusDialogFirstField) lands here, not on the first
            // button — the new-card modal used to open focused on a
            // button. (The attribute alone would not do it: it only
            // fires on page load, and this form arrives by htmx.)
            label { (crate::i18n::t("kanban.field_title")) input name="title" maxlength="200" required autofocus data-select-all value=(title); }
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
            label { (crate::i18n::t("kanban.contents"))
                div.editor data-editor data-kanban="1" data-hidden-name="contents"
                    data-upload-url="/api/uploads" data-initial-html=(sanitize_html(&contents)) { (crate::i18n::t("kanban.loading_editor")) }
                input type="hidden" name="contents" value=(contents);
            }
            (color_field(&crate::i18n::t("kanban.color_label"), "color", &color))
            label { (crate::i18n::t("kanban.tags_label")) input name="tags" value=(tags) placeholder="e.g. servers, urgent"; }
            label { (crate::i18n::t("kanban.due_date")) input type="date" name="due" value=(due); }
            label { (crate::i18n::t("kanban.assignee")) input name="assignee" maxlength="80" value=(assignee) placeholder=(crate::i18n::t("kanban.assignee_placeholder")); }
            // Existing attachments: one hidden JSON input each, so a
            // save round-trips them unchanged. The ✕ removes the row
            // (and its hidden input) — kanban.ts handles the click.
            div.kanban-attachments-edit data-attachments {
                @for a in &attachments {
                    div.kanban-attachment-row data-attachment-row {
                        input type="hidden" name="attachments" value=(serde_json::to_string(a).unwrap_or_default());
                        span.kanban-attachment-name { (a.name) }
                        span.muted { "(" (a.kind.label()) ")" }
                        button.icon-btn type="button" data-remove-attachment title=(crate::i18n::t("kanban.remove_attachment")) { (icon("x")) }
                    }
                }
            }
            label {
                (crate::i18n::t("kanban.attachments"))
                input type="file" name="files" multiple accept="image/*,.pdf,.txt,.md,.csv,.zip";
            }
            p.muted { (crate::i18n::t("kanban.attachments_hint")) }
            p.error data-form-error hidden {}
            div.actions {
                span.actions-left {
                    @if let Some(c) = card {
                        button.btn type="button" data-action="clone-item" data-url=(format!("/kanban/cards/{}/clone?board={}", c.id, board_id)) data-method="post" title=(crate::i18n::t("kanban.clone_card_title")) { (icon("copy")) (crate::i18n::t("kanban.clone")) }
                        // v0.0.51 (item 1): carry ?board= like Clone
                        // above — without it delete_card looked the
                        // card up on the FIRST board and 400'd on
                        // every other board.
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/kanban/cards/{}?board={}", c.id, board_id)) data-method="delete" title=(crate::i18n::t("kanban.delete_card")) { (icon("trash-2")) (crate::i18n::t("kanban.delete")) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("kanban.save")) }
                    button.btn type="button" data-action="close-dialog" { (crate::i18n::t("kanban.cancel")) }
                }
            }
        }
    }
}

/// v0.0.30: the column edit form (rename, colour, clone). Same
/// plain-form-via-fetch shape as the card form, so a save swaps
/// the board fragment in and closes #modal itself — kanban.ts
/// listens for `data-kanban-column-form`.
/// v0.0.57 (item 1): `dup_titles` is the board's other column
/// names as JSON (the column being edited excluded) for the live
/// duplicate check; the server refuses it too (update_column).
fn column_form(action: &str, col: Option<&KanbanColumn>, heading: &str, board_id: &str, dup_titles: &str) -> Markup {
    let (title, color) = match col {
        Some(c) => (c.title.clone(), c.color.clone()),
        None => (String::new(), String::new()),
    };
    html! {
        form.kanban-form data-kanban-column-form method="post" action=(action) {
            h2.modal-title { (heading) }
            input type="hidden" name="board_id" value=(board_id);
            @if let Some(c) = col {
                @if !c.updated_at.is_empty() {
                    p.muted { (crate::i18n::t("kanban.last_changed")) (short_time(&c.updated_at)) }
                }
            }
            // v0.0.33 autofocus sweep: same `autofocus` on Title as
            // the card form (see above) — the column edit form
            // opens in #modal too.
            // v0.0.41: data-select-all when EDITING (an existing
            // column's name is selected whole, like the board
            // rename); a NEW column's empty field has nothing to
            // select, so the attribute is only rendered then.
            label { (crate::i18n::t("kanban.field_title")) input name="title" maxlength="80" required autofocus data-select-all=[col.is_some().then_some("")] data-dup-titles=(dup_titles) value=(title); }
            (color_field(&crate::i18n::t("kanban.color_label"), "color", &color))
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
                        button.btn type="button" data-kanban-clone-column=(c.id) title=(crate::i18n::t("kanban.clone_column_title")) { (icon("copy")) (crate::i18n::t("kanban.clone_column")) }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("kanban.save")) }
                    button.btn type="button" data-action="close-dialog" { (crate::i18n::t("kanban.cancel")) }
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// page + fragment
// ---------------------------------------------------------------------------

#[derive(Deserialize, Default)]
struct BoardQuery {
    board: Option<String>,
}

/// v0.0.41: the board a request means, as an Option — None
/// when the file has no boards at all (the user deleted the
/// last one; the page then shows the empty state instead of a
/// board). `selected_board` below keeps the old never-None
/// shape for the form handlers that 404 on an id mismatch.
fn selected_board_opt(file: &KanbanFile, want: Option<&str>) -> Option<KanbanBoard> {
    let boards = file.effective_boards();
    if let Some(w) = want {
        if let Some(b) = boards.iter().find(|b| b.id == w) {
            return Some(b.clone());
        }
    }
    boards.into_iter().next()
}

/// v0.0.41: the zero-boards empty state — the friendly
/// starting point after the last board is deleted (or on a
/// file that never had one). The New board form in the
/// toolbar above is the way out for logged-in users.
/// v0.0.42: this renders INSIDE the #kanban-board wrapper
/// (page() and boards_page_fragment both) — the wrapper's
/// presence is what lets kanban.ts bind its submit handler,
/// which is the whole fix for the empty-state white screen.
fn no_boards_markup(v: &Viewer) -> Markup {
    html! {
        div.kanban-empty {
            h2 { (crate::i18n::t("kanban.no_boards")) }
            p.muted {
                @if v.can_write("kanban") {
                    (crate::i18n::t("kanban.no_boards_login"))
                } @else {
                    (crate::i18n::t("kanban.no_boards_anon"))
                }
            }
        }
    }
}

/// v0.0.37: the boards subnav. v0.0.39 layout (Figa's ask): the
/// board CONTROL toolbar (New board / Rename / Clone / Delete)
/// is the FIRST row; the board LIST is a SECOND row below it,
/// centred, one tab per board — and the SELECTED board's tab is
/// highlighted yellow so it is unmistakable which board the
/// toolbar acts on.
/// v0.0.41: `current` is an Option — with zero boards the
/// toolbar keeps only the New board form (there is nothing to
/// rename/clone/delete) and the tab row is omitted. The Delete
/// button is NO LONGER hidden for a single board: until this
/// version `boards.len() > 1` gated it (mirroring the old
/// last-board refusal in `delete_board`), so a one-board
/// kanban appeared to have no Delete board button anywhere —
/// Figa's report. Deleting the last board is allowed now and
/// lands on the empty state above.
/// v0.0.56 (item 1) — the board names the live duplicate check
/// compares against, as a JSON array for the form's
/// `data-dup-titles` attribute. `exclude` is the board being
/// renamed (its own name never counts against it).
fn dup_titles_json(file: &KanbanFile, exclude: Option<&str>) -> String {
    let titles: Vec<&str> = file
        .boards
        .iter()
        .filter(|b| exclude.map(|x| b.id != x).unwrap_or(true))
        .map(|b| b.title.as_str())
        .collect();
    serde_json::to_string(&titles).unwrap_or_else(|_| "[]".to_string())
}

/// v0.0.57 (item 1) — the same shape for COLUMN names, scoped to
/// one board: two columns called "Doing" on the same board are one
/// too many (cards may still share names — that rule is unchanged).
/// `exclude` is the column being edited (its own title never
/// counts against it).
fn column_dup_titles_json(board: &KanbanBoard, exclude: Option<&str>) -> String {
    let titles: Vec<&str> = board
        .columns
        .iter()
        .filter(|c| exclude.map(|x| c.id != x).unwrap_or(true))
        .map(|c| c.title.as_str())
        .collect();
    serde_json::to_string(&titles).unwrap_or_else(|_| "[]".to_string())
}

fn boards_subnav(file: &KanbanFile, current: Option<&KanbanBoard>, v: &Viewer) -> Markup {
    let boards = file.effective_boards();
    // v0.0.56 (item 1): board names are unique — the live check
    // (app.ts `data-dup-titles`) flags a duplicate in red as you
    // type; the server refuses it as the backstop.
    let dup_titles = dup_titles_json(file, None);
    html! {
        div.cp-subnav.kanban-subnav data-kanban-subnav {
            @if v.can_write("kanban") {
                // Row 1: the control toolbar (v0.0.38: the four
                // board actions in ONE no-wrap row with its own
                // tinted box; v0.0.39: the row now comes FIRST).
                div.kanban-board-toolbar {
                    span.cp-nav-group.kanban-board-actions {
                        form.kanban-new-board method="post" action="/kanban/boards" data-kanban-new-board {
                            input name="title" placeholder=(crate::i18n::t("kanban.new_board_placeholder")) maxlength="80" required data-dup-titles=(dup_titles) aria-label=(crate::i18n::t("kanban.new_board_title"));
                            button.btn.small.primary type="submit" { (icon("plus")) (crate::i18n::t("kanban.new_board")) }
                        }
                        @if let Some(current) = current {
                            button.btn.small type="button" hx-get=(format!("/kanban/boards/{}/edit", current.id)) hx-target="#modal-body" title=(crate::i18n::t("kanban.rename_board_title")) { (icon("pencil")) (crate::i18n::t("kanban.rename")) }
                            button.btn.small type="button" data-kanban-clone-board=(current.id) title=(crate::i18n::t("kanban.clone_board_title")) { (icon("copy")) (crate::i18n::t("kanban.clone_board")) }
                            button.btn.small.danger type="button" data-kanban-delete-board=(current.id)
                                data-confirm-title=(crate::i18n::t("kanban.delete_board_q"))
                                data-confirm-message=(crate::i18n::tf("kanban.delete_board_msg", &[("title", &current.title)]))
                                title=(crate::i18n::t("kanban.delete_board_title")) { (icon("x")) (crate::i18n::t("kanban.delete_board")) }
                        }
                    }
                }
            }
            // Row 2: the board list, centred. The current board's
            // tab carries .kanban-board-tab.active (the yellow
            // highlight in kanban.css). (No .btn.small shorthand
            // on the tab: maud emits a shorthand class AND a
            // class= attribute as TWO class attributes, and
            // browsers honour only the first — the active tab
            // silently lost its styling in v0.0.37, found by the
            // v0.0.38 kanban-boards-browser suite.)
            @if !boards.is_empty() {
                div.kanban-board-list role="tablist" aria-label=(crate::i18n::t("kanban.boards_label")) {
                    @for b in &boards {
                        a href=(format!("/kanban?board={}", b.id)) class=(if Some(&b.id) == current.map(|c| &c.id) { "btn small kanban-board-tab active" } else { "btn small kanban-board-tab" }) data-kanban-board-tab=(b.id) aria-current=[(Some(&b.id) == current.map(|c| &c.id)).then_some("page")] { (b.title) }
                    }
                }
            }
        }
    }
}

async fn page(State(st): State<AppState>, v: Viewer, Query(q): Query<BoardQuery>) -> Response {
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
    // v0.0.41: Option — a file with no boards renders the
    // subnav (New board form) + the empty state, not a board.
    let current_board = selected_board_opt(&file, q.board.as_deref());
    let ver = &st.cfg.version;
    let page_title = crate::i18n::t("kanban.title");
    layout::shell(
        &st,
        &v,
        Shell { title: &page_title, current: "/kanban", search_index: None, async_css: false, frame_page: false },
        html! {
            // `main.wide`: the kanban page uses the full width of the
            // main column (kanban.css lifts the 900px cap for this
            // page only — the shell CSS in app.css is untouched).
            main.wide {
                div.panel-head {
                    h1 { (crate::i18n::t("kanban.title")) }
                    span.actions { a.btn.small href="/" { (crate::i18n::t("kanban.home")) } }
                }
                p.muted {
                    (crate::i18n::t("kanban.intro_1"))
                    (crate::i18n::t("kanban.intro_2"))
                    (crate::i18n::t("kanban.intro_3"))
                }
                @if !v.logged_in() {
                    p.muted { (crate::i18n::t("kanban.intro_anon")) }
                }
                // v0.0.52 (item 1): the shared 2×2-accurate
                // visibility notice (layout::vis_banner).
                @if v.can_edit() { (crate::layout::vis_banner(&vis, "Kanban")) }
                (boards_subnav(&file, current_board.as_ref(), &v))
                // v0.0.42: the #kanban-board wrapper is ALWAYS
                // rendered, even with zero boards — kanban.ts
                // initKanban() early-returns when the element is
                // absent, and that early return used to skip the
                // document-level New-board submit handler too, so
                // creating the first board from the empty state
                // fell back to a plain form navigation onto the
                // POST's fragment response (an unstyled white
                // page — Figa's report). The empty state now
                // renders INSIDE the wrapper.
                div id="kanban-board" {
                    @if let Some(current) = &current_board {
                        (board_markup(current, &v))
                    } @else {
                        (no_boards_markup(&v))
                    }
                }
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
async fn board_fragment(State(st): State<AppState>, v: Viewer, Query(q): Query<BoardQuery>) -> Response {
    let vis = st.app_visibility("kanban");
    if vis.is_off() {
        return (
            StatusCode::NOT_FOUND,
            crate::i18n::t("kanban.err_off"),
        )
            .into_response();
    }
    if !vis.reachable_for(v.logged_in()) {
        return (
            StatusCode::NOT_FOUND,
            crate::i18n::t("kanban.err_unavailable"),
        )
            .into_response();
    }
    render_board(&st, &v, q.board.as_deref()).into_response()
}

// ---------------------------------------------------------------------------
// cards
// ---------------------------------------------------------------------------

#[derive(Deserialize, Default)]
struct NewCardQuery {
    column_id: Option<String>,
    board: Option<String>,
}

async fn new_card_form(
    State(st): State<AppState>,
    v: Viewer,
    Query(q): Query<NewCardQuery>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let board = selected_board(&file, q.board.as_deref());
    let column_id = q
        .column_id
        .filter(|id| board.columns.iter().any(|c| &c.id == id))
        .or_else(|| board.columns.first().map(|c| c.id.clone()))
        .ok_or_else(|| AppError::bad(crate::i18n::t("kanban.err_no_columns")))?;
    Ok(card_form("/kanban/cards", &column_id, None, &crate::i18n::t("kanban.new_card"), &board.id))
}

#[derive(Deserialize)]
struct CardForm {
    board_id: Option<String>,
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
) -> Result<(axum::http::HeaderMap, Markup), AppError> {
    require_login(&v)?;
    let want_board = f.board_id.clone();
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("kanban.err_card_title")));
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
    // v0.0.39: card CREATE gets an undo like everything else —
    // build the card first so its id can be stashed, then insert.
    let now = now_iso();
    let card = KanbanCard {
        id: new_id(),
        title: title.clone(),
        contents,
        color,
        tags,
        due,
        assignee,
        attachments,
        created_at: now.clone(),
        updated_at: now.clone(),
    };
    let board_id = {
        let file = st.kanban.get();
        selected_board(&file, want_board.as_deref()).id.clone()
    };
    let token = crate::trash::stash(
        &st,
        "kanban-card-new",
        &title,
        serde_json::to_value(&card)?,
        serde_json::json!({ "board_id": board_id, "column_id": column_id }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, want_board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let col = board
            .columns
            .iter_mut()
            .find(|c| c.id == column_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.column_not_found")))?;
        col.cards.push(card);
        col.updated_at = now;
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "add"),
        render_board(&st, &v, want_board.as_deref()),
    ))
}

async fn edit_card_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<BoardQuery>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let board = selected_board(&file, q.board.as_deref());
    let (ci, ri) = find_card(&board, &id).ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.card_not_found")))?;
    let col_id = board.columns[ci].id.clone();
    let card = board.columns[ci].cards[ri].clone();
    Ok(card_form(
        &format!("/kanban/cards/{id}"),
        &col_id,
        Some(&card),
        &crate::i18n::t("kanban.edit_card"),
        &board.id,
    ))
}

async fn update_card(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<CardForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    let want_board = f.board_id.clone();
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("kanban.err_card_title")));
    }
    // v0.0.40: card EDIT gets an undo too — stash the WHOLE
    // previous card before touching it (the v0.0.39 sweep added
    // the create stash but missed this handler, and kanban.ts
    // never surfaced either — Figa's "second card saved with no
    // Undo" report). Restore puts the previous card back in
    // place of the edited one (trash.rs "kanban-card-edited").
    let (prev_card, prev_column_id, board_id) = {
        let file = st.kanban.get();
        let board = selected_board(&file, want_board.as_deref());
        let (ci, ri) = find_card(&board, &id).ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.card_not_found")))?;
        (board.columns[ci].cards[ri].clone(), board.columns[ci].id.clone(), board.id.clone())
    };
    let token = crate::trash::stash(
        &st,
        "kanban-card-edited",
        &prev_card.title,
        serde_json::to_value(&prev_card)?,
        serde_json::json!({ "board_id": board_id, "column_id": prev_column_id }),
    )?;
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
        let board = board_mut(file, want_board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let (ci, ri) = find_card(board, &id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.card_not_found")))?;
        let c = &mut board.columns[ci].cards[ri];
        c.title = title.clone();
        c.contents = contents;
        c.color = color;
        c.tags = tags;
        c.due = due;
        c.assignee = assignee;
        c.attachments = attachments;
        // One timestamp for the card and its column: both changed.
        let now = now_iso();
        c.updated_at = now.clone();
        board.columns[ci].updated_at = now;
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "edit"),
        render_board(&st, &v, want_board.as_deref()),
    ))
}

async fn delete_card(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<BoardQuery>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    // v0.0.30 §undo-delete: stash the WHOLE card (contents, colour,
    // tags, due, assignee, attachments) + its column and slot
    // BEFORE removing it, so the Undo toast can put it back exactly.
    // The stash happens before the mutation on purpose — a failed
    // delete leaves an orphan entry that expires in 5 minutes and
    // nobody ever sees the token for.
    let (card, column_id, index, board_id) = {
        let file = st.kanban.get();
        let board = selected_board(&file, q.board.as_deref());
        let (ci, ri) = find_card(&board, &id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.card_not_found")))?;
        let bid = board.id.clone();
        (board.columns[ci].cards[ri].clone(), board.columns[ci].id.clone(), ri, bid)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-card",
        &card.title,
        serde_json::to_value(&card)?,
        serde_json::json!({ "column_id": column_id, "index": index, "board_id": board_id }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, q.board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let (ci, ri) = find_card(board, &id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.card_not_found")))?;
        board.columns[ci].cards.remove(ri);
        board.columns[ci].updated_at = now_iso();
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &card.title), render_board(&st, &v, q.board.as_deref())))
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
    Query(q): Query<BoardQuery>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    // v0.0.40: card CLONE gets an undo — the copy is built first
    // (fresh id) and stashed as "kanban-card-new", whose restore
    // removes exactly that copy; the header action is "clone".
    let (copy, column_id, board_id, at) = {
        let file = st.kanban.get();
        let board = selected_board(&file, q.board.as_deref());
        let (ci, ri) = find_card(&board, &id).ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.card_not_found")))?;
        let mut copy = board.columns[ci].cards[ri].clone();
        copy.id = new_id();
        copy.title = format!("{} (copy)", copy.title);
        let now = now_iso();
        copy.created_at = now.clone();
        copy.updated_at = now;
        (copy, board.columns[ci].id.clone(), board.id.clone(), ri + 1)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-card-new",
        &copy.title,
        serde_json::to_value(&copy)?,
        serde_json::json!({ "board_id": board_id, "column_id": column_id }),
    )?;
    let label = copy.title.clone();
    st.kanban.update(|file| {
        let board = board_mut(file, q.board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let col = board
            .columns
            .iter_mut()
            .find(|c| c.id == column_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.column_not_found")))?;
        let at = at.min(col.cards.len());
        col.cards.insert(at, copy);
        col.updated_at = now_iso();
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &label, "clone"),
        render_board(&st, &v, q.board.as_deref()),
    ))
}

#[derive(Deserialize)]
struct MoveForm {
    #[serde(default)]
    board: Option<String>,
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
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    let want_board = f.board.clone();
    // v0.0.40: card MOVE (drag) gets an undo — remember exactly
    // where the card came from (board, column, index) before the
    // move; the restore (trash.rs "kanban-card-moved") puts it
    // back there from wherever it landed.
    let (card_title, from_column_id, from_index, board_id) = {
        let file = st.kanban.get();
        let board = selected_board(&file, want_board.as_deref());
        let (ci, ri) = find_card(&board, &id).ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.card_not_found")))?;
        (board.columns[ci].cards[ri].title.clone(), board.columns[ci].id.clone(), ri, board.id.clone())
    };
    let token = crate::trash::stash(
        &st,
        "kanban-card-moved",
        &card_title,
        serde_json::json!({ "card_id": id }),
        serde_json::json!({ "board_id": board_id, "from_column_id": from_column_id, "from_index": from_index }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, want_board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let mut card = None;
        let mut src_col: Option<usize> = None;
        for (idx, col) in board.columns.iter_mut().enumerate() {
            if let Some(i) = col.cards.iter().position(|c| c.id == id) {
                card = Some(col.cards.remove(i));
                src_col = Some(idx);
                break;
            }
        }
        let mut card = card.ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.card_not_found")))?;
        // A drag is a change to the card and to both columns it touches.
        let now = now_iso();
        card.updated_at = now.clone();
        if let Some(s) = src_col {
            board.columns[s].updated_at = now.clone();
        }
        // (v0.0.37 fix: the destination column lives in the
        // selected BOARD's columns — the legacy file-level
        // `columns` list is always empty since the boards fold.)
        let dest = board
            .columns
            .iter_mut()
            .find(|c| c.id == f.column_id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.column_not_found")))?;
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
    Ok((
        crate::trash::undo_headers_with_action(&token, &card_title, "drag"),
        render_board(&st, &v, want_board.as_deref()),
    ))
}

// ---------------------------------------------------------------------------
// columns
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct ColumnForm {
    title: String,
    #[serde(default)]
    color: Option<String>,
    #[serde(default)]
    board_id: Option<String>,
}

async fn create_column(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<ColumnForm>,
) -> Result<(axum::http::HeaderMap, Markup), AppError> {
    require_login(&v)?;
    let want_board = f.board_id.clone();
    let title = f.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("kanban.err_column_title")));
    }
    let color = normalise_color(f.color.as_deref().unwrap_or(""))?;
    // v0.0.57 (item 1): column names are unique within the board
    // — the form flags it live while typing; this is the backstop.
    // (CARD names are deliberately NOT checked: two cards in a
    // board may share a name.) Checked BEFORE the undo stash, so a
    // rejected add leaves no orphan trash entry behind.
    {
        let file = st.kanban.get();
        let board = selected_board(&file, want_board.as_deref());
        let existing: Vec<String> = board.columns.iter().map(|c| c.title.clone()).collect();
        if crate::model::dup_found(&existing, &title) {
            return Err(AppError::bad(crate::i18n::tf(
                "kanban.err_column_duplicate",
                &[("title", &title)],
            )));
        }
    }
    // v0.0.39: column CREATE gets an undo too.
    let column = KanbanColumn {
        id: new_id(),
        title: title.clone(),
        cards: vec![],
        color,
        updated_at: now_iso(),
    };
    let board_id = {
        let file = st.kanban.get();
        selected_board(&file, want_board.as_deref()).id.clone()
    };
    let token = crate::trash::stash(
        &st,
        "kanban-column-new",
        &title,
        serde_json::to_value(&column)?,
        serde_json::json!({ "board_id": board_id }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, want_board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        board.columns.push(column);
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "add"),
        render_board(&st, &v, want_board.as_deref()),
    ))
}

/// GET /kanban/columns/{id}/edit — the column edit form in #modal.
async fn edit_column_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<BoardQuery>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let board = selected_board(&file, q.board.as_deref());
    let col = board
        .columns
        .iter()
        .find(|c| c.id == id)
        .ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.column_not_found")))?;
    Ok(column_form(
        &format!("/kanban/columns/{id}"),
        Some(col),
        &crate::i18n::t("kanban.edit_column"),
        &board.id,
        &column_dup_titles_json(&board, Some(&id)),
    ))
}

/// POST /kanban/columns/{id} — rename the column and/or change
/// its colour. Logged-in users only.
async fn update_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<ColumnForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    let want_board = f.board_id.clone();
    let title = f.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("kanban.err_column_title")));
    }
    let color = normalise_color(f.color.as_deref().unwrap_or(""))?;
    // v0.0.57 (item 1): same column-name rule as create — unique
    // within the board, the column itself excluded so saving an
    // unchanged name passes. Checked BEFORE the undo stash below.
    {
        let file = st.kanban.get();
        let board = selected_board(&file, want_board.as_deref());
        let existing: Vec<String> = board
            .columns
            .iter()
            .filter(|c| c.id != id)
            .map(|c| c.title.clone())
            .collect();
        if crate::model::dup_found(&existing, &title) {
            return Err(AppError::bad(crate::i18n::tf(
                "kanban.err_column_duplicate",
                &[("title", &title)],
            )));
        }
    }
    // v0.0.40: column EDIT (rename and/or COLOUR change) gets an
    // undo — stash the previous title + colour before the save
    // (trash.rs "kanban-column-edited").
    let (prev, board_id) = {
        let file = st.kanban.get();
        let board = selected_board(&file, want_board.as_deref());
        let col = board
            .columns
            .iter()
            .find(|c| c.id == id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.column_not_found")))?;
        (serde_json::json!({ "id": col.id, "title": col.title, "color": col.color }), board.id.clone())
    };
    let prev_title = prev.get("title").and_then(|t| t.as_str()).unwrap_or("Column").to_string();
    let token = crate::trash::stash(
        &st,
        "kanban-column-edited",
        &prev_title,
        prev,
        serde_json::json!({ "board_id": board_id }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, want_board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let col = board
            .columns
            .iter_mut()
            .find(|c| c.id == id)
            .ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.column_not_found")))?;
        col.title = title.clone();
        col.color = color;
        col.updated_at = now_iso();
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "edit"),
        render_board(&st, &v, want_board.as_deref()),
    ))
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
    Query(q): Query<BoardQuery>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    // v0.0.40: column CLONE gets an undo — the copy is built
    // first and stashed as "kanban-column-new" (restore removes
    // exactly that copy); the header action is "clone".
    let (copy, board_id, at) = {
        let file = st.kanban.get();
        let board = selected_board(&file, q.board.as_deref());
        let i = board
            .columns
            .iter()
            .position(|c| c.id == id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.column_not_found")))?;
        let mut copy = board.columns[i].clone();
        copy.id = new_id();
        copy.cards = vec![];
        let base = copy.title.clone();
        // v0.0.57 (item 1): the "(copy)" name must be unique under
        // the SAME rule as everywhere else (trim +
        // case-insensitive, model.rs `dup_norm`) — the old exact
        // `==` let "Todo (copy)" collide with "todo (copy)".
        let existing: Vec<String> = board.columns.iter().map(|c| c.title.clone()).collect();
        let first = format!("{base} (copy)");
        copy.title = if !crate::model::dup_found(&existing, &first) {
            first
        } else {
            let mut n = 2;
            loop {
                let cand = format!("{base} (copy {n})");
                if !crate::model::dup_found(&existing, &cand) {
                    break cand;
                }
                n += 1;
            }
        };
        copy.updated_at = now_iso();
        (copy, board.id.clone(), i + 1)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-column-new",
        &copy.title,
        serde_json::to_value(&copy)?,
        serde_json::json!({ "board_id": board_id }),
    )?;
    let label = copy.title.clone();
    st.kanban.update(|file| {
        let board = board_mut(file, q.board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let at = at.min(board.columns.len());
        board.columns.insert(at, copy);
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &label, "clone"),
        render_board(&st, &v, q.board.as_deref()),
    ))
}

async fn delete_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<BoardQuery>,
) -> Result<(HeaderMap, Markup), AppError> {
    // v0.0.75: kanban read/write may delete a column (the old
    // admin-only check was the same leftover as board delete).
    require_login(&v)?;
    // v0.0.30 §undo-delete: a column delete takes its cards with
    // it, so the stash is the whole column struct (cards included)
    // + its slot — one Undo brings the column AND its cards back.
    let (column, index, board_id) = {
        let file = st.kanban.get();
        let board = selected_board(&file, q.board.as_deref());
        let Some(i) = board.columns.iter().position(|c| c.id == id) else {
            return Err(AppError::not_found(crate::i18n::t("kanban.column_not_found")));
        };
        let bid = board.id.clone();
        (board.columns[i].clone(), i, bid)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-column",
        &column.title,
        serde_json::to_value(&column)?,
        serde_json::json!({ "index": index, "board_id": board_id }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, q.board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let Some(i) = board.columns.iter().position(|c| c.id == id) else {
            anyhow::bail!(crate::i18n::t("kanban.column_not_found"));
        };
        board.columns.remove(i);
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &column.title), render_board(&st, &v, q.board.as_deref())))
}

#[derive(Deserialize)]
struct ColumnMoveForm {
    /// Insert the column immediately before this column, or at the end
    /// when null. Same shape as the card move.
    before: Option<String>,
    #[serde(default)]
    board: Option<String>,
}

/// POST /kanban/columns/{id}/move — drag-and-drop target for columns.
/// Logged-in users only. Re-orders the column server-side.
async fn move_column(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Json(f): Json<ColumnMoveForm>,
) -> Result<(HeaderMap, Markup), AppError> {
    require_login(&v)?;
    let want_board = f.board.clone();
    // Dropping a column on itself is a no-op (kanban.ts never sends
    // it, but a stray request must not move the column to the end).
    if f.before.as_deref() == Some(id.as_str()) {
        return Ok((HeaderMap::new(), render_board(&st, &v, want_board.as_deref())));
    }
    // v0.0.40: column MOVE (drag) gets an undo — stash the
    // original index (trash.rs "kanban-column-moved").
    let (col_title, from_index, board_id) = {
        let file = st.kanban.get();
        let board = selected_board(&file, want_board.as_deref());
        let i = board
            .columns
            .iter()
            .position(|c| c.id == id)
            .ok_or_else(|| AppError::not_found(crate::i18n::t("kanban.column_not_found")))?;
        (board.columns[i].title.clone(), i, board.id.clone())
    };
    let token = crate::trash::stash(
        &st,
        "kanban-column-moved",
        &col_title,
        serde_json::json!({ "column_id": id }),
        serde_json::json!({ "board_id": board_id, "from_index": from_index }),
    )?;
    st.kanban.update(|file| {
        let board = board_mut(file, want_board.as_deref()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        let Some(i) = board.columns.iter().position(|c| c.id == id) else {
            anyhow::bail!(crate::i18n::t("kanban.column_not_found"));
        };
        let mut col = board.columns.remove(i);
        // A drag is a change to the column itself.
        col.updated_at = now_iso();
        let at = match &f.before {
            Some(b) => board
                .columns
                .iter()
                .position(|c| &c.id == b)
                .unwrap_or(board.columns.len()),
            None => board.columns.len(),
        };
        board.columns.insert(at, col);
        Ok(())
    })?;
    Ok((
        crate::trash::undo_headers_with_action(&token, &col_title, "drag"),
        render_board(&st, &v, want_board.as_deref()),
    ))
}


// ---------------------------------------------------------------------------
// boards (v0.0.37: multiple kanban boards)
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct BoardForm {
    title: String,
}

/// The page fragment after a board-level change: the subnav plus
/// the selected board, so kanban.ts can swap both in.
/// v0.0.41: after deleting the LAST board there is no board to
/// show — the fragment carries the empty state instead (and no
/// `data-board-id`, so kanban.ts's goBoard lands on plain
/// /kanban, which renders the same empty state).
fn boards_page_fragment(st: &AppState, v: &Viewer, want: Option<&str>) -> Markup {
    let file = st.kanban.get();
    let current = selected_board_opt(&file, want);
    html! {
        (boards_subnav(&file, current.as_ref(), v))
        // v0.0.42: the #kanban-board wrapper wraps the empty
        // state too (see page() — one wrapper, always).
        div id="kanban-board" {
            @if let Some(current) = &current {
                (board_markup(current, v))
            } @else {
                (no_boards_markup(v))
            }
        }
    }
}

/// v0.0.42: is this request a plain browser form NAVIGATION
/// (as opposed to one of kanban.ts's fetches)? Browsers send
/// `Sec-Fetch-Mode: navigate` for a form post that will replace
/// the page and `cors` for fetch(); when the header is absent
/// (old browser) the fetch behaviour is assumed — kanban.ts is
/// the app's own client and always sends it.
fn is_navigate(headers: &HeaderMap) -> bool {
    headers.get("sec-fetch-mode").and_then(|h| h.to_str().ok()) == Some("navigate")
}

/// POST /kanban/boards — create a new, empty board (one starter
/// column). Logged-in only. The new board is stashed as a
/// "kanban-board-new" trash entry BEFORE it exists, so the Undo
/// toast can remove it again (see trash.rs).
async fn create_board(
    State(st): State<AppState>,
    v: Viewer,
    headers: HeaderMap,
    Form(f): Form<BoardForm>,
) -> Result<Response, AppError> {
    require_login(&v)?;
    let title = f.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("kanban.err_board_title")));
    }
    // v0.0.56 (item 1): board names are unique — a second board
    // with the same name (trimmed, case-insensitive) cannot be
    // created. (CARD names are deliberately NOT checked: two
    // cards in a board may share a name.) The form flags it live
    // while typing; this is the backstop.
    {
        let existing: Vec<String> = st.kanban.get().boards.iter().map(|b| b.title.clone()).collect();
        if crate::model::dup_found(&existing, &title) {
            return Err(AppError::bad(crate::i18n::tf(
                "kanban.err_board_duplicate",
                &[("title", &title)],
            )));
        }
    }
    let board = KanbanBoard {
        id: new_id(),
        title: title.clone(),
        columns: vec![KanbanColumn {
            id: new_id(),
            title: "To do".to_string(),
            cards: vec![],
            color: String::new(),
            updated_at: now_iso(),
        }],
    };
    let token = crate::trash::stash(
        &st,
        "kanban-board-new",
        &board.title,
        serde_json::to_value(&board)?,
        serde_json::json!({}),
    )?;
    let bid = board.id.clone();
    st.kanban.update(|file| {
        file.normalise_boards();
        file.boards.push(board);
        Ok(())
    })?;
    // v0.0.42: a plain form submit (JS off / handler unbound)
    // must never LAND on the fragment — redirect to the real
    // page, undo params riding along so the toast still offers.
    if is_navigate(&headers) {
        return Ok(axum::response::Redirect::to(&crate::trash::undo_redirect_with_action(
            &format!("/kanban?board={bid}"),
            &token,
            &title,
            "add",
        ))
        .into_response());
    }
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "add"),
        boards_page_fragment(&st, &v, Some(&bid)),
    )
        .into_response())
}

/// GET /kanban/boards/{id}/edit — rename form in #modal.
async fn edit_board_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
) -> Result<Markup, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let board = selected_board(&file, Some(&id));
    if board.id != id {
        return Err(AppError::not_found(crate::i18n::t("kanban.board_not_found")));
    }
    // v0.0.56 (item 1): same unique-name rule as the new-board
    // form — this board itself is filtered out first, so saving
    // an unchanged name always passes.
    let dup_titles = dup_titles_json(&file, Some(&id));
    Ok(html! {
        form.kanban-form data-kanban-board-form method="post" action=(format!("/kanban/boards/{id}")) {
            h2.modal-title { (crate::i18n::t("kanban.rename_board")) }
            // v0.0.41: data-select-all — the shared modal focus
            // helper in app.ts selects the whole current name
            // after focusing, so typing immediately replaces it
            // (the rename-quick-type behaviour Figa asked for).
            label { (crate::i18n::t("kanban.field_title")) input name="title" maxlength="80" required autofocus data-select-all data-dup-titles=(dup_titles) value=(board.title); }
            p.error data-form-error hidden {}
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("kanban.save")) }
                    button.btn type="button" data-action="close-dialog" { (crate::i18n::t("kanban.cancel")) }
                }
            }
        }
    })
}

/// POST /kanban/boards/{id} — rename a board. v0.0.39: the
/// rename is undoable (the stash carries the previous title).
async fn update_board(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    headers: HeaderMap,
    Form(f): Form<BoardForm>,
) -> Result<Response, AppError> {
    require_login(&v)?;
    let title = f.title.trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("kanban.err_board_title")));
    }
    // v0.0.56 (item 1): same unique-name rule as create — this
    // board itself is filtered out first, so saving an unchanged
    // name always passes.
    {
        let existing: Vec<String> = st
            .kanban
            .get()
            .boards
            .iter()
            .filter(|b| b.id != id)
            .map(|b| b.title.clone())
            .collect();
        if crate::model::dup_found(&existing, &title) {
            return Err(AppError::bad(crate::i18n::tf(
                "kanban.err_board_duplicate",
                &[("title", &title)],
            )));
        }
    }
    let old_title = {
        let file = st.kanban.get();
        let b = selected_board(&file, Some(&id));
        if b.id != id {
            return Err(AppError::not_found(crate::i18n::t("kanban.board_not_found")));
        }
        b.title.clone()
    };
    let token = crate::trash::stash(
        &st,
        "kanban-board-renamed",
        &title,
        serde_json::json!({ "id": id, "title": old_title }),
        serde_json::json!({}),
    )?;
    st.kanban.update(|file| {
        let b = board_mut(file, Some(&id)).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("kanban.board_not_found")))?;
        if b.id != id {
            anyhow::bail!(crate::i18n::t("kanban.board_not_found"));
        }
        b.title = title.clone();
        Ok(())
    })?;
    // v0.0.42: plain-submit degrade (see create_board).
    if is_navigate(&headers) {
        return Ok(axum::response::Redirect::to(&crate::trash::undo_redirect_with_action(
            &format!("/kanban?board={id}"),
            &token,
            &title,
            "rename",
        ))
        .into_response());
    }
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "rename"),
        boards_page_fragment(&st, &v, Some(&id)),
    )
        .into_response())
}

/// POST /kanban/boards/{id}/clone — TRUE CLONE: every column and
/// card is copied with fresh ids, so the clone is fully
/// independent of the original. Stashed as "kanban-board-new" so
/// Undo removes the clone.
async fn clone_board(
    State(st): State<AppState>,
    v: Viewer,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, AppError> {
    require_login(&v)?;
    let file = st.kanban.get();
    let orig = selected_board(&file, Some(&id));
    if orig.id != id {
        return Err(AppError::not_found(crate::i18n::t("kanban.board_not_found")));
    }
    let mut copy = orig.clone();
    copy.id = new_id();
    copy.title = format!("{} (copy)", orig.title);
    for col in &mut copy.columns {
        col.id = new_id();
        for card in &mut col.cards {
            card.id = new_id();
        }
    }
    let token = crate::trash::stash(
        &st,
        "kanban-board-new",
        &copy.title,
        serde_json::to_value(&copy)?,
        serde_json::json!({}),
    )?;
    let title = copy.title.clone();
    let bid = copy.id.clone();
    st.kanban.update(|file| {
        file.normalise_boards();
        let at = file.boards.iter().position(|b| b.id == id).map(|i| i + 1).unwrap_or(file.boards.len());
        file.boards.insert(at, copy);
        Ok(())
    })?;
    // v0.0.42: plain-submit degrade (see create_board).
    if is_navigate(&headers) {
        return Ok(axum::response::Redirect::to(&crate::trash::undo_redirect_with_action(
            &format!("/kanban?board={bid}"),
            &token,
            &title,
            "clone",
        ))
        .into_response());
    }
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "clone"),
        boards_page_fragment(&st, &v, Some(&bid)),
    )
        .into_response())
}

/// DELETE /kanban/boards/{id} — delete a whole board. The board
/// is stashed whole ("kanban-board") so Undo restores it at its
/// original slot. v0.0.41: deleting the LAST board is allowed
/// (Figa's ask) — the kanban then shows the empty state with a
/// working New board form, so a fresh start is one click away;
/// the pre-v0.0.41 refusal ("You cannot delete the only board")
/// also hid the Delete button in the subnav for one-board
/// files, which read as "there is no delete".
async fn delete_board(
    State(st): State<AppState>,
    v: Viewer,
    headers: HeaderMap,
    Path(id): Path<String>,
) -> Result<Response, AppError> {
    require_login(&v)?;
    let (board, index) = {
        let file = st.kanban.get();
        let boards = file.effective_boards();
        let Some(i) = boards.iter().position(|b| b.id == id) else {
            return Err(AppError::not_found(crate::i18n::t("kanban.board_not_found")));
        };
        (boards[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "kanban-board",
        &board.title,
        serde_json::to_value(&board)?,
        serde_json::json!({ "index": index }),
    )?;
    st.kanban.update(|file| {
        file.normalise_boards();
        let Some(i) = file.boards.iter().position(|b| b.id == id) else {
            anyhow::bail!(crate::i18n::t("kanban.board_not_found"));
        };
        file.boards.remove(i);
        Ok(())
    })?;
    // v0.0.42: plain-submit degrade (see create_board) — a
    // DELETE can't be a plain form post, but a non-JS client
    // still gets the page, not the fragment.
    if is_navigate(&headers) {
        return Ok(axum::response::Redirect::to(&crate::trash::undo_redirect(
            "/kanban",
            &token,
            &board.title,
        ))
        .into_response());
    }
    Ok((
        crate::trash::undo_headers(&token, &board.title),
        boards_page_fragment(&st, &v, None),
    )
        .into_response())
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




