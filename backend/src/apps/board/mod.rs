

//! Message board panel. Posts are HTML produced by the Tiptap editor island and are
//! sanitized with `ammonia` before being stored (the *widgets* panel is the deliberately
//! unsafe place; the board is not).
//!
//! The board is single-line by default: one line per post (title + author
//! + date + first words); click it to expand the whole post. The header
//! still has the toggle for the full view, a per-page selector
//! (5 / 10 / 20 / 50 / 100 / 200 / 300 / All, default 20 — v0.0.13 §1;
//! "All" is page_size 0) with numbered Prev / 1 2 3 / Next pages,
//! a sort selector (v3.2 §5c: Newest / Oldest / Alphabetical / Has
//! attachment, saved per user in the `user_prefs` section), a search
//! filter (v0.0.13 §2: `?q=` matches title or plain-text content) and
//! an Excel export of the whole board (v0.0.13 §3:
//! GET /panels/board/export.xlsx).
//!
//! Upload links (`/uploads/…`) render as attachment chips in the post
//! body — paperclip icon + bold filename in the accent colour — and a
//! post with an attachment shows the paperclip next to its title in
//! single-line mode too (v3.2 §5b).
//!
//! Per-post icons (Lucide, via layout::icon): grip drag to re-order,
//! pin (pinned posts stick to the top and stand out), copy/clone,
//! pencil edit, lock protect, x delete.
//!
//! TWO MODES ONLY (v0.0.75, Lock's call). The Manage -> Role
//! access matrix row for the Message Board is the single source
//! of truth (`Viewer::can_write("board")`):
//!   * read/write ticked = BOARD ADMIN — every icon shows and
//!     works: new post, edit ANY post, delete ANY post, pin,
//!     clone, protect/unprotect, drag re-order, mark-as-new,
//!     Excel export, search. Exactly what an admin-group user
//!     could always do on this board (admins are read/write
//!     everywhere, so admin is unchanged).
//!   * read-only (unticked) = view only: no write icons at all,
//!     and the server refuses writes (403 — `require_board_write`
//!     below, plus the acl_guard middleware in main.rs).
//! Anonymous visitors are unchanged: read-only, no icons, a
//! write attempt gets 401 (the frontend turns that into a trip
//! to the login page).
//!
//! History, so the old checks are not re-added by accident:
//! v3.9 §4 made the board open to anonymous writers; v0.0.16
//! reversed that (login required); v0.0.13 §4 made DELETE
//! admin-only and protection admin-managed, and editing was
//! author-or-admin. Those non-admin restrictions sat ON TOP of
//! the v0.0.73/74 role matrix, so sas/editor (power, board
//! read/write) still could not delete. v0.0.75 removes that
//! whole layer: delete, protect, protected-post edit/move and
//! the author-match edit rule are gone as permission checks.
//! Protection itself stays, but only as a safety catch: a
//! protected post still asks TWICE before deleting (the shared
//! two-step confirm in app.ts, keyed on `data-protected="1"`),
//! whoever the board admin is. Reading, filtering and the
//! Excel export stay public. The Author field says who wrote a
//! post: it is prefilled with the viewer's name when known
//! (Windows display name for SSO users, webpage username
//! otherwise) and required; editing a post keeps its original
//! author (the field is locked in the form and the submitted
//! value is not applied). The other safety net is backups:
//! every board mutation goes through
//! `st.posts.update`, so `store.rs` snapshots the previous version
//! into data/history/ AND writes a full-system backup into
//! data/backups/ — a deleted post is still in the previous backup.
//! Dragging and re-order are server-side only — there is no
//! localStorage copy of the order.
//!
//! Single-line rows stay one line: the time is shortened to
//! `21 Nov 14:32` (full UTC timestamp in the `title` attribute), the
//! meta is 0.8em, the summary never wraps, the preview ellipsises and
//! the icon row is `flex: none` (see panels.css).
//!
//! View choice (single-line / page size) is per user: server-side in
//! the `user_prefs` section when logged in, localStorage when anonymous.
use axum::{
    Form, Json, Router,
    extract::{Path, Query, State},
    http::{HeaderMap, header},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use maud::{Markup, PreEscaped, html};
use serde::Deserialize;

use crate::{
    AppState, auth::Viewer, error::AppError, layout::icon, model::{Post, new_id, now_iso},
    prefs::{BoardSort, default_page_size},
};



pub fn router() -> Router<AppState> {
    Router::new()
        .route("/panels/board", get(panel))
        .route("/panels/board/list", get(list))
        .route("/panels/board/compose", get(compose))
        .route("/panels/board/posts", post(create))
        .route("/panels/board/posts/{id}/move", post(move_post))
        .route("/panels/board/posts/{id}", post(update_post).delete(remove))
        .route("/panels/board/posts/{id}/edit", get(edit_form))
        .route("/panels/board/posts/{id}/clone", post(clone))
        .route("/panels/board/export.xlsx", get(export_xlsx))
        .route("/panels/board/posts/{id}/pin", post(toggle_pin))
        .route("/panels/board/posts/{id}/protect", post(toggle_protect))
}

fn sanitize(h: &str) -> String {
    ammonia::Builder::default().clean(h).to_string()
}

fn is_blank(clean_html: &str) -> bool {
    if clean_html.contains("<img") {
        return false;
    }
    ammonia::Builder::empty().clean(clean_html).to_string().replace("&nbsp;", " ").trim().is_empty()
}

/// Plain-text preview of a post, for the single-line row (tags stripped,
/// whitespace collapsed, cut at `n` chars on a word boundary).
fn preview(html: &str, n: usize) -> String {
    let text = ammonia::Builder::empty()
        .clean(html)
        .to_string()
        .replace("&nbsp;", " ");
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.chars().count() <= n {
        return text;
    }
    let cut: String = text.chars().take(n).collect();
    match cut.rfind(' ') {
        Some(i) if i > n / 2 => format!("{}…", &cut[..i]),
        _ => format!("{cut}…"),
    }
}

/// The full plain text of a post (tags stripped, whitespace
/// collapsed) — `preview` without the cut. Used by the search
/// filter (v0.0.13 §2) and the Excel export (§3).
fn plain_text(html: &str) -> String {
    let text = ammonia::Builder::empty()
        .clean(html)
        .to_string()
        .replace("&nbsp;", " ");
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// v0.0.13 §2: does this post match the search filter? Title or
/// plain-text content, case-insensitive. An empty query matches
/// everything (no filter).
fn post_matches(p: &Post, needle_lower: &str) -> bool {
    if needle_lower.is_empty() {
        return true;
    }
    p.title.to_lowercase().contains(needle_lower)
        || plain_text(&p.html).to_lowercase().contains(needle_lower)
}

/// Minimal percent-encoding for carrying the search query in the
/// pager's list URLs (everything outside the unreserved set is
/// %XX — the query is the only free-text value in those URLs).
fn url_encode(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// Display order (v3.2 §5c): pinned posts first (newest pinned
/// first), then the rest in the requested sort. The stored vec is
/// chronological (oldest first), so "newest first" is its reverse.
/// Dragging re-orders the *displayed* list; see `reorder` for how
/// that is stored back (dragging always uses the default
/// newest-first display — see `move_post`).
///
/// The sort applies WITHIN the pinned group and within the
/// unpinned group: a pinned post never drops below an unpinned one
/// just because it is old or alphabetically late — pinning means
/// "stick to the top", in every sort.
fn display_order<'a>(posts: &[&'a Post], sort: BoardSort) -> Vec<&'a Post> {
    let mut pinned: Vec<&Post> = vec![];
    let mut rest: Vec<&Post> = vec![];
    for p in posts.iter() {
        if p.pinned {
            pinned.push(p);
        } else {
            rest.push(p);
        }
    }
    // One sort rule for both groups, so the two groups order by the
    // same rule. `created` is RFC3339, so plain string comparison
    // orders it chronologically.
    let sort_group = |group: &mut Vec<&Post>| match sort {
        BoardSort::Newest => group.reverse(),
        BoardSort::Oldest => {}
        BoardSort::Alphabetical => group.sort_by(|a, b| {
            a.title
                .to_lowercase()
                .cmp(&b.title.to_lowercase())
                .then_with(|| preview(&a.html, 90).to_lowercase().cmp(&preview(&b.html, 90).to_lowercase()))
        }),
        BoardSort::Attachment => group.sort_by(|a, b| {
            let ah = a.html.contains("/uploads/");
            let bh = b.html.contains("/uploads/");
            bh.cmp(&ah).then_with(|| b.created.cmp(&a.created))
        }),
    };
    sort_group(&mut pinned);
    sort_group(&mut rest);
    pinned.into_iter().chain(rest).collect()
}

/// The view a request wants: query parameters win (they are what the
/// toggle buttons put in the URL), then the logged-in user's saved
/// prefs, then the defaults. `page` is 1-based in the URL.
/// Single-line is the default for everyone (saved prefs can turn it off).
/// The sort is the same: `?sort=…` wins, then the saved pref, then
/// newest-first (v3.2 §5c). Anonymous visitors have no saved pref, so
/// for them the query parameter is the whole story — app.ts keeps
/// their choice in localStorage (`eu_board_sort`) and sends it back
/// as `?sort=…` on every list reload.
#[derive(Clone, Debug)]
pub struct BoardView {
    pub single_line: bool,
    /// Posts per page; 0 means "all" (v0.0.13 §1).
    pub page_size: usize,
    pub page: usize, // 1-based
    pub sort: BoardSort,
    /// Search filter (v0.0.13 §2): empty = no filter. Matched
    /// case-insensitively against the title and the plain-text
    /// content of each post.
    pub query: String,
}

fn resolve_view(st: &AppState, v: &Viewer, q: &BoardQuery) -> BoardView {
    let saved = v.name().map(|n| st.prefs.get().for_user(n));
    BoardView {
        single_line: q
            .single
            .as_ref()
            .map(|s| s == "1" || s.eq_ignore_ascii_case("true"))
            .unwrap_or_else(|| saved.as_ref().map(|p| p.board_single_line).unwrap_or(true)),
        page_size: crate::prefs::clamp_page_size(
            q.page_size
                .unwrap_or_else(|| saved.as_ref().map(|p| p.board_page_size).unwrap_or(default_page_size())),
        ),
        page: q.page.unwrap_or(1).max(1),
        query: q.q.as_deref().unwrap_or("").trim().to_string(),
        sort: q
            .sort
            .as_deref()
            .map(BoardSort::parse)
            .unwrap_or_else(|| saved.map(|p| p.board_sort).unwrap_or_default()),
    }
}

/// Short time for the single-line row: `21 Nov 14:32`. The stored
/// `created` is a full RFC3339 UTC timestamp; the full value is kept
/// in the row's `title` attribute, so hovering still shows everything.
fn short_time(created: &str) -> String {
    match chrono::DateTime::parse_from_rfc3339(created) {
        Ok(dt) => dt.format("%d %b %H:%M").to_string(),
        Err(_) => created.get(..16).unwrap_or(created).replace('T', " "),
    }
}

/// Mark upload links as attachment chips (v3.2 §5b) and make every
/// link in a post open in a new tab (v3.5 §5). The stored HTML is
/// already sanitized by the time it gets here; this runs on the
/// sanitized output, so the class and the attributes can never
/// smuggle anything past the sanitizer.
///
/// A link whose `href` starts with `/uploads/` becomes
/// `<a class="attachment-link" href="…" target="_blank"
/// rel="noopener"><svg …paperclip…></svg> name</a>` — the chip
/// styling (paperclip + bold filename in the accent colour,
/// underlined) lives in panels.css. Every other link keeps its
/// attributes exactly, except that a missing `target` gains
/// `target="_blank"` and a missing `rel` gains `rel="noopener"`;
/// a link that already carries a `target` (an explicit per-item
/// choice) is left alone. The scan is byte-based but only ever
/// splits on ASCII (`<a `, `>`, `href="/uploads/`), so multi-byte
/// text inside a filename is never cut in half.
fn decorate_attachments(html: &str) -> String {
    // Fast path: most posts have no links at all.
    if !html.contains("<a ") {
        return html.to_string();
    }
    let bytes = html.as_bytes();
    let mut out = String::with_capacity(html.len() + 256);
    let mut i = 0;
    while i < bytes.len() {
        // Find the next `<a ` opening tag.
        let Some(rel) = html[i..].find("<a ") else {
            out.push_str(&html[i..]);
            break;
        };
        let tag_start = i + rel;
        // The opening tag ends at the next `>`.
        let Some(tag_end_rel) = html[tag_start..].find('>') else {
            out.push_str(&html[i..]);
            break;
        };
        let tag_end = tag_start + tag_end_rel; // index of `>`
        let tag = &html[tag_start..=tag_end];
        let is_upload = tag.contains("href=\"/uploads/");
        // The chip class (and its paperclip) only when the link has
        // no class yet — a link that already has one keeps it.
        let chip = is_upload && !tag.contains("class=");
        out.push_str(&html[i..tag_start]);
        out.push_str("<a");
        if chip {
            out.push_str(" class=\"attachment-link\"");
        }
        // The original attributes, without the closing `>`.
        out.push_str(&tag[2..tag_end - tag_start]);
        // v3.5 §5: new tab by default, unless the link already
        // says where it opens.
        if !tag.contains("target=") {
            out.push_str(" target=\"_blank\"");
        }
        if !tag.contains("rel=") {
            out.push_str(" rel=\"noopener\"");
        }
        out.push_str(">");
        if chip {
            out.push_str("<svg class=\"ic\" aria-hidden=\"true\"><use href=\"/static/icons.svg#paperclip\"/></svg> ");
        }
        i = tag_end + 1;
    }
    out
}

/// The stored HTML of one post, ready for the page: sanitized, then
/// decorated (upload links become attachment chips — see above).
fn render_post_html(html: &str) -> PreEscaped<String> {
    PreEscaped(decorate_attachments(&sanitize(html)))
}
/// handled in `app.ts` (`data-board-action` for pin / clone / protect,
/// `data-action="delete-post"` for Delete — both views use the same
/// delete button and the same code path, which asks the shared confirm
/// modal first and then DELETEs the post) except Edit, which loads the
/// composer into `#composer` via htmx. The grip handle starts a drag
/// (not a click) that re-orders the posts.
///
/// v0.0.75: two modes only. A board read/write viewer (board
/// admin) gets EVERY icon on EVERY post, protected or not; a
/// read-only or anonymous viewer gets none of them. The server
/// enforces the same rule on every handler (these buttons are
/// only the UI).
fn icon_row(p: &Post, v: &Viewer) -> Markup {
    let can_write = v.can_write("board");
    let pin_title = if p.pinned { crate::i18n::t("board.unpin_post") } else { crate::i18n::t("board.pin_post") };
    let prot_title = if p.protected { crate::i18n::t("board.unprotect_post") } else { crate::i18n::t("board.protect_post") };
    html! {
        span.post-icons {
            // (The ⠿ drag handle lives in the post header / summary row,
            // next to the title — see post_markup. Only the handle starts
            // a drag; see app.ts.)
            @if can_write {
                button.icon-btn type="button" data-board-action="pin" data-board-id=(p.id)
                    title=(pin_title) aria-pressed=(p.pinned) { (icon(if p.pinned { "pin" } else { "pin-off" })) }
                button.icon-btn type="button" data-board-action="clone" data-board-id=(p.id)
                    title=(crate::i18n::t("board.clone_post")) { (icon("copy")) }
                button.icon-btn type="button" hx-get=(format!("/panels/board/posts/{}/edit", p.id))
                    hx-target="#composer" hx-swap="innerHTML" title=(crate::i18n::t("board.edit_post")) { (icon("pencil")) }
                button.icon-btn type="button" data-board-action="protect" data-board-id=(p.id)
                    title=(prot_title) aria-pressed=(p.protected) { (icon(if p.protected { "lock" } else { "lock-open" })) }
            }
            @if can_write {
                // One delete button for BOTH views (v3.1 §11): the
                // single-line row used to be the only one with a
                // `data-action="delete-post"` handler, and the full
                // view used an htmx delete with a native prompt — and
                // the single-line button had no handler at all in
                // app.ts, so clicking it did nothing (and toggled the
                // <details> row). Both views now share this button and
                // the one app.ts handler, which asks the shared
                // confirm modal first and then DELETEs the post.
                button.icon-btn.danger type="button" data-action="delete-post"
                    data-delete-url=(format!("/panels/board/posts/{}", p.id))
                    title=(crate::i18n::t("board.delete_post")) { (icon("x")) }
            }
        }
    }
}

fn post_markup(p: &Post, v: &Viewer, single_line: bool) -> Markup {
    // Short time in the row, full UTC timestamp on hover.
    let when = short_time(&p.created);
    let when_full = crate::i18n::tf("board.timestamp_utc", &[("created", &p.created)]);
    if single_line {
        // One line, click to expand: a <details> needs no JS at all.
        // The summary is the whole row; the full post is inside.
        // `data-post-id` is what drag-and-drop reads (see app.ts).
        return html! {
            // v3.5 §4: pinned posts render CLOSED, exactly like
            // unpinned ones — pinning only affects the order
            // (display_order puts pinned posts first); it never
            // expands the post. v0.0.76 (item 1) adds the ONE
            // exception, and it is the post's own `expanded`
            // flag (the composer checkbox), never the pin.
            // v0.0.30 §protected-delete: data-protected="1" is what
            // the app.ts delete handlers read (the row button and
            // the edit-modal delete share it) to decide whether
            // the post gets the second, protection-specific
            // confirm. The lock badge alone cannot carry that: it
            // only renders for admins, and the delete handler
            // must not guess from a badge.
            // v0.0.76 (item 1): an `expanded` post renders its
            // <details> OPEN — the full body shows in the
            // single-line list without a click, exactly like a
            // row the reader clicked open. The summary row
            // (title/meta/preview/icons) is unchanged, and
            // clicking it still collapses the post for this
            // page view only (the stored flag is the default,
            // not a lock). `data-expanded="1"` is the stamp
            // tests and future code read, like data-pinned.
            details.post.single-line.expanded-post[p.expanded] id=(format!("post-{}", p.id)) data-post-id=(p.id) data-pinned=[p.pinned.then_some("1")] data-protected=[p.protected.then_some("1")] data-expanded=[p.expanded.then_some("1")] open[p.expanded] {
                summary {
                    // v0.0.75: the grip shows to board read/write
                    // viewers only, on protected posts too (the
                    // old non-admin protected grip ban is gone).
                    @if v.can_write("board") {
                        span.post-drag title=(crate::i18n::t("board.drag_reorder")) { (icon("grip-vertical")) }
                    }
                    @if p.pinned { span.pin-badge title=(crate::i18n::t("board.pinned_to_top")) { (icon("pin")) } }
                    @if p.protected && v.can_write("board") { span.pin-badge title=(crate::i18n::t("board.protected")) { (icon("lock")) } }
                    // v0.0.55 (item 2): the "new" badge — same
                    // model as the navbar (see Node::is_new_active):
                    // shown only while the stored timestamp + the
                    // chosen duration have not run out.
                    @if p.is_new_active() { span.new-badge title=(p.new_until_label().map(|u| crate::i18n::tf("admin.new_until", &[("until", &u)])).unwrap_or_default()) { (crate::i18n::t("chrome.new_badge")) } }
                    // Attachment marker (v3.2 §5b): a post with an
                    // upload shows the paperclip next to its title
                    // in single-line mode too, so it is visible
                    // without expanding the post.
                    @if p.html.contains("/uploads/") { span.attach-badge title=(crate::i18n::t("board.has_attachment")) { (icon("paperclip")) } }
                    @if !p.title.is_empty() { strong.post-title { (p.title) } }
                    span.meta title=(when_full) { (p.author) " · " (when) }
                    span.preview { (preview(&p.html, 90)) }
                    (icon_row(p, v))
                }
                div.post-body { (render_post_html(&p.html)) }
            }
        };
    }
    html! {
        // v0.0.30 §protected-delete: data-protected="1" — see the
        // single-line branch above; both views carry it.
        article.post id=(format!("post-{}", p.id)) data-post-id=(p.id) data-pinned=[p.pinned.then_some("1")] data-protected=[p.protected.then_some("1")] data-expanded=[p.expanded.then_some("1")] {
            header {
                @if v.can_write("board") {
                    span.post-drag title=(crate::i18n::t("board.drag_reorder")) { (icon("grip-vertical")) }
                }
                @if p.pinned { span.pin-badge title=(crate::i18n::t("board.pinned_to_top")) { (icon("pin")) } }
                @if p.protected && v.can_write("board") { span.pin-badge title=(crate::i18n::t("board.protected")) { (icon("lock")) } }
                // v0.0.55 (item 2): the "new" badge — see the
                // single-line branch above for the model.
                @if p.is_new_active() { span.new-badge title=(p.new_until_label().map(|u| crate::i18n::tf("admin.new_until", &[("until", &u)])).unwrap_or_default()) { (crate::i18n::t("chrome.new_badge")) } }
                @if !p.title.is_empty() { h3 { (p.title) } }
                span.meta title=(when_full) { (p.author) " · " (when) }
                (icon_row(p, v))
            }
            // already sanitized when stored; sanitize again on output in case the JSON was hand edited
            div.post-body { (render_post_html(&p.html)) }
        }
    }
}

fn list_markup(posts: &[Post], v: &Viewer, view: &BoardView) -> Markup {
    // v0.0.13 §2: the search filter applies BEFORE ordering and
    // paging, so the pager counts only the matching posts.
    let needle = view.query.to_lowercase();
    let filtered: Vec<&Post> = posts.iter().filter(|p| post_matches(p, &needle)).collect();
    let ordered = display_order(&filtered, view.sort);
    let total = ordered.len();
    // v0.0.13 §1: page_size 0 = "all" — one page with everything.
    let eff_size = if view.page_size == 0 { total.max(1) } else { view.page_size };
    let pages = ((total + eff_size - 1) / eff_size).max(1);
    let page = view.page.min(pages);
    let start = (page - 1) * eff_size;
    let single = if view.single_line { "1" } else { "0" };
    // The pager keeps the sort (and the page size / single-line view
    // / search query) in the URL, so paging never silently resets
    // the view.
    let list_url = |p: usize| {
        format!(
            "/panels/board/list?page={p}&page_size={}&single={single}&sort={}&q={}",
            view.page_size,
            view.sort.as_str(),
            url_encode(&view.query)
        )
    };
    html! {
        @if total == 0 {
            @if view.query.is_empty() { p.muted { (crate::i18n::t("board.no_posts")) } }
            @else { p.muted { (crate::i18n::tf("board.no_posts_match", &[("query", &view.query)])) } }
        }
        @for p in ordered.iter().skip(start).take(eff_size) { (post_markup(p, v, view.single_line)) }
        @if total > eff_size || pages > 1 {
            // v0.0.6 §7: the current page, so app.ts `boardViewFromPage`
            // can keep it across reloads — a drag / pin / clone on
            // page 2 used to jump the list back to page 1.
            nav.pager aria-label=(crate::i18n::t("board.pages_label")) data-board-page=(page) {
                @if page > 1 {
                    button.btn.small hx-get=(list_url(page - 1)) hx-target="#board-list" hx-swap="innerHTML" { (crate::i18n::t("board.prev")) }
                } @else {
                    button.btn.small disabled { (crate::i18n::t("board.prev")) }
                }
                @for p in 1..=pages {
                    @if p == page {
                        button.btn.small.primary disabled aria-current="page" { (p) }
                    } @else {
                        button.btn.small hx-get=(list_url(p)) hx-target="#board-list" hx-swap="innerHTML" { (p) }
                    }
                }
                @if page < pages {
                    button.btn.small hx-get=(list_url(page + 1)) hx-target="#board-list" hx-swap="innerHTML" { (crate::i18n::t("board.next")) }
                } @else {
                    button.btn.small disabled { (crate::i18n::t("board.next")) }
                }
                span.muted {
                    (total) @if view.query.is_empty() { (crate::i18n::t("board.posts_suffix")) } @else { (crate::i18n::tf("board.posts_match", &[("query", &view.query)])) }
                    " · " @if view.page_size == 0 { (crate::i18n::t("board.all")) } @else { (view.page_size) (crate::i18n::t("board.per_page_suffix")) }
                    (crate::i18n::tf("board.page_of", &[("page", &page.to_string()), ("pages", &pages.to_string())]))
                }
            }
        }
    }
}

async fn panel(State(st): State<AppState>, v: Viewer, Query(q): Query<BoardQuery>) -> Markup {
    let banner = if v.can_edit() {
        crate::layout::vis_banner(&st.app_visibility("board"), "Message Board")
    } else {
        html! {}
    };
    render_panel(&st, &v, &q, banner)
}

/// Render the board panel. `panel` (above) is the htmx fragment
/// endpoint; `pages::home` calls this directly so the board ships
/// INLINE in the first response — no extra GET after first paint.
/// `q` is the view the caller wants (defaults = the user's saved view).
/// `banner` (v0.0.52, item 1) is the editor visibility notice,
/// rendered directly under the panel heading: the app page and
/// the fragment endpoint compute it; home passes empty markup
/// (the notice belongs to the app page, not the home panel).
pub fn render_panel(st: &AppState, v: &Viewer, q: &BoardQuery, banner: Markup) -> Markup {
    let file = st.posts.get();
    let view = resolve_view(st, v, q);
    html! {
        div.panel-head {
            h2 { (crate::i18n::t("board.title")) }
            span.actions {
                // Per-user view toggle. app.ts saves the choice
                // (POST /prefs/board when logged in, localStorage when
                // anonymous) and reloads the panel with the new view.
                button.btn.small type="button" data-board-single=(if view.single_line { "0" } else { "1" })
                    aria-pressed=(view.single_line)
                    title=(crate::i18n::t("board.single_line_title")) {
                    (icon("list")) " " @if view.single_line { (crate::i18n::t("board.single_line_on")) } @else { (crate::i18n::t("board.single_line_off")) }
                }
                label.board-size { (crate::i18n::t("board.per_page_label"))
                    select data-board-size {
                        // v0.0.13 §1: 100 / 200 / 300 / All join
                        // the list (BOARD_PAGE_SIZES is the one
                        // source, shared with the prefs clamp);
                        // "All" is value 0.
                        @for n in crate::prefs::BOARD_PAGE_SIZES {
                            option value=(n) selected[n == view.page_size] { (n) }
                        }
                        option value="0" selected[view.page_size == 0] { (crate::i18n::t("board.all")) }
                    }
                }
                // Sort control (v3.2 §5c): same pattern as the
                // per-page selector above — a plain <select> that
                // app.ts listens for ([data-board-sort]) and reloads
                // the list with. The value is also in the list URL
                // (?sort=…), so paging keeps it.
                label.board-size { (crate::i18n::t("board.sort_label"))
                    select data-board-sort {
                        option value="newest" selected[view.sort == BoardSort::Newest] { (crate::i18n::t("board.sort_newest")) }
                        option value="oldest" selected[view.sort == BoardSort::Oldest] { (crate::i18n::t("board.sort_oldest")) }
                        option value="alphabetical" selected[view.sort == BoardSort::Alphabetical] { (crate::i18n::t("board.sort_alpha")) }
                        option value="attachment" selected[view.sort == BoardSort::Attachment] { (crate::i18n::t("board.sort_attachment")) }
                    }
                }
                // v0.0.13 §2: the search filter toggle. app.ts
                // shows/hides the filter row below and reloads
                // the list with ?q= as the user types.
                button.btn.small type="button" data-board-search-toggle aria-expanded=(if view.query.is_empty() { "false" } else { "true" })
                    title=(crate::i18n::t("board.filter_title")) {
                    (icon("search")) (crate::i18n::t("board.search"))
                }
                // v0.0.13 §3: the whole board as an .xlsx
                // download (every post a row; see export_xlsx).
                a.btn.small href="/panels/board/export.xlsx" title=(crate::i18n::t("board.excel_title")) {
                    (icon("download")) (crate::i18n::t("board.excel"))
                }
                // v0.0.75: New post renders for board
                // read/write viewers only.
                @if v.can_write("board") {
                    button.btn.primary.small hx-get="/panels/board/compose" hx-target="#composer" hx-swap="innerHTML" { (icon("plus")) (crate::i18n::t("board.new_post")) }
                }
            }
        }
        // v0.0.52 (item 1): the editor visibility notice,
        // directly under the heading (it used to sit above
        // the whole panel on /board).
        (banner)
        // v0.0.13 §2: the filter row — hidden until the Search
        // button opens it (or rendered open when a query is
        // already active, e.g. the panel re-rendered with ?q=).
        div.board-search-row hidden[view.query.is_empty()] {
            label.board-search {
                (icon("search"))
                input type="search" data-board-search placeholder=(crate::i18n::t("board.filter_placeholder")) value=(view.query) maxlength="200";
            }
            @if !view.query.is_empty() {
                button.btn.small type="button" data-board-search-clear { (crate::i18n::t("board.clear")) }
            }
            span.muted { (crate::i18n::t("board.filter_hint")) }
        }
        // v0.0.75: the help line names the viewer's mode —
        // board admin (read/write), read-only login, anonymous.
        @if v.can_write("board") {
            p.muted { (crate::i18n::t("board.help_logged_in")) }
        } @else if v.logged_in() {
            p.muted { (crate::i18n::t("board.help_read_only")) }
        } @else {
            p.muted { (crate::i18n::t("board.help_logged_out")) }
        }
        // v0.0.57 (item 2): the Trees row that v0.0.56 added here
        // ("+ New Tree" / "+ New Top Level …" per tree) is GONE —
        // it was added to the Message Board page by mistake. The
        // same controls stay in Manage (Manage > Trees, the
        // tree-admin button group in admin.rs), and the modals
        // they open (/admin/trees/new, /admin/nodes/new) are
        // untouched.
        div id="composer" {}
        div id="board-list" { (list_markup(&file.posts, &v, &view)) }
    }
}

#[derive(Deserialize, Default)]
pub struct BoardQuery {
    page: Option<usize>,
    page_size: Option<usize>,
    single: Option<String>,
    sort: Option<String>,
    /// Search filter (v0.0.13 §2).
    q: Option<String>,
}

async fn list(State(st): State<AppState>, v: Viewer, Query(q): Query<BoardQuery>) -> Markup {
    let view = resolve_view(&st, &v, &q);
    list_markup(&st.posts.get().posts, &v, &view)
}

/// v0.0.56 (item 1) — the post titles the live duplicate check
/// compares against, as a JSON array for the composer's
/// `data-dup-titles` attribute. `exclude` is the post being
/// edited (its own title never counts against it).
fn dup_titles_json(st: &AppState, exclude: Option<&str>) -> String {
    let file = st.posts.get();
    let titles: Vec<&str> = file
        .posts
        .iter()
        .filter(|p| exclude.map(|x| p.id != x).unwrap_or(true))
        .map(|p| p.title.as_str())
        .collect();
    serde_json::to_string(&titles).unwrap_or_else(|_| "[]".to_string())
}

fn composer_form(action: &str, title: &str, html: &str, post_id: Option<&str>, author: &str, author_locked: bool, can_delete: bool, post: Option<&Post>, new_expired: bool, dup_titles: &str) -> Markup {
    // v0.0.55 (item 2): the "Mark as new!" row — the navbar
    // Node model's checkbox + duration select (admin.rs
    // node_form). `post` is the post being edited (None while
    // composing a new one: unchecked, 72 hours).
    let flag_checked = post.map(|p| p.is_new_active()).unwrap_or(false);
    // v0.0.76 (item 1): the "Show fully expanded" checkbox —
    // ticked when editing an expanded post, unticked for a new
    // post (one-line is the default, as it always was).
    let expanded_checked = post.map(|p| p.expanded).unwrap_or(false);
    let flag_duration = post.map(|p| p.new_duration_valid()).unwrap_or(72);
    let flag_until = post.and_then(|p| p.new_until_label());
    html! {
        form.composer hx-post=(action) hx-target="#board-list" hx-swap="innerHTML" {
            // v3.9 §4: the Author field is MANDATORY (like the title)
            // and first, so the board always says who wrote a post.
            // A new post is prefilled with the viewer's name — the
            // Windows display name for SSO users, the webpage username
            // for password logins — and left blank for anonymous
            // visitors. Editing a post locks the author to the post's
            // author (readonly): the server checks the submitted name
            // against the post, so the field is attribution, not a
            // way to re-assign a post to someone else.
            label { (crate::i18n::t("board.author")) input name="author" placeholder=(crate::i18n::t("board.your_name")) maxlength="100" value=(author) required readonly[author_locked] title=(if author_locked { crate::i18n::t("board.author_locked_title") } else { String::new() }); }
            // v3.7: the title is MANDATORY, not optional — the input
            // is `required` (the browser stops an empty submit) and
            // the create/update handlers below refuse an empty title
            // with a 400, so a hand-rolled POST cannot sneak one in.
            // v0.0.56 (item 1): post titles are unique — the
            // live check (app.ts `data-dup-titles`) flags a
            // duplicate in red as you type.
            input name="title" placeholder=(crate::i18n::t("board.title_placeholder")) maxlength="200" value=(title) required data-dup-titles=(dup_titles);
            // The editor is a lazy-loaded island: app.js sees data-editor and loads /static/editor.js.
            // data-initial-html pre-fills it when editing (empty when composing).
            div.editor data-editor data-upload-url="/api/uploads" data-initial-html=(html) { (crate::i18n::t("board.loading_editor")) }
            input type="hidden" name="html" value=(html);
            // v0.0.55 (item 2): "Mark as new!" — ticking this box
            // (and only this box) marks the post "new" for the
            // chosen duration; editing the title or body never
            // sets it. While live, a "new" badge shows on the
            // post card (both views, home and /board). When the
            // time runs out the badge disappears and this box
            // comes back unticked.
            // v0.0.76 (item 1): "Show fully expanded" gets its
            // OWN checks row above Mark-as-new (same
            // label.inline style, no new CSS): sharing the
            // Mark-as-new row wrapped it to two lines at
            // 360px (measured by v056-new-badge-manage, whose
            // one-line rule predates this checkbox). Unticked
            // = one line, click to expand (the default);
            // ticked = the full body shows in the list
            // without clicking. The hint says exactly that,
            // so the choice needs no manual.
            div.checks.expanded-flag {
                label.inline { input type="checkbox" name="expanded" checked[expanded_checked]; (crate::i18n::t("board.expanded_text")) }
                span.muted { (crate::i18n::t("board.expanded_hint")) }
            }
            div.checks.new-flag {
                label.inline { input type="checkbox" name="is_new" checked[flag_checked]; (crate::i18n::t("admin.mark_new_text")) }
                label.inline { (crate::i18n::t("admin.for_text"))
                    select name="new_duration_hours" {
                        @for (hours, label) in crate::model::NEW_DURATIONS {
                            option value=(hours) selected[flag_duration == hours] { (label) }
                        }
                    }
                }
                @if let Some(until) = flag_until {
                    span.muted { (crate::i18n::tf("admin.new_until", &[("until", &until)])) }
                } @else if new_expired {
                    span.muted { (crate::i18n::t("admin.new_expired_note")) }
                }
            }
            div.actions {
                span.actions-left {
                    @if let Some(id) = post_id {
                        button.btn type="button" data-action="clone-item" data-url=(format!("/panels/board/posts/{id}/clone")) data-method="post" title=(crate::i18n::t("board.clone_form_title")) { (icon("copy")) (crate::i18n::t("board.clone")) }
                        // v0.0.75: Delete renders for every board
                        // read/write viewer (can_delete is exactly
                        // can_write("board") at the call site).
                        // `remove` enforces the same rule.
                        @if can_delete {
                            button.btn.danger type="button" data-action="delete-item" data-url=(format!("/panels/board/posts/{id}")) data-method="delete" title=(crate::i18n::t("board.delete_post")) { (icon("trash-2")) (crate::i18n::t("board.delete")) }
                        }
                    }
                }
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("board.save")) }
                    button.btn type="button" data-action="close-composer" { (crate::i18n::t("board.cancel")) }
                }
            }
            // Tiptap (StarterKit) markdown shortcuts — a teaching note,
            // because `*blah` with NO space is not a shortcut in any
            // editor: the trigger is the SPACE after the marker. Type
            // `- ` or `* ` + space for a bullet list, `1. ` for a
            // numbered list, `# ` for a heading, `> ` for a quote,
            // and ` ``` ` for a code block. The toolbar buttons do the
            // same things without typing anything.
            p.muted.md-hint { (crate::i18n::t("board.md_hint_prefix")) code { "- " } (crate::i18n::t("board.md_hint_or")) code { "* " } (crate::i18n::t("board.md_hint_bullet")) code { "1. " } (crate::i18n::t("board.md_hint_numbered")) code { "# " } (crate::i18n::t("board.md_hint_heading")) code { "> " } (crate::i18n::t("board.md_hint_quote")) code { "```" } (crate::i18n::t("board.md_hint_code")) }
        }
    }
}

/// v0.0.75: the board's ONE write gate, used by every mutation
/// and by the compose/edit forms. Anonymous gets a 401 —
/// app.ts's htmx error handler turns that into a trip to the
/// login page, so a stale button click still lands somewhere
/// sensible. A logged-in read-only viewer gets 403. A board
/// read/write viewer (board admin, incl. every admin-group
/// user) passes — there is no second, admin-only layer behind
/// this any more. The acl_guard middleware in main.rs refuses
/// read-only writes even earlier; this is the handler-level
/// backstop (and the only gate on the GET forms).
fn require_board_write(v: &Viewer) -> Result<(), AppError> {
    if !v.logged_in() {
        Err(AppError::unauthorized())
    } else if !v.can_write("board") {
        Err(AppError::forbidden())
    } else {
        Ok(())
    }
}

async fn compose(State(st): State<AppState>, v: Viewer) -> Result<Markup, AppError> {
    // Posting needs board read/write (v0.0.75 two modes). The
    // Author field is prefilled with the viewer's name (Windows
    // display name for SSO users, webpage username otherwise).
    require_board_write(&v)?;
    let author = v.display_name(&st).unwrap_or_default();
    Ok(composer_form("/panels/board/posts", "", "", None, &author, false, false, None, false, &dup_titles_json(&st, None)))
}

async fn edit_form(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Markup, AppError> {
    require_board_write(&v)?;
    let file = st.posts.get();
    let p = file.posts.iter().find(|p| p.id == id).ok_or_else(|| AppError::not_found(crate::i18n::t("board.post_not_found")))?;
    // v0.0.75: any board read/write viewer may open the edit
    // form for any post, protected included (the author field
    // stays locked to the post's author, so the form cannot
    // re-assign it).
    // v0.0.55 (item 2): an expired "new" flag is cleared on
    // load (the Node edit form's rule — see admin.rs
    // edit_form): the checkbox comes back unticked, and the
    // form still says the flag expired, via `was_expired`.
    let was_expired = p.is_new && !p.is_new_active();
    if was_expired {
        let id = id.clone();
        let _ = st.posts.update(|file| {
            if let Some(p) = file.posts.iter_mut().find(|p| p.id == id) {
                p.clear_expired_new();
            }
            Ok(())
        });
    }
    let p = st.posts.get().posts.clone().into_iter().find(|p| p.id == id).ok_or_else(|| AppError::not_found(crate::i18n::t("board.post_not_found")))?;
    Ok(composer_form(&format!("/panels/board/posts/{id}"), &p.title, &p.html, Some(&id), &p.author, true, v.can_write("board"), Some(&p), was_expired, &dup_titles_json(&st, Some(&id))))
}

#[derive(Deserialize)]
struct NewPost {
    title: Option<String>,
    html: String,
    author: Option<String>,
    /// v0.0.55 (item 2): the MANUAL "Mark as new!" checkbox
    /// (present = ticked) and the duration choice (hours, as
    /// text — parsed in the handlers, so a stale form can
    /// never 400 the whole save). Same shape as NodeForm.
    is_new: Option<String>,
    new_duration_hours: Option<String>,
    /// v0.0.76 (item 1): the "Show fully expanded" checkbox
    /// (present = ticked, the HTML checkbox rule — same shape
    /// as `is_new` above).
    expanded: Option<String>,
}

async fn create(State(st): State<AppState>, v: Viewer, Form(f): Form<NewPost>) -> Result<(HeaderMap, Markup), AppError> {
    // The author comes from the form and is required
    // (prefilled with the account's name).
    require_board_write(&v)?;
    let author = f.author.as_deref().unwrap_or("").trim().to_string();
    if author.is_empty() {
        return Err(AppError::bad(crate::i18n::t("board.err_needs_author")));
    }
    if author.chars().count() > 100 {
        return Err(AppError::bad(crate::i18n::t("board.err_author_too_long")));
    }
    let clean = sanitize(&f.html);
    if is_blank(&clean) {
        return Err(AppError::bad(crate::i18n::t("board.err_empty")));
    }
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("board.err_needs_title")));
    }
    // v0.0.56 (item 1): post titles are unique — two posts with
    // the same title (trimmed, case-insensitive) cannot exist.
    // The composer flags it live while typing; this is the
    // backstop, so a hand-rolled POST can never persist one.
    // (Clones are exempt by construction: clone() appends
    // " (copy)" to the title.)
    {
        let existing: Vec<String> = st.posts.get().posts.iter().map(|p| p.title.clone()).collect();
        if crate::model::dup_found(&existing, &title) {
            return Err(AppError::bad(crate::i18n::tf(
                "board.err_title_duplicate",
                &[("title", &title)],
            )));
        }
    }
    check_attachment_cap(&clean)?;
    // v0.0.39: post CREATE gets an undo (stash kind
    // "board-post-new" — undo removes the new post).
    let now = now_iso();
    let mut post = Post { id: new_id(), author, title: title.clone(), html: clean, created: now.clone(), updated_at: now, pinned: false, protected: false, expanded: f.expanded.is_some(), tags: vec![], is_new: false, new_set_at: String::new(), new_duration_hours: 0 };
    // v0.0.55 (item 2): a new post can be marked new at
    // creation — the checkbox in the composer, same rule as
    // the Node form (tick = flag from now).
    if f.is_new.is_some() {
        post.set_new_flag(
            f.new_duration_hours
                .as_deref()
                .unwrap_or("")
                .trim()
                .parse::<u64>()
                .unwrap_or(72),
        );
    }
    let token = crate::trash::stash(&st, "board-post-new", &title, serde_json::to_value(&post)?, serde_json::json!({}))?;
    st.posts.update(|p| {
        p.posts.push(post);
        Ok(())
    })?;
    // Back to page 1, in the poster's own saved view.
    let view = resolve_view(&st, &v, &BoardQuery::default());
    Ok((
        crate::trash::undo_headers_with_action(&token, &title, "add"),
        html! {
            (list_markup(&st.posts.get().posts, &v, &view))
            div id="composer" hx-swap-oob="true" {}
        },
    ))
}

async fn update_post(State(st): State<AppState>, v: Viewer, Path(id): Path<String>, Form(f): Form<NewPost>) -> Result<(HeaderMap, Markup), AppError> {
    require_board_write(&v)?;
    let clean = sanitize(&f.html);
    if is_blank(&clean) {
        return Err(AppError::bad(crate::i18n::t("board.err_empty")));
    }
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad(crate::i18n::t("board.err_needs_title")));
    }
    // v0.0.56 (item 1): same unique-title rule as create — this
    // post itself is filtered out first, so saving an unchanged
    // title always passes.
    {
        let existing: Vec<String> = st
            .posts
            .get()
            .posts
            .iter()
            .filter(|p| p.id != id)
            .map(|p| p.title.clone())
            .collect();
        if crate::model::dup_found(&existing, &title) {
            return Err(AppError::bad(crate::i18n::tf(
                "board.err_title_duplicate",
                &[("title", &title)],
            )));
        }
    }
    check_attachment_cap(&clean)?;
    // v0.0.40: post EDIT gets an undo — stash the whole previous
    // post first (kind "board-post-edited"; the pin/protect
    // toggles below share it).
    let prev = {
        let file = st.posts.get();
        file.posts.iter().find(|p| p.id == id).cloned().ok_or_else(|| AppError::bad(crate::i18n::t("board.post_not_found")))?
    };
    let prev_title = prev.title.clone();
    let token = crate::trash::stash(&st, "board-post-edited", &prev_title, serde_json::to_value(&prev)?, serde_json::json!({}))?;
    st.posts.update(|file| {
        let p = file.posts.iter_mut().find(|p| p.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("board.post_not_found")))?;
        // v0.0.75: a board read/write viewer may edit ANY post,
        // protected included, whoever wrote it (the old
        // author-match and protected-admin checks are removed).
        // The author itself never changes here: the submitted
        // author value is not applied, so editing someone else's
        // post cannot re-assign it.
        p.title = title;
        p.html = clean;
        // v0.0.76 (item 1): the expanded checkbox is applied
        // exactly as submitted (ticked = fully expanded,
        // unticked = one line) — the pre-edit post was stashed
        // above, so Undo restores the previous setting too.
        p.expanded = f.expanded.is_some();
        // v0.0.55 (item 2): the "Mark as new!" flag is MANUAL
        // and only here — the shared `apply_new_flag_form`
        // rule (see model.rs): ticking re-flags an expired flag
        // from now and keeps a live flag's set-time, unticking
        // clears it. Editing the title/body never sets it.
        let (is_new, new_set_at, new_duration_hours) = crate::model::apply_new_flag_form(
            p.is_new,
            &p.new_set_at,
            p.new_duration_hours,
            f.is_new.is_some(),
            f.new_duration_hours.as_deref().unwrap_or(""),
        );
        p.is_new = is_new;
        p.new_set_at = new_set_at;
        p.new_duration_hours = new_duration_hours;
        p.updated_at = now_iso();
        Ok(())
    })?;
    let view = resolve_view(&st, &v, &BoardQuery::default());
    Ok((
        crate::trash::undo_headers_with_action(&token, &prev_title, "edit"),
        html! {
            (list_markup(&st.posts.get().posts, &v, &view))
            div id="composer" hx-swap-oob="true" {}
        },
    ))
}

async fn remove(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<(HeaderMap, Markup), AppError> {
    // v0.0.75: DELETE is a board-admin action like every other
    // write — board read/write passes (sas/editor included,
    // protected posts included; the second confirm is a UI
    // safety catch, not a permission), read-only gets 403 and
    // anonymous 401. Every mutation is still backed up
    // (store.rs `update` -> `system_snapshot`), and the Undo
    // toast below restores the post, so a delete is recoverable.
    require_board_write(&v)?;
    // v0.0.14: the post's uploads (images + file attachments) are
    // captured BEFORE the removal; afterwards, any of them that
    // no remaining post references are deleted from
    // data/uploads/ — attachments die with their post. A clone
    // (or another post quoting the same file) keeps it alive.
    let removed_refs: Vec<String> = {
        let file = st.posts.get();
        let Some(post) = file.posts.iter().find(|p| p.id == id) else {
            return Err(AppError::bad(crate::i18n::t("board.post_not_found")));
        };
        let mut refs = upload_refs(&post.html, "src");
        refs.extend(upload_refs(&post.html, "href"));
        refs.sort();
        refs.dedup();
        refs
    };
    // v0.0.30 §undo-delete: stash the whole post + its slot first,
    // so the Undo toast can put it back with pin, protection and
    // tags intact.
    let (post, index) = {
        let file = st.posts.get();
        let Some(i) = file.posts.iter().position(|p| p.id == id) else {
            return Err(AppError::bad(crate::i18n::t("board.post_not_found")));
        };
        (file.posts[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "board-post",
        &post.title,
        serde_json::to_value(&post)?,
        serde_json::json!({ "index": index }),
    )?;
    st.posts.update(|f| {
        let Some(i) = f.posts.iter().position(|p| p.id == id) else {
            anyhow::bail!(crate::i18n::t("board.post_not_found"));
        };
        f.posts.remove(i);
        Ok(())
    })?;
    let remaining: Vec<String> = st.posts.get().posts.iter().map(|p| p.html.clone()).collect();
    let remaining_refs: Vec<&str> = remaining.iter().map(|h| h.as_str()).collect();
    let orphans = orphaned_uploads(&removed_refs, &remaining_refs);
    if !orphans.is_empty() {
        // Undo needs the bytes back too: copy each orphaned file
        // into the trash BEFORE unlinking it, so the restore can
        // put the post's images/links back as well as its text.
        // A file that cannot be copied is still deleted (the old
        // behaviour) — the post itself still restores.
        let dir = st.cfg.data_dir.join("uploads");
        for r in &orphans {
            if let Some(name) = r.strip_prefix("/uploads/") {
                if !name.is_empty() && !name.contains('/') && !name.contains('\\') && !name.contains("..") {
                    let _ = crate::trash::stash_file(&st, &token, &dir.join(name));
                }
            }
        }
        delete_upload_files(&st, &orphans);
    }
    Ok((crate::trash::undo_headers(&token, &post.title), html! {}))
}

async fn clone(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<(HeaderMap, Markup), AppError> {
    require_board_write(&v)?;
    // v0.0.30 TRUE-CLONE: the copy keeps EVERYTHING of the
    // original — pinned, protected, tags, body — only the id and
    // the timestamps are new (and the title gains " (copy)").
    // A clone of a pinned post stays pinned; a clone of a
    // protected post stays protected. The copy keeps the original
    // author unless a logged-in user clones as themself (Windows
    // display name for SSO users).
    let author = v.display_name(&st);
    // v0.0.40: build the copy first and stash it as
    // "board-post-new" (undo removes the copy).
    let (copy, at) = {
        let file = st.posts.get();
        let Some(i) = file.posts.iter().position(|p| p.id == id) else {
            return Err(AppError::bad(crate::i18n::t("board.post_not_found")));
        };
        let mut copy = file.posts[i].clone();
        copy.id = new_id();
        if let Some(a) = &author {
            copy.author = a.clone();
        }
        // v0.0.57 (item 1): the "(copy)" name must be unique under
        // the SAME rule as the create/update forms (trim +
        // case-insensitive, model.rs `dup_norm`) — the old code
        // always used "X (copy)", so cloning one post twice made
        // two posts with the same title, which the create form
        // would then refuse to edit.
        let existing: Vec<String> = file.posts.iter().map(|p| p.title.clone()).collect();
        let base = copy.title.clone();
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
        let now = now_iso();
        copy.created = now.clone();
        copy.updated_at = now;
        (copy, i + 1)
    };
    let copy_title = copy.title.clone();
    let token = crate::trash::stash(&st, "board-post-new", &copy_title, serde_json::to_value(&copy)?, serde_json::json!({}))?;
    st.posts.update(|f| {
        // Insert right after the original in stored order, so the clone
        // shows up right next to it in the (newest-first) display.
        let at = at.min(f.posts.len());
        f.posts.insert(at, copy.clone());
        Ok(())
    })?;
    let view = resolve_view(&st, &v, &BoardQuery::default());
    Ok((
        crate::trash::undo_headers_with_action(&token, &copy_title, "clone"),
        list_markup(&st.posts.get().posts, &v, &view),
    ))
}

async fn toggle_pin(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<(HeaderMap, Markup), AppError> {
    require_board_write(&v)?;
    // v0.0.40: undoable like every other mutation — stash the
    // pre-toggle post as "board-post-edited".
    let prev = {
        let file = st.posts.get();
        file.posts.iter().find(|p| p.id == id).cloned().ok_or_else(|| AppError::bad(crate::i18n::t("board.post_not_found")))?
    };
    let label = prev.title.clone();
    let token = crate::trash::stash(&st, "board-post-edited", &label, serde_json::to_value(&prev)?, serde_json::json!({}))?;
    st.posts.update(|f| {
        let p = f.posts.iter_mut().find(|p| p.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("board.post_not_found")))?;
        p.pinned = !p.pinned;
        p.updated_at = now_iso();
        Ok(())
    })?;
    let view = resolve_view(&st, &v, &BoardQuery::default());
    Ok((
        crate::trash::undo_headers_with_action(&token, &label, "edit"),
        list_markup(&st.posts.get().posts, &v, &view),
    ))
}

async fn toggle_protect(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<(HeaderMap, Markup), AppError> {
    // v0.0.75: protecting/unprotecting is a board-admin action
    // (board read/write), like pin/clone/delete.
    require_board_write(&v)?;
    // v0.0.40: undoable — same "board-post-edited" stash.
    let prev = {
        let file = st.posts.get();
        file.posts.iter().find(|p| p.id == id).cloned().ok_or_else(|| AppError::bad(crate::i18n::t("board.post_not_found")))?
    };
    let label = prev.title.clone();
    let token = crate::trash::stash(&st, "board-post-edited", &label, serde_json::to_value(&prev)?, serde_json::json!({}))?;
    st.posts.update(|f| {
        let p = f.posts.iter_mut().find(|p| p.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("board.post_not_found")))?;
        p.protected = !p.protected;
        p.updated_at = now_iso();
        Ok(())
    })?;
    let view = resolve_view(&st, &v, &BoardQuery::default());
    Ok((
        crate::trash::undo_headers_with_action(&token, &label, "edit"),
        list_markup(&st.posts.get().posts, &v, &view),
    ))
}

#[derive(Deserialize)]
struct MoveForm {
    /// Insert the dragged post immediately before this post (in
    /// displayed order), or at the end of the displayed list when null.
    /// A full re-order list would need every post id, but the board is
    /// paged — the frontend only has the current page in the DOM — so
    /// a single move is the honest API for a drag.
    before: Option<String>,
}

/// POST /panels/board/posts/{id}/move — drag-and-drop target for posts.
/// A board read/write viewer may re-order the board (v0.0.75). The
/// move is applied to the *displayed* order (pinned first, then
/// newest first) and stored back: the stored vec is chronological,
/// so it is the reverse of the displayed order. Pinned posts always
/// re-sort to the top on the next render, so dragging works within
/// the pinned group and within the unpinned group.
async fn move_post(State(st): State<AppState>, v: Viewer, Path(id): Path<String>, Json(f): Json<MoveForm>) -> Result<(HeaderMap, Markup), AppError> {
    require_board_write(&v)?;
    // v0.0.40: undoable — a drag rewrites the whole stored order,
    // so the stash carries the previous id order ("board-posts-
    // order"); undo re-sorts the vec back.
    let (prev_ids, label) = {
        let file = st.posts.get();
        let label = file.posts.iter().find(|p| p.id == id).map(|p| p.title.clone()).ok_or_else(|| AppError::bad(crate::i18n::t("board.post_not_found")))?;
        (file.posts.iter().map(|p| p.id.clone()).collect::<Vec<_>>(), label)
    };
    let token = crate::trash::stash(&st, "board-posts-order", &label, serde_json::json!({ "ids": prev_ids }), serde_json::json!({}))?;
    st.posts.update(|file| {
        // Dragging re-orders the DEFAULT display (pinned first, then
        // newest first): the drag target is a position in that list,
        // not in whatever sort the viewer happens to have picked, so
        // a drag while sorted oldest-first would otherwise store a
        // scrambled order. The list re-renders in the viewer's saved
        // sort afterwards (see the resolve_view below).
        let mut displayed: Vec<Post> = display_order(&file.posts.iter().collect::<Vec<_>>(), BoardSort::Newest).into_iter().cloned().collect();
        let Some(from) = displayed.iter().position(|p| p.id == id) else {
            anyhow::bail!(crate::i18n::t("board.post_not_found"));
        };
        // v0.0.75: a protected post moves like any other for a
        // board read/write viewer (the old admin-only move check
        // is removed; require_board_write above is the gate).
        let mut post = displayed.remove(from);
        // A drag is a change to this post: stamp it.
        post.updated_at = now_iso();
        let at = match &f.before {
            Some(b) => displayed.iter().position(|p| &p.id == b).unwrap_or(displayed.len()),
            None => displayed.len(),
        };
        displayed.insert(at, post);
        // v0.0.22: store so display_order(Newest) restores this exact
        // order. Newest = reverse within each pin group, so we store
        // each group reversed (pinned first group, then unpinned).
        // The old full-list reverse scrambled inter-group positions
        // and made drag appear to succeed (toast) while the next
        // render sorted everything back to the previous order.
        let mut pinned: Vec<Post> = displayed.iter().filter(|p| p.pinned).cloned().collect();
        let mut rest: Vec<Post> = displayed.iter().filter(|p| !p.pinned).cloned().collect();
        pinned.reverse();
        rest.reverse();
        file.posts = pinned.into_iter().chain(rest).collect();
        Ok(())
    })?;
    let view = resolve_view(&st, &v, &BoardQuery::default());
    Ok((
        crate::trash::undo_headers_with_action(&token, &label, "drag"),
        list_markup(&st.posts.get().posts, &v, &view),
    ))
}



// ------------------------------------------------------------------
// Excel export (v0.0.13 §3): GET /panels/board/export.xlsx
//
// The WHOLE board, one post per row, in display order (pinned
// first, then newest first — the board's default view, unfiltered:
// the export is an archive, not the current search). Columns:
//   # · Title · Author · Created · Updated · Pinned · Protected ·
//   Content (text) · Content (HTML) · Attachments · Images
// "Preserve formatting" honestly: a spreadsheet cell cannot hold
// HTML, so the post travels twice — as readable TEXT (paragraph
// and line breaks kept, so the cell reads like the post) and as
// the original HTML source (nothing lost; paste it back into an
// editor to get the formatting back). Uploaded IMAGES are
// embedded for real: each image a post references under
// /uploads/ is read from the data dir and anchored into the
// Images cell, scaled to fit the row (an image format the xlsx
// writer cannot embed — e.g. some WebP — is skipped there but
// still named in the Attachments column). Arbitrary FILES cannot
// be embedded in a spreadsheet at all, so attachments are listed
// by name (with the /uploads/ path) instead of embedded — the
// files themselves live in data/uploads/ and in every backup.
/// v0.0.14: the maximum number of FILE attachments per post
/// (Lock's cap). Images are not counted — they are content, not
/// attachments; a file attachment is an `<a href="/uploads/…">`
/// whose target is not an image file.
pub const MAX_FILE_ATTACHMENTS: usize = 5;

const IMAGE_EXTS: [&str; 6] = ["png", "jpg", "jpeg", "gif", "webp", "ico"];

/// The distinct FILE attachments of a post's HTML.
fn file_attachments(html: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    for r in upload_refs(html, "href") {
        let ext = r.rsplit('.').next().unwrap_or("").to_lowercase();
        if !IMAGE_EXTS.contains(&ext.as_str()) && !out.contains(&r) {
            out.push(r);
        }
    }
    out
}

/// Refuse a post (create / update) over the attachment cap.
fn check_attachment_cap(html: &str) -> Result<(), AppError> {
    let n = file_attachments(html).len();
    if n > MAX_FILE_ATTACHMENTS {
        return Err(AppError::bad(crate::i18n::tf("board.err_attachment_cap", &[("max", &MAX_FILE_ATTACHMENTS.to_string()), ("count", &n.to_string())])));
    }
    Ok(())
}

/// Which of `removed_refs` no remaining post references any more
/// (pure, so it is unit-testable): those files are deleted from
/// `data/uploads/` when a post is deleted (v0.0.14 — attachments
/// die with their post, like the post itself; a clone or another
/// post quoting the same upload keeps the file alive).
fn orphaned_uploads(removed_refs: &[String], remaining_htmls: &[&str]) -> Vec<String> {
    removed_refs
        .iter()
        .filter(|r| !remaining_htmls.iter().any(|h| h.contains(r.as_str())))
        .cloned()
        .collect()
}

/// Delete a post's orphaned upload files from disk. Only plain
/// top-level `/uploads/<file>` names are touched (no subdirectories,
/// no path games — upload_refs only yields `/uploads/…` strings and
/// the file part must be a bare filename). Missing files are fine
/// (already gone); other errors are ignored on purpose: the post
/// deletion has already succeeded and must not fail over cleanup.
fn delete_upload_files(st: &AppState, refs: &[String]) {
    let dir = st.cfg.data_dir.join("uploads");
    for r in refs {
        let Some(name) = r.strip_prefix("/uploads/") else { continue };
        if name.is_empty() || name.contains('/') || name.contains('\\') || name.contains("..") {
            continue;
        }
        let _ = std::fs::remove_file(dir.join(name));
    }
}

fn html_to_text(html: &str) -> String {
    // Block boundaries become line breaks BEFORE the tags go.
    let mut h = html.to_string();
    for tag in ["</p>", "</li>", "</h1>", "</h2>", "</h3>", "</h4>", "</div>", "</blockquote>", "</tr>"] {
        h = h.replace(tag, "\n");
    }
    h = h.replace("<br>", "\n").replace("<br/>", "\n").replace("<br />", "\n");
    let text = ammonia::Builder::empty().clean(&h).to_string();
    let text = text
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&nbsp;", " ");
    let mut out: Vec<&str> = vec![];
    for line in text.lines() {
        let line = line.trim();
        if line.is_empty() && out.last().map(|l| l.is_empty()).unwrap_or(true) {
            continue; // collapse runs of blank lines to one
        }
        out.push(line);
    }
    out.join("\n").trim().to_string()
}

/// Every `/uploads/…` path referenced by an <a href> (attachments)
/// or an <img src> (images) in the post HTML, in document order.
fn upload_refs(html: &str, attr: &str) -> Vec<String> {
    let pat = format!("{attr}=\"/uploads/");
    let mut out: Vec<String> = vec![];
    let mut rest = html;
    while let Some(i) = rest.find(&pat) {
        let tail = &rest[i + pat.len()..];
        let Some(end) = tail.find('"') else { break };
        let path = format!("/uploads/{}", &tail[..end]);
        if !out.contains(&path) {
            out.push(path);
        }
        rest = &tail[end..];
    }
    out
}

/// v0.0.64 (item 6 audit): Excel cells hold at most 32,767
/// characters; rust_xlsxwriter errors on a longer string, which
/// used to fail the WHOLE export because one post was long.
/// Truncate on a char boundary (kanji/emoji safe) with a marker.
fn xlsx_cell(s: &str) -> String {
    const MAX: usize = 32_767;
    if s.chars().count() <= MAX {
        return s.to_string();
    }
    let mut out: String = s.chars().take(MAX - 1).collect();
    out.push('…');
    out
}

async fn export_xlsx(State(st): State<AppState>) -> Result<Response, AppError> {
    use rust_xlsxwriter::{Format, Image, Workbook};
    let file = st.posts.get();
    let ordered = display_order(&file.posts.iter().collect::<Vec<_>>(), BoardSort::Newest);
    let mut wb = Workbook::new();
    let ws = wb.add_worksheet();
    ws.set_name(&crate::i18n::t("board.title")).map_err(anyhow::Error::from)?;
    let head = Format::new().set_bold().set_background_color(0xD9E2F3u32);
    let wrap = Format::new().set_text_wrap();
    let title_fmt = Format::new().set_bold().set_text_wrap();
    let headers = ["#".to_string(), crate::i18n::t("board.col_title"), crate::i18n::t("board.author"), crate::i18n::t("board.col_created"), crate::i18n::t("board.col_updated"), crate::i18n::t("board.col_pinned"), crate::i18n::t("board.col_protected"), crate::i18n::t("board.col_content_text"), crate::i18n::t("board.col_content_html"), crate::i18n::t("board.col_attachments"), crate::i18n::t("board.col_images")];
    let widths = [5.0, 42.0, 16.0, 19.0, 19.0, 8.0, 10.0, 90.0, 60.0, 30.0, 26.0];
    for (c, (h, w)) in headers.iter().zip(widths.iter()).enumerate() {
        ws.write_string_with_format(0, c as u16, h.as_str(), &head).map_err(anyhow::Error::from)?;
        ws.set_column_width(c as u16, *w).map_err(anyhow::Error::from)?;
    }
    ws.set_freeze_panes(1, 0).map_err(anyhow::Error::from)?;
    ws.autofilter(0, 0, ordered.len() as u32, (headers.len() - 1) as u16).map_err(anyhow::Error::from)?;
    for (i, p) in ordered.iter().enumerate() {
        let row = (i + 1) as u32;
        ws.write_number(row, 0, (i + 1) as f64).map_err(anyhow::Error::from)?;
        ws.write_string_with_format(row, 1, &xlsx_cell(&p.title), &title_fmt).map_err(anyhow::Error::from)?;
        ws.write_string(row, 2, &xlsx_cell(&p.author)).map_err(anyhow::Error::from)?;
        ws.write_string(row, 3, &p.created).map_err(anyhow::Error::from)?;
        ws.write_string(row, 4, &p.updated_at).map_err(anyhow::Error::from)?;
        ws.write_string(row, 5, if p.pinned { crate::i18n::t("board.yes") } else { String::new() }).map_err(anyhow::Error::from)?;
        ws.write_string(row, 6, if p.protected { crate::i18n::t("board.yes") } else { String::new() }).map_err(anyhow::Error::from)?;
        ws.write_string_with_format(row, 7, &xlsx_cell(&html_to_text(&p.html)), &wrap).map_err(anyhow::Error::from)?;
        ws.write_string_with_format(row, 8, &xlsx_cell(&p.html), &wrap).map_err(anyhow::Error::from)?;
        let attachments = upload_refs(&p.html, "href");
        let images = upload_refs(&p.html, "src");
        let mut names: Vec<String> = attachments.clone();
        for img in &images {
            if !names.contains(img) {
                names.push(img.clone());
            }
        }
        ws.write_string_with_format(row, 9, &xlsx_cell(&names.join("\n")), &wrap).map_err(anyhow::Error::from)?;
        // Embed the images into the Images cell, stacked by
        // shrinking: each image is scaled to at most 140x64 px
        // and the row grows to fit the tallest. A file that is
        // missing or in a format the writer cannot embed is
        // skipped (its path is already in Attachments).
        let mut tallest = 0f64;
        let mut col_offset = 0f64;
        for img_path in &images {
            let rel = img_path.trim_start_matches("/uploads/");
            // v0.0.64 (item 6 audit): only a bare top-level upload
            // name is ever read from disk here — the same guard
            // delete_upload_files already had. A hand-edited post
            // HTML referencing /uploads/../admindash4.json must
            // not make the export read outside uploads/.
            if rel.is_empty() || rel.contains('/') || rel.contains('\\') || rel.contains("..") {
                continue;
            }
            let full = st.cfg.data_dir.join("uploads").join(rel);
            let Ok(bytes) = std::fs::read(&full) else { continue };
            let Ok(image) = Image::new_from_buffer(&bytes) else { continue };
            let (iw, ih) = (image.width() as f64, image.height() as f64);
            if iw <= 0.0 || ih <= 0.0 {
                continue;
            }
            let scale = (140.0f64 / iw).min(64.0f64 / ih).min(1.0f64);
            // rust_xlsxwriter's Image setters are consuming
            // builders — rebind through each call.
            let image = image
                .set_scale_width(scale)
                .set_scale_height(scale)
                .set_alt_text(format!("{img_path} (post: {})", p.title));
            ws.insert_image_with_offset(row, 10, &image, col_offset as u32, 0).map_err(anyhow::Error::from)?;
            tallest = tallest.max(ih * scale);
            col_offset += iw * scale + 4.0;
        }
        if tallest > 0.0 {
            ws.set_row_height(row, (tallest * 0.75 + 6.0) as f64).map_err(anyhow::Error::from)?;
        }
        ws.write_string(row, 10, &xlsx_cell(&if images.is_empty() { String::new() } else { images.join("\n") })).map_err(anyhow::Error::from)?;
    }
    let buf = wb.save_to_buffer().map_err(anyhow::Error::from)?;
    Ok((
        [
            (header::CONTENT_TYPE, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
            (header::CONTENT_DISPOSITION, "attachment; filename=\"admindash4-message-board.xlsx\""),
        ],
        buf,
    )
        .into_response())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// v0.0.64 (item 6 audit): Excel cells cap at 32,767 chars on
    /// a char boundary; short cells pass through untouched.
    #[test]
    fn xlsx_cell_caps_long_text() {
        assert_eq!(xlsx_cell("漢字👍"), "漢字👍");
        let long = "漢".repeat(40_000);
        let capped = xlsx_cell(&long);
        assert_eq!(capped.chars().count(), 32_767);
        assert!(capped.ends_with('…'));
    }

    fn post(id: &str, title: &str, html: &str, created: &str, pinned: bool) -> Post {
        Post {
            id: id.to_string(),
            author: "bob".to_string(),
            title: title.to_string(),
            html: html.to_string(),
            created: created.to_string(),
            updated_at: created.to_string(),
            pinned,
            protected: false,
            tags: vec![],
            is_new: false,
            new_set_at: String::new(),
            new_duration_hours: 0,
            expanded: false,
        }
    }

    /// Stored order is chronological: Banana (oldest), apple, Cherry
    /// (newest, with an attachment), plus a pinned post.
    fn sample() -> Vec<Post> {
        vec![
            post("1", "Banana", "<p>first</p>", "2026-11-19T10:00:00Z", false),
            post("2", "apple", "<p>second</p>", "2026-11-20T10:00:00Z", false),
            post(
                "3",
                "Cherry",
                "<p>third <a href=\"/uploads/f.pdf\">f.pdf</a></p>",
                "2026-11-21T10:00:00Z",
                false,
            ),
            post("4", "Pinned", "<p>sticky</p>", "2026-11-18T10:00:00Z", true),
        ]
    }

    fn titles(posts: &[Post], sort: BoardSort) -> Vec<String> {
        display_order(&posts.iter().collect::<Vec<_>>(), sort).iter().map(|p| p.title.clone()).collect()
    }

    /// v0.0.55 (item 2) — the "Mark as new!" flag on posts:
    /// expiry from the stored timestamp + duration, so a
    /// flag restored two weeks later is dead (never
    /// re-animated by the restore time).
    #[test]
    fn post_new_flag_expiry() {
        let mut p = post("n", "New post", "<p>x</p>", "2026-12-08T10:00:00Z", false);
        assert!(!p.is_new_active());
        p.set_new_flag(72);
        let set = chrono::DateTime::parse_from_rfc3339(&p.new_set_at)
            .unwrap()
            .with_timezone(&chrono::Utc);
        assert!(p.is_new_active_at(set + chrono::Duration::hours(71)));
        assert!(!p.is_new_active_at(set + chrono::Duration::hours(73)));
        assert!(!p.is_new_active_at(set + chrono::Duration::days(14)));
        // A 1-week flag set 10 days ago is expired even though
        // its data file was restored yesterday.
        p.set_new_flag(168);
        p.new_set_at = (set - chrono::Duration::days(10))
            .to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
        assert!(!p.is_new_active());
        assert!(p.clear_expired_new());
        assert!(!p.is_new && p.new_set_at.is_empty() && p.new_duration_hours == 0);
        // An unparsable stored timestamp never renders.
        p.is_new = true;
        p.new_set_at = "not-a-date".into();
        p.new_duration_hours = 72;
        assert!(!p.is_new_active());
    }

    #[test]
    fn sort_newest_is_default_and_pinned_stays_first() {
        assert_eq!(
            titles(&sample(), BoardSort::Newest),
            vec!["Pinned", "Cherry", "apple", "Banana"]
        );
    }

    #[test]
    fn sort_oldest() {
        assert_eq!(
            titles(&sample(), BoardSort::Oldest),
            vec!["Pinned", "Banana", "apple", "Cherry"]
        );
    }

    #[test]
    fn sort_alphabetical_is_case_insensitive() {
        assert_eq!(
            titles(&sample(), BoardSort::Alphabetical),
            vec!["Pinned", "apple", "Banana", "Cherry"]
        );
    }

    #[test]
    fn sort_attachment_first_then_newest() {
        assert_eq!(
            titles(&sample(), BoardSort::Attachment),
            vec!["Pinned", "Cherry", "apple", "Banana"]
        );
    }

    #[test]
    fn sort_parse_falls_back_to_newest() {
        assert_eq!(BoardSort::parse("oldest"), BoardSort::Oldest);
        assert_eq!(BoardSort::parse("ALPHABETICAL"), BoardSort::Alphabetical);
        assert_eq!(BoardSort::parse("attachment"), BoardSort::Attachment);
        assert_eq!(BoardSort::parse("nonsense"), BoardSort::Newest);
        assert_eq!(BoardSort::parse(""), BoardSort::Newest);
    }

    #[test]
    fn attachment_links_become_chips_and_plain_links_do_not() {
        let html = "<p>See <a href=\"/uploads/f.pdf\">f.pdf</a> and \
            <a href=\"https://example.com\">example</a>.</p>";
        let out = decorate_attachments(html);
        assert!(
            out.contains("<a class=\"attachment-link\" href=\"/uploads/f.pdf\" target=\"_blank\" rel=\"noopener\">"),
            "upload link should gain the chip class and open in a new tab: {out}"
        );
        assert!(
            out.contains("<use href=\"/static/icons.svg#paperclip\"/>"),
            "upload link should gain the paperclip: {out}"
        );
        assert!(
            out.contains("<a href=\"https://example.com\" target=\"_blank\" rel=\"noopener\">example</a>"),
            "plain link must gain target/rel (v3.5 §5) and nothing else: {out}"
        );
    }

    #[test]
    fn link_with_explicit_target_is_left_alone() {
        let html = "<p><a href=\"https://example.com\" target=\"_self\">example</a></p>";
        let out = decorate_attachments(html);
        assert!(
            out.contains("<a href=\"https://example.com\" target=\"_self\" rel=\"noopener\">"),
            "an explicit target must be kept, only rel is added: {out}"
        );
        assert!(!out.contains("_blank"), "no new-tab target may be forced in: {out}");
    }

    /// v3.5 §4: a pinned post renders collapsed (no `open` on its
    /// <details>) and single-line, exactly like an unpinned post.
    #[test]
    fn pinned_post_renders_closed_and_single_line() {
        use crate::auth::{Role, User};
        let v = Viewer {
            user: Some(User { name: "bob".to_string(), role: Role::User }),
            theme: None,
            sso: false,
            domain: false, short_host: false, group: None, access: Default::default(),
        };
        let pinned = post("9", "Pinned", "<p>sticky</p>", "2026-11-18T10:00:00Z", true);
        let out = post_markup(&pinned, &v, true).into_string();
        assert!(out.contains("<details"), "single-line view must be a <details>: {out}");
        assert!(!out.contains(" open"), "a pinned post must NOT render open: {out}");
        assert!(out.contains("class=\"post single-line\""), "pinned post must keep the single-line row: {out}");
        let plain = post("8", "Plain", "<p>normal</p>", "2026-11-19T10:00:00Z", false);
        let out2 = post_markup(&plain, &v, true).into_string();
        assert!(!out2.contains(" open"), "an unpinned post must not render open either: {out2}");
    }

    /// v0.0.76 (item 1): an `expanded` post renders its
    /// single-line <details> OPEN (full body, no click); a
    /// plain post and a pinned-but-not-expanded post stay
    /// closed. The composer checkbox reflects the flag.
    #[test]
    fn expanded_post_renders_open_in_single_line() {
        use crate::auth::{Role, User};
        let v = Viewer {
            user: Some(User { name: "sas".to_string(), role: Role::Editor }),
            theme: None, sso: false, domain: false, short_host: false,
            group: None, access: Default::default(),
        };
        let mut exp = post("e1", "Expanded", "<p>full body</p>", "2026-12-16T10:00:00Z", false);
        exp.expanded = true;
        let out = post_markup(&exp, &v, true).into_string();
        assert!(out.contains(" open"), "expanded post renders <details open>: {out}");
        assert!(out.contains("data-expanded=\"1\""), "expanded stamp present: {out}");
        assert!(out.contains("full body"), "body is in the row: {out}");
        let plain = post("e2", "Plain", "<p>x</p>", "2026-12-16T10:00:00Z", true);
        let out2 = post_markup(&plain, &v, true).into_string();
        assert!(!out2.contains(" open"), "pinned alone never expands: {out2}");
        assert!(!out2.contains("data-expanded"), "plain post has no stamp: {out2}");
        // Full view carries the stamp too (no <details> there).
        let out3 = post_markup(&exp, &v, false).into_string();
        assert!(out3.contains("data-expanded=\"1\""), "full view stamp: {out3}");
        // Composer: ticked for an expanded post, unticked new.
        let form = composer_form("/panels/board/posts/e1", "Expanded", "<p>full body</p>",
            Some("e1"), "sas", true, true, Some(&exp), false, "[]").into_string();
        assert!(form.contains("name=\"expanded\""), "checkbox present: {form}");
        assert!(form.contains("checked"), "checkbox ticked for expanded post: {form}");
        let form2 = composer_form("/panels/board/posts", "", "", None, "sas", false, false, None, false, "[]").into_string();
        let at = form2.find("name=\"expanded\"").expect("checkbox in new-post form");
        assert!(!form2[at..at + 40].contains("checked"), "new post starts unticked: {form2}");
    }

    /// v0.0.13 §2: the search filter matches title or content,
    /// case-insensitively; an empty query matches everything.
    #[test]
    fn search_filter_matches_title_and_content() {
        let posts = sample();
        assert!(post_matches(&posts[0], &"banana".to_string()));
        assert!(post_matches(&posts[0], &"first".to_string())); // content
        assert!(post_matches(&posts[1], &"SECOND".to_lowercase()));
        assert!(!post_matches(&posts[1], &"banana".to_string()));
        assert!(post_matches(&posts[1], &"".to_string()));
    }

    /// v0.0.75 two modes: board read/write (power by default —
    /// sas/editor — and admin always) sees EVERY icon on every
    /// post, protected included; read-only (none group) and
    /// anonymous see no write icons at all. AccessFile::default
    /// carries the shipped matrix (power board RW, none RO), and
    /// the test viewers derive their group from their role.
    #[test]
    fn board_icons_follow_the_matrix() {
        use crate::auth::{Role, User};
        let mk = |user: Option<User>| Viewer { user, theme: None, sso: false, domain: false, short_host: false, group: None, access: Default::default() };
        let admin = mk(Some(User { name: "admin".into(), role: Role::Admin }));
        let sas = mk(Some(User { name: "sas".into(), role: Role::Editor })); // power: board read/write
        let none = mk(Some(User { name: "none".into(), role: Role::User })); // none: read-only
        let anon = mk(None);
        let mut p = post("7", "Hello", "<p>body</p>", "2026-11-19T10:00:00Z", false);
        p.protected = true; // the hard case: protected + someone else's
        for (label, v) in [("admin", &admin), ("sas/power", &sas)] {
            let out = post_markup(&p, v, true).into_string();
            for needle in ["data-action=\"delete-post\"", "data-board-action=\"protect\"",
                           "data-board-action=\"pin\"", "data-board-action=\"clone\"",
                           "/panels/board/posts/7/edit", "post-drag"] {
                assert!(out.contains(needle), "{label} sees {needle} on a protected post: {out}");
            }
        }
        for (label, v) in [("none/read-only", &none), ("anonymous", &anon)] {
            let out = post_markup(&p, v, true).into_string();
            for needle in ["data-action=\"delete-post\"", "data-board-action=",
                           "/panels/board/posts/7/edit", "post-drag"] {
                assert!(!out.contains(needle), "{label} must NOT see {needle}: {out}");
            }
        }
    }

    /// v0.0.75 handler level, through the REAL router (acl_guard
    /// included): sas (power, board read/write) can protect,
    /// edit and DELETE a protected post written by admin; none
    /// (read-only) is refused 403 and anonymous 401, with the
    /// post untouched by their attempts.
    #[tokio::test]
    async fn board_read_write_is_board_admin() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-board-two-modes-test-{}",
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
            main_host: None,
            default_site_board: None,
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        st.posts
            .update(|f| {
                f.posts.push(Post {
                    id: "prot1".to_string(),
                    author: "admin".to_string(),
                    title: "Protected by admin".to_string(),
                    html: "<p>body</p>".to_string(),
                    created: "2026-11-01T00:00:00Z".to_string(),
                    updated_at: "2026-11-01T00:00:00Z".to_string(),
                    pinned: false,
                    protected: true,
                    tags: vec![],
                    is_new: false,
                    new_set_at: String::new(),
                    new_duration_hours: 0,
                    expanded: false,
                });
                Ok(())
            })
            .unwrap();
        let cookie_for = |name: &str, role: crate::auth::Role| {
            let token = st.sessions.create(crate::auth::User { name: name.into(), role });
            format!("{}={token}", crate::auth::SESSION_COOKIE)
        };
        let call = |method: &'static str, uri: &'static str, cookie: Option<String>, body: Body, ctype: Option<&'static str>| {
            let st = st.clone();
            async move {
                let mut b = Request::builder().method(method).uri(uri);
                if let Some(c) = cookie { b = b.header("cookie", c); }
                if let Some(t) = ctype { b = b.header("content-type", t); }
                crate::router(st).oneshot(b.body(body).unwrap()).await.unwrap().status()
            }
        };
        // Read-only (none) and anonymous cannot delete it.
        let none = cookie_for("none", crate::auth::Role::User);
        assert_eq!(
            call("DELETE", "/panels/board/posts/prot1", Some(none), Body::empty(), None).await,
            StatusCode::FORBIDDEN, "read-only delete is 403");
        assert_eq!(
            call("DELETE", "/panels/board/posts/prot1", None, Body::empty(), None).await,
            StatusCode::UNAUTHORIZED, "anonymous delete is 401");
        assert!(st.posts.get().posts.iter().any(|p| p.id == "prot1"), "post untouched");
        // sas (power, board read/write): unprotect, edit, delete.
        let sas = cookie_for("sas", crate::auth::Role::Editor);
        assert_eq!(
            call("POST", "/panels/board/posts/prot1/protect", Some(sas.clone()), Body::empty(), None).await,
            StatusCode::OK, "sas can unprotect");
        assert!(!st.posts.get().posts.iter().find(|p| p.id == "prot1").unwrap().protected);
        assert_eq!(
            call("POST", "/panels/board/posts/prot1", Some(sas.clone()),
                 Body::from("author=admin&title=Protected+by+admin&html=%3Cp%3Eedited+by+sas%3C%2Fp%3E"),
                 Some("application/x-www-form-urlencoded")).await,
            StatusCode::OK, "sas can edit admin's post");
        let edited = st.posts.get().posts.iter().find(|p| p.id == "prot1").unwrap().clone();
        assert!(edited.html.contains("edited by sas"), "edit landed: {}", edited.html);
        assert_eq!(edited.author, "admin", "author is never re-assigned by an edit");
        assert_eq!(
            call("DELETE", "/panels/board/posts/prot1", Some(sas), Body::empty(), None).await,
            StatusCode::OK, "sas can delete");
        assert!(!st.posts.get().posts.iter().any(|p| p.id == "prot1"), "post deleted");
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// v0.0.13 §3 helpers: text keeps paragraph breaks, upload
    /// refs come out in order without duplicates.
    /// v0.0.14: file attachments are the non-image /uploads/
    /// links; the cap counts distinct files; orphaned_uploads
    /// keeps files another post still references.
    #[test]
    fn file_attachments_and_orphans() {
        let html = r#"<p><a href="/uploads/a.pdf">a</a> <a href="/uploads/b.zip">b</a> <img src="/uploads/pic.png"> <a href="/uploads/a.pdf">again</a></p>"#;
        assert_eq!(file_attachments(html), vec!["/uploads/a.pdf".to_string(), "/uploads/b.zip".to_string()]);
        assert!(check_attachment_cap(html).is_ok());
        let six = (0..6).map(|i| format!(r#"<a href="/uploads/f{i}.pdf">f</a>"#)).collect::<Vec<_>>().join(" ");
        assert!(check_attachment_cap(&six).is_err(), "6 files exceeds the cap of 5");
        let removed = vec!["/uploads/a.pdf".to_string(), "/uploads/keep.png".to_string()];
        let remaining = vec![r#"<img src="/uploads/keep.png">"#];
        assert_eq!(orphaned_uploads(&removed, &remaining), vec!["/uploads/a.pdf".to_string()]);
    }

    #[test]
    fn html_to_text_and_upload_refs() {
        let html = "<p>One &amp; two</p><p>Three<br>four</p>";
        assert_eq!(html_to_text(html), "One & two\nThree\nfour");
        let html2 = "<p><a href=\"/uploads/a.pdf\">a.pdf</a> <img src=\"/uploads/pic.png\"> <a href=\"/uploads/a.pdf\">again</a></p>";
        assert_eq!(upload_refs(html2, "href"), vec!["/uploads/a.pdf".to_string()]);
        assert_eq!(upload_refs(html2, "src"), vec!["/uploads/pic.png".to_string()]);
    }

    #[test]
    fn attachment_decoration_keeps_unicode_text_intact() {
        let html = "<p><a href=\"/uploads/ü.pdf\">Über Datei ✓</a></p>";
        let out = decorate_attachments(html);
        assert!(out.contains("Über Datei ✓"), "multi-byte text must survive: {out}");
        assert!(out.contains("attachment-link"), "chip class: {out}");
    }

    /// v0.0.30 TRUE-CLONE: cloning a pinned + protected post keeps
    /// BOTH flags (and the tags + body). Before the fix the clone
    /// handler reset pinned and protected to false, so the copy
    /// lost its pin and its lock — Lock's report. Driven through
    /// the REAL router (tower oneshot, same harness as the
    /// shortcut test in admin.rs): a throwaway data dir seeded
    /// from seed/admindash4.json, admin session created directly
    /// in AppState.sessions — no network, no login round-trip.
    #[tokio::test]
    async fn clone_keeps_pinned_protected_and_tags() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-board-clone-test-{}",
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
            main_host: None,
            default_site_board: None,
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        st.posts
            .update(|f| {
                f.posts.push(Post {
                    id: "pin1".to_string(),
                    author: "admin".to_string(),
                    title: "Pinned Secret".to_string(),
                    html: "<p>body</p>".to_string(),
                    created: "2026-11-01T00:00:00Z".to_string(),
                    updated_at: "2026-11-01T00:00:00Z".to_string(),
                    pinned: true,
                    protected: true,
                    tags: vec!["example".to_string()],
                    is_new: false,
                    new_set_at: String::new(),
                    new_duration_hours: 0,
                    expanded: false,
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
                    .uri("/panels/board/posts/pin1/clone")
                    .header("cookie", cookie)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK, "clone must succeed");
        let posts = st.posts.get().posts.clone();
        let copy = posts
            .iter()
            .find(|p| p.title == "Pinned Secret (copy)")
            .expect("the clone is stored");
        assert!(copy.pinned, "the clone of a pinned post stays pinned");
        assert!(copy.protected, "the clone of a protected post stays protected");
        assert_eq!(copy.tags, vec!["example".to_string()], "tags survive the clone");
        assert_eq!(copy.html, "<p>body</p>", "body survives the clone");
        assert_ne!(copy.id, "pin1", "the clone gets a fresh id");
        assert_ne!(
            copy.created, "2026-11-01T00:00:00Z",
            "the clone gets a fresh created stamp"
        );
        let pos = posts.iter().position(|p| p.id == "pin1").unwrap();
        assert_eq!(
            posts[pos + 1].id, copy.id,
            "the clone is inserted right after the original"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}








