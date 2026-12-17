

//! CopyPasta — quick copy/paste notes and files (admindash4 v0.0.2).
//!
//! Re-implemented from the Meteor original (`old/copypasta2/app`)
//! as a plain Rust + htmx page in the same theme as the rest of the
//! dashboard. The Meteor method names are kept as comments on the
//! Rust endpoint that replaces each one, so a reader coming from
//! the old code can find their way around:
//!
//!   Meteor method                 Rust endpoint
//!   ----------------------------  ----------------------------------
//!   files.insert                  POST /api/copypasta/files (multipart)
//!   notes.insert                  POST /copypasta/notes (form)
//!   items.toggleFavorite          POST /copypasta/{id}/favorite
//!   items.edit                    POST /copypasta/{id} (form: title/content/language)
//!   items.remove                  POST /copypasta/{id}/delete
//!   items.removeAll               POST /copypasta/remove-all
//!   items.getAll                  GET  /copypasta (the page itself)
//!   items.cleanExpired            POST /api/copypasta/clean-expired
//!   items.getNoteContent          GET  /api/copypasta/{id}/content
//!                                 (JSON {id, title, content} for
//!                                 notes; the file download for files)
//!   system.getDiskSpace           GET  /api/copypasta/disk
//!
//! Rules kept from the original:
//!   * newest first; favourites pin to the top within their group
//!     (the list is favourites first, then the rest, each in
//!     newest-first order);
//!   * favourites are never auto-expired; expired non-favourites are
//!     hidden and removed by clean-expired;
//!   * new items expire after EXPIRATION_DAYS (14, the Meteor
//!     constant) unless favourited — the new-item form defaults the
//!     expiry select to 14 days, and file uploads get the same
//!     14-day expiry the Meteor `files.insert` path set;
//!   * file contents live on disk under `data/copypasta/files/` —
//!     only metadata lives in the single JSON file (same split as
//!     `uploads/` in eudashboard2);
//!   * full note content is NEVER rendered into a data attribute
//!     (v0.0.1 put it in `data-cp-text`, which broke on quotes and
//!     newlines) — the frontend fetches it from
//!     GET /api/copypasta/{id}/content when it needs to copy, edit,
//!     or show it in the delete confirm;
//!   * `c` copies the selected card if one is selected, otherwise
//!     the most recent text note (the Meteor `findMostRecentTextCard`
//     semantics — never silently nothing); see
//!     frontend/src/apps/copypasta.ts.
//!
//! Protect: setting `protected` needs an editor (same rule as
//! protecting a board post); a protected item needs a login to edit
//! or delete. Everything else is open, like the message board.
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Multipart, Path, Query, State},
    http::{StatusCode, header},
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
};
use maud::html;
use serde::Deserialize;
use serde_json::{Value, json};
use std::path::PathBuf;

use crate::{
    AppState, auth::Viewer, disk, error::AppError,
    events::CopyPastaEvent,
    layout::{self, Shell},
    model::{CopyItem, CopyKind, new_id, now_iso},
};

const MAX_FILE_BYTES: usize = 50 * 1024 * 1024;
/// Meteor `EXPIRATION_DAYS` (imports/ui/App.jsx): new items expire
/// after 14 days; favourites are exempt (see `is_expired`).
const EXPIRATION_DAYS: i64 = 14;
/// Meteor `MAX_PREVIEW_LENGTH`: card content previews are cut here.
const MAX_PREVIEW_CHARS: usize = 500;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/copypasta", get(page))
        // v0.0.63 (item 6): the cp/ short hostname redirected
        // to /copypasta/ (trailing slash), which was NOT a
        // route — the unknown-URL fallback 303'd to / and
        // nginx redirected / again: the redirect loop Lock
        // saw. nginx now redirects to /copypasta (no slash)
        // AND the app accepts the slash form, so either
        // spelling lands on the page.
        .route("/copypasta/", get(page))
        .route("/copypasta/notes", post(create_note))
        .route("/copypasta/{id}", post(update_item))
        .route("/copypasta/{id}/favorite", post(toggle_favorite))
        .route("/copypasta/{id}/protect", post(toggle_protect))
        .route("/copypasta/{id}/duplicate", post(duplicate_item))
        .route("/copypasta/{id}/delete", post(delete_item))
        .route("/copypasta/remove-all", post(remove_all))
        .route("/copypasta/files/{id}", get(download_file))
        .route("/api/copypasta/disk", get(disk_info))
        .route("/api/copypasta/{id}/content", get(item_content))
        .route("/api/copypasta/clean-expired", post(clean_expired))
        .route("/api/copypasta/files", post(upload_file).layer(DefaultBodyLimit::max(MAX_FILE_BYTES)))
}

/// v0.0.29 §3: a denied viewer no longer gets the bare 404s below
/// — visiting /copypasta directly answers 303 home + a toast
/// (see pages::hidden_app_redirect). The v0.0.5 route rule is
/// unchanged: the page still serves only when `reachable_for`
/// allows it for this viewer.
fn is_expired(item: &CopyItem) -> bool {
    match &item.expires_at {
        Some(e) => !item.favorite && e.as_str() < now_iso().as_str(),
        None => false,
    }
}

/// Visible items, favourites first, newest first within each group.
fn visible(items: &[CopyItem]) -> Vec<CopyItem> {
    let mut v: Vec<CopyItem> = items.iter().filter(|i| !is_expired(i)).cloned().collect();
    v.sort_by(|a, b| {
        b.favorite.cmp(&a.favorite).then_with(|| b.created_at.cmp(&a.created_at))
    });
    v
}

fn files_dir(st: &AppState) -> PathBuf {
    st.cfg.data_dir.join("copypasta").join("files")
}

fn safe_filename(name: &str) -> String {
    let base = name.rsplit(['/', '\\']).next().unwrap_or("file");
    let clean: String = base
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | ' ') { c } else { '_' })
        .collect();
    let clean = clean.trim().trim_matches('.');
    // v0.0.64 (item 6 audit): cap the length. The stored name is
    // "<id>-<safe>" on disk; a 300-char upload name used to fail
    // the write with ENAMETOOLONG. 120 chars keeps the extension
    // in almost every real case and stays far under the 255-byte
    // filesystem limit. A name of only dots ("..", "...") trims
    // to empty and becomes "file" — it can never be a path part.
    let capped: String = clean.chars().take(120).collect();
    let capped = capped.trim_end();
    if capped.is_empty() { "file".to_string() } else { capped.to_string() }
}

/// v0.0.64 (item 6 audit): the expiry choices the UI offers, in
/// hours (Never / 1 / 7 / 14 / 30 days). Anything else posted to
/// the API reads as the 14-day default. Before this, the raw
/// posted u64 went through `as i64` into chrono::Duration::hours:
/// a huge value (expires_hours=999999999999) overflowed/panicked
/// the handler task instead of being refused or clamped.
fn valid_expires_hours(hours: u64) -> u64 {
    match hours {
        0 | 24 | 168 | 336 | 720 => hours,
        _ => 336,
    }
}

/// Expiry timestamp EXPIRATION_DAYS from now (RFC 3339, UTC).
fn default_expires_at() -> String {
    (chrono::Utc::now() + chrono::Duration::days(EXPIRATION_DAYS))
        .to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

/// Whole days left until `expires_at` (ceil, like the Meteor
/// `getDaysRemaining`); None when the item never expires.
fn days_left(expires_at: &Option<String>) -> Option<i64> {
    let e = expires_at.as_deref()?;
    let dt = chrono::DateTime::parse_from_rfc3339(e).ok()?;
    let secs = dt.timestamp() - chrono::Utc::now().timestamp();
    Some((secs as f64 / 86_400.0).ceil() as i64)
}

/// `YYYY/MM/DD HH:mm:ss` (the Meteor `formatCardTimestamp`), local
/// time is UTC here — the server stores UTC and the format is what
/// the original showed. Falls back to the raw value when unparsable.
fn fmt_ts(iso: &str) -> String {
    match chrono::DateTime::parse_from_rfc3339(iso) {
        Ok(dt) => dt.format("%Y/%m/%d %H:%M:%S").to_string(),
        Err(_) => iso.to_string(),
    }
}

/// First `http(s)://…` URL in `text` (up to the next whitespace or
/// quote), if any — the card's open-in-new button only renders for
/// items whose content/title is (or contains) a URL, as in the
/// Meteor original's navigate button.
fn first_url(text: &str) -> Option<String> {
    let lower = text.to_lowercase();
    let start = lower.find("https://").or_else(|| lower.find("http://"))?;
    let rest = &text[start..];
    let end = rest
        .find(|c: char| c.is_whitespace() || matches!(c, '"' | '\'' | '<' | '>' | ')'))
        .unwrap_or(rest.len());
    let url = &rest[..end];
    if url.len() > 10 { Some(url.to_string()) } else { None }
}

/// Truncate to `n` chars, keeping the extension visible for
/// filenames (the Meteor `truncateFileName`, max 25).
fn trunc_name(name: &str, n: usize) -> String {
    if name.chars().count() <= n {
        return name.to_string();
    }
    match name.rfind('.') {
        Some(dot) if dot > 0 => {
            let ext = &name[dot + 1..];
            let stem: String = name.chars().take(n.saturating_sub(ext.len() + 3)).collect();
            format!("{stem}...{ext}")
        }
        _ => {
            let s: String = name.chars().take(n.saturating_sub(3)).collect();
            format!("{s}...")
        }
    }
}

/// Languages for the New/Edit selects (v0.0.3 §c): "plaintext"
/// first — it is the default for a fresh note — and the rest in
/// plain alphabetical order (the v0.0.2 list was unsorted). The
/// frontend keeps the same order in its LANGS array (copypasta.ts).
const LANGUAGES: [&str; 18] = [
    "plaintext", "bash", "cpp", "css", "go", "html", "java", "javascript", "json", "markdown",
    "php", "powershell", "python", "ruby", "rust", "sql", "typescript", "yaml",
];

/// True when `filename` is an image we can preview on the card
/// (v0.0.3 §b). CopyItem stores no mime type (see model.rs — the
/// upload handler never recorded one), so the type is inferred
/// from the extension here, at render time. That is a deliberate
/// trade-off, not an oversight: the extension is what the file was
/// saved with, and a wrong guess only ever shows (or hides) a
/// preview — it never changes what is stored or downloaded.
/// SVG is included: served inside an <img> it cannot run scripts.
fn is_image_file(filename: &str) -> bool {
    matches!(
        filename.rsplit('.').next().map(str::to_ascii_lowercase).as_deref(),
        Some("png") | Some("jpg") | Some("jpeg") | Some("gif") | Some("webp") | Some("svg")
    )
}

/// Content-Type for an image preview (the download endpoint serves
/// bytes with no type by default; an <img> needs a real image
/// type, or some browsers refuse to paint it).
fn image_content_type(filename: &str) -> Option<&'static str> {
    match filename.rsplit('.').next().map(str::to_ascii_lowercase).as_deref() {
        Some("png") => Some("image/png"),
        Some("jpg") | Some("jpeg") => Some("image/jpeg"),
        Some("gif") => Some("image/gif"),
        Some("webp") => Some("image/webp"),
        Some("svg") => Some("image/svg+xml"),
        _ => None,
    }
}

/// Magic-byte sniff for an image's Content-Type (v0.0.4 §image).
/// CopyItem stores no mime type (model.rs — the upload handler
/// never recorded one, and model.rs belongs to another worker, so
/// no field is added here), so the extension is still the first
/// guess at render time. But bytes don't lie: when a file was
/// saved with a wrong or missing extension (or renamed after
/// upload), the sniff is what lets the download endpoint serve it
/// inline with a real image type instead of
/// application/octet-stream. SVG is text, not magic bytes: a file
/// starting with `<svg` (after an optional BOM / XML prolog)
/// counts. The sniff never runs on non-image bytes — a .zip still
/// downloads, it never renders inline.
fn sniff_image_content_type(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]) {
        Some("image/png")
    } else if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("image/jpeg")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("image/gif")
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if sniff_is_svg(bytes) {
        Some("image/svg+xml")
    } else {
        None
    }
}

/// SVG sniff: strip a UTF-8 BOM and leading whitespace, then the
/// file must start with `<svg` — or with an `<?xml …?>` prolog
/// followed by `<svg` within the head bytes.
fn sniff_is_svg(bytes: &[u8]) -> bool {
    let mut head = bytes;
    if head.starts_with(&[0xEF, 0xBB, 0xBF]) {
        head = &head[3..];
    }
    let text = match std::str::from_utf8(head) {
        Ok(t) => t,
        Err(_) => return false,
    };
    let t = text.trim_start();
    if t.starts_with("<svg") {
        return true;
    }
    if let Some(rest) = t.strip_prefix("<?xml") {
        return rest
            .split_once("?>")
            .map(|(_, after)| after.trim_start().starts_with("<svg"))
            .unwrap_or(false);
    }
    false
}

/// True when a stored file should get an `<img>` preview on its
/// card: the extension says image, or the first bytes sniff as one
/// (a PNG saved as `photo.bin` still previews). The extension
/// check is free; the sniff reads only the first 512 bytes from
/// disk, once per file card per page render.
fn file_is_previewable(st: &AppState, id: &str, filename: &str) -> bool {
    if is_image_file(filename) {
        return true;
    }
    use std::io::Read;
    let mut buf = [0u8; 512];
    std::fs::File::open(files_dir(st).join(format!("{id}-{filename}")))
        .and_then(|mut f| f.read(&mut buf))
        .map(|n| sniff_image_content_type(&buf[..n]).is_some())
        .unwrap_or(false)
}

/// The name for a duplicate of `base` among the existing `titles`:
/// "X (copy)", then "X (copy 2)", "X (copy 3)", … — the first name
/// no item already has. Same algorithm as model::unique_copy_title,
/// which works on nav Nodes and cannot be reused here (CopyItem is
/// a different type); kept in sync by hand, same tests-by-analogy.
/// Used by duplicate_item (v0.0.3 §a).
fn unique_copy_title(titles: &[String], base: &str) -> String {
    let first = format!("{base} (copy)");
    if !titles.iter().any(|t| t == &first) {
        return first;
    }
    let mut i = 2;
    loop {
        let cand = format!("{base} (copy {i})");
        if !titles.iter().any(|t| t == &cand) {
            return cand;
        }
        i += 1;
    }
}
fn file_label(filename: &str) -> String {
    match filename.rsplit('.').next() {
        Some(ext) if ext != filename && !ext.is_empty() => ext.to_ascii_uppercase(),
        _ => "FILE".to_string(),
    }
}

/// Preview text: at most MAX_PREVIEW_CHARS chars, with "…" when cut
/// (the Meteor card slices at MAX_PREVIEW_LENGTH = 500).
fn preview_text(content: &str) -> String {
    if content.chars().count() <= MAX_PREVIEW_CHARS {
        content.to_string()
    } else {
        let s: String = content.chars().take(MAX_PREVIEW_CHARS).collect();
        format!("{s}...")
    }
}

/// CopyPasta's historic Material Symbols names mapped onto the
/// dashboard's already-vendored Lucide SVG sprite. This avoids a
/// second, optional font asset: a missing WOFF2 must never turn
/// buttons into visible words such as `content_copy`.
fn ms(name: &str) -> maud::Markup {
    let icon_name = match name {
        "expand_more" => "chevron-down",
        "help" => "circle-question-mark",
        "delete_forever" | "delete" => "trash-2",
        "grid_view" => "layout-grid",
        "content_copy" | "file_copy" => "copy",
        "add" => "plus",
        "open_in_new" => "external-link",
        "link" => "link",
        "edit" | "edit_note" => "pencil",
        "download" => "download",
        "verified" => "shield-check",
        "folder" => "folder",
        "schedule" => "clock",
        "close" => "x",
        "upload_file" => "upload",
        "description" => "file-text",
        "info" => "info",
        "save" => "save",
        "star" | "star_border" => "star",
        "lock" => "lock",
        "lock_open" => "lock-open",
        _ => "circle-question-mark",
    };
    html! { span class="material-symbols-rounded" aria-hidden="true" { (layout::icon(icon_name)) } }
}

async fn page(State(st): State<AppState>, v: Viewer) -> Response {
    // v0.0.29 §3: a denied viewer no longer gets a bare 404 —
    // visiting /copypasta directly answers 303 home + a toast
    // (see pages::hidden_app_redirect). The v0.0.5 route rule is
    // unchanged: the page still serves only when `reachable_for`
    // allows it for this viewer.
    let vis = st.app_visibility("copypasta");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return crate::pages::hidden_app_redirect("copypasta", &v);
    }
    let file = st.copypasta.get();
    let items = visible(&file.items);
    let ver = &st.cfg.version;
    let page_title = crate::i18n::t("copypasta.title");
    let notes = items.iter().filter(|i| i.kind == CopyKind::Note).count();
    let files = items.len() - notes;
    let total_size: u64 = file.items.iter().map(|i| {
        i.size.unwrap_or_else(|| i.content.len() as u64)
    }).sum();
    layout::shell(
        &st,
        &v,
        Shell { title: &page_title, current: "/copypasta", search_index: None, async_css: false, frame_page: false },
        html! {
            main.wide {
                // Floating sticky subnavbar, directly under the top nav,
                // in the dashboard theme (Meteor navbar rebuilt as a
                // dashboard subnav — the global theme toggle lives in
                // the top bar, so there is no theme button here).
                div.cp-subnav #cp-subnav {
                    div.cp-nav-group {
                        h1.cp-title #cp-title title=(crate::i18n::t("copypasta.refresh_title")) { (crate::i18n::t("copypasta.title")) }
                        div.cp-filter #cp-filter-dd {
                            button.cp-filter-btn #cp-filter-btn type="button" aria-haspopup="true" aria-expanded="false" {
                                span #cp-filter-label { (crate::i18n::t("copypasta.all")) }
                                (ms("expand_more"))
                            }
                            div.cp-filter-menu #cp-filter-menu role="menu" hidden {
                                // v0.0.6 §3 — the "All" filter is
                                // active on first paint: the active
                                // class is merged into the one class
                                // attribute (Maud would otherwise
                                // emit TWO class attributes — the
                                // selector's and this one — and HTML
                                // parsing keeps only the first, so the
                                // button never looked active until JS
                                // toggled it; same bug the star /
                                // protect buttons had).
                                button.cp-filter-option.active type="button" data-cp-filter="all" { (crate::i18n::tf("copypasta.filter_all", &[("count", &items.len().to_string())])) }
                                button.cp-filter-option type="button" data-cp-filter="files" { (crate::i18n::tf("copypasta.filter_files", &[("count", &files.to_string())])) }
                                button.cp-filter-option type="button" data-cp-filter="notes" { (crate::i18n::tf("copypasta.filter_notes", &[("count", &notes.to_string())])) }
                            }
                        }
                    }
                    div.cp-nav-group {
                        button.cp-icon-btn #cp-help-btn type="button" aria-label=(crate::i18n::t("copypasta.help")) title=(crate::i18n::t("copypasta.help_title")) { (ms("help")) }
                        button.cp-icon-btn.cp-danger #cp-delete-all-btn type="button" title=(crate::i18n::t("copypasta.delete_all_title")) { (ms("delete_forever")) }
                        button.cp-icon-btn #cp-view-btn type="button" title=(crate::i18n::t("copypasta.switch_grid")) aria-label=(crate::i18n::t("copypasta.switch_view")) { (ms("grid_view")) }
                        button.cp-btn #cp-copy-recent-btn type="button" title=(crate::i18n::t("copypasta.copy_recent_title")) { (ms("content_copy")) span { (crate::i18n::t("copypasta.copy_recent")) } }
                        button.cp-btn.cp-primary #cp-new-btn type="button" autofocus aria-label=(crate::i18n::t("copypasta.create_new")) title=(crate::i18n::t("copypasta.create_new_title")) { (ms("add")) span { (crate::i18n::t("copypasta.new_item")) } }
                    }
                }
                // v0.0.60 (item 5): the age-off warning — BOLD RED,
                // at the top of the page, for everyone (logged in
                // and anonymous, no toggle, no collapse). The rule
                // it states is the real one: new cards expire after
                // EXPIRATION_DAYS (14) by default — Never / 1 / 7 /
                // 14 / 30 days at creation — and only favourites
                // never expire (see is_expired / the expiry select
                // below). Attachments are file cards, so they age
                // off with the card that holds them.
                div.cp-age-warning #cp-age-warning role="alert" {
                    (crate::i18n::t("copypasta.age_warning"))
                }
                // v0.0.52 (item 1): the shared 2×2-accurate
                // visibility notice (layout::vis_banner),
                // below the subnav's h1 — it used to sit above
                // the subnav entirely.
                @if v.can_edit() { (crate::layout::vis_banner(&vis, "CopyPasta")) }
                @if v.logged_in() && !v.can_write("copypasta") { p.muted role="note" { (crate::i18n::tf("admin.read_only_note", &[("app", "CopyPasta")])) } }
                // v0.0.36 item 4: the status badges (size / disk /
                // live) used to live in the subnav above, which
                // made it wrap and broke the one-row subnav other
                // webapp pages have. They now live here, in the
                // instructions paragraph below the subnav — the
                // same place other webapp pages put their
                // instructions — with the same ids, so copypasta.ts
                // keeps updating their values live.
                p.muted #cp-instructions {
                    (crate::i18n::t("copypasta.intro_1"))
                    (crate::i18n::t("copypasta.intro_press")) code { "c" } (crate::i18n::t("copypasta.intro_copy"))
                    (crate::i18n::t("copypasta.intro_expiry"))
                    br;
                    span.cp-badge #cp-size-badge title=(crate::i18n::t("copypasta.total_size_title")) { (crate::i18n::tf("copypasta.total_size", &[("size", &disk::human_bytes(total_size))])) }
                    " "
                    span.cp-badge #cp-disk-badge title=(crate::i18n::t("copypasta.disk_title")) { (crate::i18n::t("copypasta.disk_loading")) }
                    " "
                    // v0.0.6 §live: the SSE indicator — copypasta.ts
                    // flips the text between "Live updates on" /
                    // "Live updates off" as the EventSource
                    // connects and drops. It is a plain .cp-badge
                    // (no new CSS): a dropped stream is silent,
                    // never a toast.
                    span.cp-badge #cp-live-badge title=(crate::i18n::t("copypasta.live_title")) { (crate::i18n::t("copypasta.live_connecting")) }
                }
                div #cp-list class="cp-list-view" {
                    @for it in &items {
                        @let url = first_url(&it.content).or_else(|| first_url(&it.title));
                        @let days = days_left(&it.expires_at);
                        @let expiring = !it.favorite && days.map(|d| d <= 3).unwrap_or(false);
                        // v0.0.4 §favorite: the card itself carries
                        // favorite-card / protected-card, so the gold
                        // left bar + gold border (or the dark lock
                        // treatment) is a class on the card, exactly
                        // like the old app's `content-card
                        // favorite-card` — the star button alone
                        // cannot paint the card.
                        @let card_classes = format!("cp-item{}{}{}", if expiring { " cp-expiring" } else { "" }, if it.favorite { " favorite-card" } else { "" }, if it.protected { " protected-card" } else { "" });
                        article tabindex="0" data-cp-id=(it.id) data-cp-kind=(if it.kind == CopyKind::File { "file" } else { "note" }) data-cp-created=(it.created_at) data-cp-title=(it.title) data-cp-lang=(it.language) data-cp-filename=(it.filename.clone().unwrap_or_default()) class=(card_classes) {
                            div.cp-head {
                                span.cp-type {
                                    (ms(if it.kind == CopyKind::File { "description" } else { "edit_note" }))
                                    span.cp-name title=(if it.kind == CopyKind::File { it.filename.clone().unwrap_or_default() } else { it.title.clone() }) {
                                        @if it.kind == CopyKind::File { (trunc_name(it.filename.as_deref().unwrap_or(&it.title), 25)) } @else { (trunc_name(&it.title, 25)) }
                                    }
                                }
                                span.cp-actions {
                                    // v0.0.6 §star: the two classes
                                    // live in ONE class attribute.
                                    // Before, the button had both the
                                    // `.cp-card-btn` selector AND an
                                    // explicit `class="is-favorite"`,
                                    // so maud emitted two class
                                    // attributes — and HTML parsing
                                    // keeps only the FIRST, so a
                                    // freshly loaded favourited card
                                    // never actually had is-favorite
                                    // in the DOM (only a JS toggle
                                    // afterwards, via classList,
                                    // showed gold). The smoke test
                                    // caught it.
                                    button type="button" data-cp-fav=(it.id) class=(if it.favorite { "cp-card-btn is-favorite" } else { "cp-card-btn" }) title=(if it.favorite { crate::i18n::t("copypasta.unfavorite_title") } else { crate::i18n::t("copypasta.favorite_title") }) aria-label=(if it.favorite { crate::i18n::t("copypasta.remove_favorite") } else { crate::i18n::t("copypasta.add_favorite") }) aria-pressed=(it.favorite) { (ms(if it.favorite { "star" } else { "star_border" })) }
                                    // v0.0.3 §a: every card gets the same seven
                                    // actions. Protect is editors-only (same
                                    // rule as the toggle_protect handler —
                                    // Viewer::can_edit, i.e. role >= Editor —
                                    // so anonymous users never even see it).
                                    @if v.can_edit() {
                                        // v0.0.6 §star: same
                                        // single-attribute fix as the
                                        // star button above (a
                                        // `class="is-protected"`
                                        // beside `.cp-card-btn`
                                        // was dropped by the parser
                                        // on fresh load).
                                        button type="button" data-cp-protect=(it.id) class=(if it.protected { "cp-card-btn is-protected" } else { "cp-card-btn" }) title=(if it.protected { crate::i18n::t("copypasta.unprotect_title") } else { crate::i18n::t("copypasta.protect_title") }) aria-label=(if it.protected { crate::i18n::t("copypasta.unprotect_item") } else { crate::i18n::t("copypasta.protect_item") }) aria-pressed=(it.protected) { (ms(if it.protected { "lock" } else { "lock_open" })) }
                                    }
                                    // Open in new window: the item itself —
                                    // the download URL for files. For notes the
                                    // href is still the content endpoint (the
                                    // no-JS fallback — raw JSON in a new tab),
                                    // but with JS copypasta.ts intercepts the
                                    // click and opens the note's CONTENT as a
                                    // URL instead (v0.0.30: "google.com" opens
                                    // google.com; non-URL content toasts and
                                    // opens nothing). data-cp-open is a styling
                                    // hook for pages.css (accent open-in-new
                                    // icon); the click delegation handles it,
                                    // files fall through to the plain link.
                                    @if it.kind == CopyKind::File {
                                        a.cp-card-btn data-cp-open=(it.id) href=(format!("/copypasta/files/{}", it.id)) target="_blank" rel="noopener noreferrer" title=(crate::i18n::t("copypasta.open_file_tab")) aria-label=(crate::i18n::t("copypasta.open_file_tab")) { (ms("open_in_new")) }
                                    } @else {
                                        a.cp-card-btn data-cp-open=(it.id) href=(format!("/api/copypasta/{}/content", it.id)) target="_blank" rel="noopener noreferrer" title=(crate::i18n::t("copypasta.open_note_tab")) aria-label=(crate::i18n::t("copypasta.open_note_tab")) { (ms("open_in_new")) }
                                    }
                                    // A URL *inside* the content (the old
                                    // open-in-new button) is a different
                                    // thing from opening the item — it keeps
                                    // its place, with the "link" icon now.
                                    @if let Some(u) = &url {
                                        a.cp-card-btn data-cp-link=(u) href=(u) target="_blank" rel="noopener noreferrer" title=(crate::i18n::t("copypasta.open_link_tab")) aria-label=(crate::i18n::t("copypasta.open_link_tab")) { (ms("link")) }
                                    }
                                    button.cp-card-btn type="button" data-cp-copy=(it.id) title=(crate::i18n::t("copypasta.copy_content")) aria-label=(crate::i18n::t("copypasta.copy_content")) { (ms("content_copy")) }
                                    button.cp-card-btn type="button" data-cp-edit=(it.id) title=(if it.kind == CopyKind::File { crate::i18n::t("copypasta.rename_file") } else { crate::i18n::t("copypasta.edit_content") }) aria-label=(if it.kind == CopyKind::File { crate::i18n::t("copypasta.rename_file") } else { crate::i18n::t("copypasta.edit_content") }) { (ms("edit")) }
                                    @if it.kind == CopyKind::File {
                                        a.cp-card-btn href=(format!("/copypasta/files/{}", it.id)) download title=(crate::i18n::t("copypasta.download_file")) aria-label=(crate::i18n::t("copypasta.download_file")) { (ms("download")) }
                                    } @else {
                                        button.cp-card-btn type="button" data-cp-download=(it.id) title=(crate::i18n::t("copypasta.download_content")) aria-label=(crate::i18n::t("copypasta.download_content")) { (ms("download")) }
                                    }
                                    button.cp-card-btn type="button" data-cp-duplicate=(it.id) title=(crate::i18n::t("copypasta.duplicate_title")) aria-label=(crate::i18n::t("copypasta.duplicate_item")) { (ms("file_copy")) }
                                    button.cp-card-btn type="button" data-cp-delete=(it.id) title=(crate::i18n::t("copypasta.delete")) aria-label=(crate::i18n::t("copypasta.delete")) { (ms("delete")) }
                                }
                            }
                            @if it.favorite {
                                div.cp-fav-line title=(crate::i18n::t("copypasta.favorites_excluded_title")) {
                                    (ms("verified")) span { (crate::i18n::t("copypasta.favorite_line")) }
                                }
                            }
                            @match it.kind {
                                // v0.0.3 §f: the preview is a <code> inside
                                // the <pre> — copypasta.ts highlights into
                                // the <code> (escape first, then highlight,
                                // so user HTML can never run). The <pre>
                                // keeps its .cp-preview styling.
                                CopyKind::Note => pre.cp-preview data-cp-lang=(it.language) title=(it.content) { code { (preview_text(&it.content)) } },
                                CopyKind::File => div.cp-file {
                                    // v0.0.3 §b: image files get a real
                                    // <img> preview from the download
                                    // endpoint (?inline=1 serves the bytes
                                    // without the attachment disposition,
                                    // so the browser paints instead of
                                    // downloading).
                                    // v0.0.4 §image: the preview decision is
                                    // file_is_previewable — extension OR
                                    // magic bytes — so a PNG saved with a
                                    // wrong/missing extension still
                                    // previews. Grid and list are the same
                                    // elements (the view toggle only swaps
                                    // a class on #cp-list), so the preview
                                    // shows in both views.
                                    // v0.0.5: the sizing moved into
                                    // pages.css (.cp-file-img: grid is a
                                    // full-width 16:10 cover strip, list
                                    // is a fixed 120px thumb) — the old
                                    // inline max-height:180px style is
                                    // gone. The filename is NOT repeated
                                    // here: it already shows in the card
                                    // header (.cp-name, full name in the
                                    // tooltip), so only the type badge
                                    // stays beside the image.
                                    @if file_is_previewable(&st, &it.id, it.filename.as_deref().unwrap_or("")) {
                                        img.cp-file-img src=(format!("/copypasta/files/{}?inline=1", it.id)) alt=(it.filename.clone().unwrap_or_default()) loading="lazy" {}
                                    }
                                    span.cp-filetype title=(it.filename.clone().unwrap_or_default()) { (file_label(it.filename.as_deref().unwrap_or(""))) }
                                },
                            }
                            div.cp-foot {
                                span.cp-info { (ms("folder")) span { (disk::human_bytes(it.size.unwrap_or_else(|| it.content.len() as u64))) } }
                                // (Single merged class= — shorthand +
                                // class= would emit two class attributes
                                // and the expiring style would never
                                // apply; same fix as the kanban tab.)
                                span class=(if expiring { "cp-info cp-expiring-text" } else { "cp-info" }) {
                                    (ms(if it.favorite { "shield" } else { "timer" }))
                                    span {
                                        @if it.favorite { (crate::i18n::t("copypasta.protected_label")) }
                                        @else if let Some(d) = days {
                                            @if d > 0 { @if d == 1 { (crate::i18n::tf("copypasta.days_left_one", &[("days", &d.to_string()), ("date", &fmt_ts(it.expires_at.as_deref().unwrap_or_default()))])) } @else { (crate::i18n::tf("copypasta.days_left_many", &[("days", &d.to_string()), ("date", &fmt_ts(it.expires_at.as_deref().unwrap_or_default()))])) } }
                                            @else { (crate::i18n::tf("copypasta.expiring_soon", &[("date", &fmt_ts(it.expires_at.as_deref().unwrap_or_default()))])) }
                                        } @else { (crate::i18n::t("copypasta.never_expires")) }
                                    }
                                }
                                span.cp-info.cp-timestamp title=(crate::i18n::tf("copypasta.created", &[("date", &it.created_at)])) {
                                    (ms("schedule"))
                                    time datetime=(it.created_at) { (fmt_ts(&it.created_at)) }
                                }
                                @if it.protected { span.cp-info { (crate::i18n::t("copypasta.protected_lock")) } }
                            }
                        }
                    }
                    @if items.is_empty() { p.muted { (crate::i18n::t("copypasta.empty")) } }
                }
                // Toasts (filled by copypasta.js).
                div #cp-toasts class="cp-toasts" aria-live="polite" {}
                // --- New Item modal (draggable by title, resizable) ---
                div.cp-overlay #cp-new-modal hidden {
                    div.cp-modal role="dialog" aria-modal="true" aria-label=(crate::i18n::t("copypasta.new_card")) {
                        div.cp-modal-head {
                            h2 { (crate::i18n::t("copypasta.new_card")) }
                            button.cp-icon-btn type="button" data-cp-close="new" aria-label=(crate::i18n::t("copypasta.close_new_card")) { (ms("close")) }
                        }
                        div.cp-tabs role="tablist" {
                            // v0.0.6 §3 — same duplicate-class fix as
                            // the filter buttons: "active" is folded
                            // into the selector, not a second class
                            // attribute (Maud would emit two, and the
                            // parser keeps only the first — the tab
                            // never looked active on first paint).
                            button.cp-tab.active #cp-tab-text type="button" title=(crate::i18n::t("copypasta.text_note_title")) { (ms("edit_note")) span { (crate::i18n::t("copypasta.text_note")) } }
                            button.cp-tab #cp-tab-upload type="button" title=(crate::i18n::t("copypasta.upload_file_title")) { (ms("upload_file")) span { (crate::i18n::t("copypasta.upload_file")) } }
                        }
                        div.cp-modal-body {
                            div #cp-new-text-pane {
                                div.cp-field { label for="cp-new-title" { (crate::i18n::t("copypasta.field_title")) } input #cp-new-title type="text" maxlength="200" placeholder=(crate::i18n::t("copypasta.title_placeholder")) autocomplete="off"; }
                                div.cp-field-row {
                                    div.cp-field { label for="cp-new-lang" { (crate::i18n::t("copypasta.field_language")) } select #cp-new-lang {
                                        @for lang in LANGUAGES {
                                            option value=(lang) { (lang) }
                                        }
                                    } }
                                    div.cp-field { label for="cp-new-expiry" { (crate::i18n::t("copypasta.field_expires")) } select #cp-new-expiry {
                                        option value="0" { (crate::i18n::t("copypasta.expires_never")) }
                                        option value="24" { (crate::i18n::t("copypasta.expires_1_day")) }
                                        option value="168" { (crate::i18n::t("copypasta.expires_7_days")) }
                                        option value="336" selected { (crate::i18n::t("copypasta.expires_14_days")) }
                                        option value="720" { (crate::i18n::t("copypasta.expires_30_days")) }
                                    } }
                                }
                                // No Monaco here, on purpose: the Meteor
                                // editor was Monaco (megabytes of JS) and
                                // this dashboard's hard rule is instant
                                // first paint. A plain textarea + the
                                // tiny regex highlighter in
                                // frontend/src/highlight.ts (live preview
                                // below) gives colour without the weight.
                                textarea #cp-new-content rows="10" placeholder=(crate::i18n::t("copypasta.content_placeholder")) {}
                                // v0.0.3 §d: the live preview is hidden by
                                // default — the toggle persists per browser
                                // in localStorage ("cp_preview": "show" |
                                // "hide"), wired in copypasta.ts.
                                button.cp-btn.cp-preview-toggle #cp-new-preview-toggle type="button" aria-expanded="false" { (crate::i18n::t("copypasta.show_preview")) }
                                pre.cp-live-preview #cp-new-preview data-cp-lang="plaintext" hidden {}
                                p.cp-hint { (ms("info")) span { (crate::i18n::t("copypasta.hint_new")) } }
                            }
                            div #cp-new-upload-pane hidden {
                                input #cp-new-file type="file" hidden;
                                div.cp-upload-area #cp-upload-area tabindex="0" role="button" aria-label=(crate::i18n::t("copypasta.choose_file")) {
                                    (ms("upload_file"))
                                    div.cp-upload-text { span.cp-upload-main { (crate::i18n::t("copypasta.click_select_file")) } span.cp-upload-sub { (crate::i18n::t("copypasta.upload_sub")) } }
                                }
                                div.cp-file-info #cp-new-file-info hidden {
                                    (ms("description")) span #cp-new-file-name {} span #cp-new-file-size class="muted" {}
                                }
                                // v0.0.3 §g: an attached/pasted image shows
                                // here immediately (set by pickFile in
                                // copypasta.ts); other files show no preview.
                                img #cp-new-file-preview alt=(crate::i18n::t("copypasta.attached_image_preview")) hidden style="max-height:180px;max-width:100%;object-fit:contain;display:block;border-radius:6px;margin-top:.6rem;" {}
                                p.cp-hint { (ms("info")) span { (crate::i18n::t("copypasta.hint_upload")) } }
                            }
                        }
                        div.cp-modal-foot {
                            div.cp-upload-progress #cp-upload-progress hidden {
                                // v0.0.6 §upload: the label has an id now
                                // — copypasta.ts flips it "Uploading…" →
                                // "Ready" when the upload finishes (before,
                                // it was an anonymous span nothing could
                                // update, so the bar could never show done).
                                span #cp-upload-label { (crate::i18n::t("copypasta.uploading")) } progress #cp-upload-bar value="0" max="100" {} span #cp-upload-pct { "0%" }
                            }
                            span.cp-foot-spacer {}
                            button.cp-btn type="button" data-cp-close="new" { (crate::i18n::t("copypasta.cancel")) }
                            button.cp-btn.cp-primary #cp-new-save type="button" disabled { (ms("save")) span { (crate::i18n::t("copypasta.save")) } }
                        }
                    }
                }
                // --- Edit modal (same editor as New) ---
                div.cp-overlay #cp-edit-modal hidden {
                    div.cp-modal role="dialog" aria-modal="true" aria-label=(crate::i18n::t("copypasta.edit_content")) {
                        div.cp-modal-head {
                            h2 { (ms("edit_note")) span { (crate::i18n::t("copypasta.edit_note")) } }
                            button.cp-icon-btn type="button" data-cp-close="edit" aria-label=(crate::i18n::t("copypasta.close")) { (ms("close")) }
                        }
                        div.cp-modal-body {
                            div.cp-field { label for="cp-edit-title" { (crate::i18n::t("copypasta.field_title")) } input #cp-edit-title type="text" maxlength="200" autocomplete="off"; }
                            div.cp-field { label for="cp-edit-lang" { (crate::i18n::t("copypasta.field_language")) } select #cp-edit-lang {
                                @for lang in LANGUAGES {
                                    option value=(lang) { (lang) }
                                }
                            } }
                            textarea #cp-edit-content rows="10" {}
                            // v0.0.3 §d: same collapsed-by-default preview
                            // as the New modal (localStorage "cp_preview").
                            button.cp-btn.cp-preview-toggle #cp-edit-preview-toggle type="button" aria-expanded="false" { (crate::i18n::t("copypasta.show_preview")) }
                            pre.cp-live-preview #cp-edit-preview data-cp-lang="plaintext" hidden {}
                            p.cp-hint { (crate::i18n::t("copypasta.hint_edit")) }
                        }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            button.cp-btn type="button" data-cp-close="edit" { (crate::i18n::t("copypasta.cancel")) }
                            button.cp-btn.cp-primary #cp-edit-save type="button" { (ms("save")) span { (crate::i18n::t("copypasta.save_changes")) } }
                        }
                    }
                }
                // --- Delete confirm (shows the note content) ---
                div.cp-overlay #cp-delete-modal hidden {
                    div.cp-modal.cp-modal-small role="alertdialog" aria-modal="true" aria-labelledby="cp-delete-title" {
                        div.cp-modal-head { h2 #cp-delete-title { (crate::i18n::t("copypasta.delete_item_q")) } button.cp-icon-btn type="button" data-cp-close="delete" aria-label=(crate::i18n::t("copypasta.close")) { (ms("close")) } }
                        div.cp-modal-body {
                            p #cp-delete-name class="muted" {}
                            pre.cp-delete-content #cp-delete-content {}
                        }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            button.cp-btn type="button" data-cp-close="delete" { (crate::i18n::t("copypasta.cancel")) }
                            button.cp-btn.cp-danger #cp-delete-confirm type="button" { (ms("delete")) span { (crate::i18n::t("copypasta.delete")) } }
                        }
                    }
                }
                // --- Protected-delete second confirm (v0.0.30) ---
                // Only ever opened by copypasta.ts, AFTER the first
                // delete (or delete-all) confirm, and only when the
                // item — or, for delete-all, at least one item in
                // the sweep — is marked protected. Its text names
                // the item (filled in by copypasta.ts). Cancelling
                // it (✕, Cancel, backdrop, Esc) drops the pending
                // delete; only "Yes, delete it" carries it out.
                div.cp-overlay #cp-delete-protected-modal hidden {
                    div.cp-modal.cp-modal-small role="alertdialog" aria-modal="true" aria-labelledby="cp-delete-protected-title" {
                        div.cp-modal-head { h2 #cp-delete-protected-title { (crate::i18n::t("copypasta.delete_protected_q")) } button.cp-icon-btn type="button" data-cp-close="delete-protected" aria-label=(crate::i18n::t("copypasta.close")) { (ms("close")) } }
                        div.cp-modal-body {
                            p #cp-delete-protected-text {}
                        }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            button.cp-btn type="button" data-cp-close="delete-protected" { (crate::i18n::t("copypasta.cancel")) }
                            button.cp-btn.cp-danger #cp-delete-protected-confirm type="button" { (ms("delete")) span { (crate::i18n::t("copypasta.yes_delete")) } }
                        }
                    }
                }
                // --- Delete-all confirm ---
                div.cp-overlay #cp-delete-all-modal hidden {
                    div.cp-modal.cp-modal-small role="alertdialog" aria-modal="true" aria-labelledby="cp-delete-all-title" {
                        div.cp-modal-head { h2 #cp-delete-all-title { (crate::i18n::t("copypasta.delete_all_q")) } button.cp-icon-btn type="button" data-cp-close="delete-all" aria-label=(crate::i18n::t("copypasta.close")) { (ms("close")) } }
                        div.cp-modal-body { p { (crate::i18n::t("copypasta.delete_all_body_1")) span #cp-delete-all-count {} (crate::i18n::t("copypasta.delete_all_body_2")) } }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            button.cp-btn type="button" data-cp-close="delete-all" { (crate::i18n::t("copypasta.cancel")) }
                            button.cp-btn.cp-danger #cp-delete-all-confirm type="button" { (ms("delete_forever")) span { (crate::i18n::t("copypasta.delete_all")) } }
                        }
                    }
                }
                // --- Help modal ---
                div.cp-overlay #cp-help-modal hidden {
                    div.cp-modal role="dialog" aria-modal="true" aria-label=(crate::i18n::t("copypasta.help")) {
                        div.cp-modal-head { h2 { (crate::i18n::t("copypasta.help_heading")) } button.cp-icon-btn type="button" data-cp-close="help" aria-label=(crate::i18n::t("copypasta.close_help")) { (ms("close")) } }
                        div.cp-modal-body {
                            div.cp-help-section { h3 { (crate::i18n::t("copypasta.help_main_screen")) } ul {
                                li { (crate::i18n::t("copypasta.help_main_1")) }
                                li { kbd { "d" } (crate::i18n::t("copypasta.help_delete_all_cards")) }
                                li { kbd { "n" } (crate::i18n::t("copypasta.help_new_card")) }
                                li { kbd { "c" } (crate::i18n::t("copypasta.help_copy_card")) }
                                li { kbd { "↑" } " / " kbd { "↓" } (crate::i18n::t("copypasta.help_move_or")) kbd { "j" } " / " kbd { "k" } (crate::i18n::t("copypasta.help_move_sel")) }
                            } }
                            div.cp-help-section { h3 { (crate::i18n::t("copypasta.help_edit_screen")) } ul {
                                li { (crate::i18n::t("copypasta.help_edit_1")) }
                                li { kbd { "Ctrl" } " + " kbd { "Enter" } (crate::i18n::t("copypasta.help_save")) }
                                li { kbd { "Alt" } " + " kbd { "1" } (crate::i18n::t("copypasta.help_switch_text")) }
                                li { kbd { "Alt" } " + " kbd { "2" } (crate::i18n::t("copypasta.help_switch_file")) }
                                li { kbd { "Esc" } (crate::i18n::t("copypasta.help_cancel_editing")) }
                                li { (crate::i18n::t("copypasta.help_paste_image")) }
                            } }
                            div.cp-help-section { h3 { (crate::i18n::t("copypasta.help_keyboard")) } ul {
                                li { kbd { "Alt" } " + " kbd { "Shift" } " + " kbd { "↑" } " / " kbd { "↓" } (crate::i18n::t("copypasta.help_dup_line")) }
                                li { kbd { "Alt" } " + " kbd { "↑" } " / " kbd { "↓" } (crate::i18n::t("copypasta.help_move_line")) }
                                li { kbd { "Ctrl" } " + " kbd { "Shift" } " + " kbd { "K" } (crate::i18n::t("copypasta.help_delete_line")) }
                                li { kbd { "Ctrl" } " + " kbd { "/" } (crate::i18n::t("copypasta.help_toggle_comment")) }
                                li { kbd { "Tab" } " / " kbd { "Shift" } " + " kbd { "Tab" } (crate::i18n::t("copypasta.help_indent")) }
                                li { kbd { "Ctrl" } " + " kbd { "Shift" } " + " kbd { "P" } (crate::i18n::t("copypasta.help_palette")) }
                            } }
                        }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            button.cp-btn type="button" data-cp-close="help" { (crate::i18n::t("copypasta.close")) }
                        }
                    }
                }
                // --- Image lightbox (v0.0.4 §image) ---
                // Server-rendered like the other modals, so the
                // generic overlay-click + Esc handling in
                // copypasta.ts covers it with no new wiring: the
                // overlay mousedown handler closes on backdrop
                // click, closeTopmost() closes it on Esc, and the
                // shared drag/resize helper (window.Ad4Modal in
                // app.ts) attaches because the dialog has class
                // cp-modal — copypasta.ts enumerates every
                // .cp-modal at load and calls
                // makeDraggable(modal, ".cp-modal-head") +
                // makeResizable(modal). The header carries
                // cp-modal-title as well as cp-modal-head (the
                // title hook this round asked for); this file
                // implements no drag/resize of its own.
                // copypasta.ts fills in the <img> src, the
                // filename, and the Download / Open-in-new links
                // when it opens the lightbox; Download is the
                // plain (attachment) URL, Open-in-new is the
                // ?inline=1 URL so the image displays in the tab
                // instead of downloading.
                div.cp-overlay #cp-lightbox-modal hidden {
                    div.cp-modal.cp-lightbox role="dialog" aria-modal="true" aria-label=(crate::i18n::t("copypasta.image_preview")) {
                        div.cp-modal-head.cp-modal-title {
                            h2 #cp-lightbox-title { (crate::i18n::t("copypasta.image")) }
                            button.cp-icon-btn type="button" data-cp-close="lightbox" aria-label=(crate::i18n::t("copypasta.close_image_preview")) { (ms("close")) }
                        }
                        div.cp-modal-body {
                            img #cp-lightbox-img alt="" {}
                        }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            a.cp-btn #cp-lightbox-download href="#" download { (ms("download")) span { (crate::i18n::t("copypasta.download")) } }
                            a.cp-btn.cp-primary #cp-lightbox-open href="#" target="_blank" rel="noopener noreferrer" { (ms("open_in_new")) span { (crate::i18n::t("copypasta.open_new_tab")) } }
                        }
                    }
                }
                // --- Discard-changes confirm (dirty guard) ---
                div.cp-overlay #cp-discard-modal hidden {
                    div.cp-modal.cp-modal-small role="alertdialog" aria-modal="true" aria-labelledby="cp-discard-title" {
                        div.cp-modal-head { h2 #cp-discard-title { (crate::i18n::t("copypasta.discard_q")) } }
                        div.cp-modal-body { p #cp-discard-text { (crate::i18n::t("copypasta.discard_body")) } }
                        div.cp-modal-foot {
                            span.cp-foot-spacer {}
                            button.cp-btn #cp-discard-keep type="button" autofocus { (crate::i18n::t("copypasta.keep_editing")) }
                            button.cp-btn.cp-danger #cp-discard-confirm type="button" { (crate::i18n::t("copypasta.discard_changes")) }
                        }
                    }
                }
            }
            link rel="stylesheet" href=(format!("/static/pages.css?v={ver}"));
            script src=(format!("/static/copypasta.js?v={ver}")) defer {};
        },
    )
    .into_response()
}

#[derive(Deserialize)]
struct NoteForm {
    title: String,
    content: String,
    #[serde(default)]
    language: String,
    #[serde(default)]
    expires_hours: u64,
}

/// notes.insert
async fn create_note(State(st): State<AppState>, v: Viewer, axum::Form(f): axum::Form<NoteForm>) -> Result<Redirect, AppError> {
    if !st.app_reachable("copypasta") {
        return Err(AppError::not_found(crate::i18n::t("copypasta.err_disabled")));
    }
    let title = f.title.trim().to_string();
    // v0.0.4 §whitespace — THE LEAK (found by byte-compare, not
    // guessed): this used to be `f.content.trim().to_string()`,
    // which silently ate leading/trailing spaces and blank lines
    // on every create (the frontend's saveNew did the same — see
    // copypasta.ts). The stored JSON then differed from what Lock
    // typed, and no copy path could ever give it back. Content is
    // now stored VERBATIM; only the emptiness check trims (a note
    // of only whitespace is still refused). The title keeps its
    // trim — a title is a label, not content. update_item already
    // stored content verbatim, so edits never had this leak.
    let content = f.content;
    if title.is_empty() || content.trim().is_empty() {
        return Err(AppError::bad(crate::i18n::t("copypasta.err_title_content_required")));
    }
    let expires_hours = valid_expires_hours(f.expires_hours);
    let expires_at = if expires_hours == 0 {
        None
    } else {
        Some((chrono::Utc::now() + chrono::Duration::hours(expires_hours as i64)).to_rfc3339_opts(chrono::SecondsFormat::Secs, true))
    };
    // v0.0.6 §live: the id is made here (not inside the closure)
    // so the event below can name the item the write just created.
    // The publish is AFTER the store write succeeds — never inside
    // the closure, so it can never hold the store lock.
    let id = new_id();
    let created_at = now_iso();
    let event_title = title.clone();
    // v0.0.39: note CREATE gets an undo ("copypasta-item-new" —
    // undo removes the new item).
    let item = CopyItem {
        id: id.clone(),
        kind: CopyKind::Note,
        title,
        content,
        language: f.language,
        favorite: false,
        protected: false,
        created_at: created_at.clone(),
        expires_at,
        filename: None,
        size: None,
    };
    let token = crate::trash::stash(
        &st,
        "copypasta-item-new",
        &event_title,
        serde_json::to_value(&item)?,
        serde_json::json!({}),
    )?;
    st.copypasta.update(|file| {
        file.items.insert(0, item);
        Ok(())
    })?;
    st.copypasta_events.publish(CopyPastaEvent::created(
        &id,
        &event_title,
        "note",
        None,
        &created_at,
        v.name(),
    ));
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/copypasta",
        &token,
        &event_title,
        "add",
    )))
}

/// files.insert (multipart "file" + optional "title", 50 MB limit).
/// Files get the same 14-day expiry as notes in the Meteor original.
async fn upload_file(State(st): State<AppState>, v: Viewer, mut mp: Multipart) -> Result<Redirect, AppError> {
    if !st.app_reachable("copypasta") {
        return Err(AppError::not_found(crate::i18n::t("copypasta.err_disabled")));
    }
    let mut title = String::new();
    let mut filename = String::new();
    let mut bytes: Vec<u8> = vec![];
    while let Some(field) = mp.next_field().await.map_err(|e| AppError::bad(crate::i18n::tf("copypasta.err_upload_failed", &[("error", &e.to_string())])))? {
        match field.name() {
            Some("title") => title = field.text().await.unwrap_or_default(),
            Some("file") => {
                filename = field.file_name().unwrap_or("file").to_string();
                bytes = field.bytes().await.map_err(|e| AppError::bad(crate::i18n::tf("copypasta.err_upload_failed", &[("error", &e.to_string())])))?.to_vec();
            }
            _ => {}
        }
    }
    if bytes.is_empty() {
        return Err(AppError::bad(crate::i18n::t("copypasta.err_no_file")));
    }
    if bytes.len() > MAX_FILE_BYTES {
        return Err(AppError::bad(crate::i18n::t("copypasta.err_file_too_big")));
    }
    let id = new_id();
    let safe = safe_filename(&filename);
    let dir = files_dir(&st);
    std::fs::create_dir_all(&dir).map_err(|e| AppError::bad(crate::i18n::tf("copypasta.err_cannot_store", &[("error", &e.to_string())])))?;
    std::fs::write(dir.join(format!("{id}-{safe}")), &bytes).map_err(|e| AppError::bad(crate::i18n::tf("copypasta.err_cannot_store", &[("error", &e.to_string())])))?;
    let title = if title.trim().is_empty() { safe.clone() } else { title.trim().to_string() };
    let created_at = now_iso();
    // v0.0.6 §live: clones for the event below — the closure moves
    // `id` / `safe` into the stored item, and the publish runs
    // after the store write succeeds, never inside the closure.
    let event_id = id.clone();
    let event_title = title.clone();
    let event_filename = safe.clone();
    // v0.0.40: an upload is a CREATE — stash it like one
    // ("copypasta-item-new"; undo removes the item AND its file,
    // see the restore arm) and land on the undo URL.
    let item = CopyItem {
        id,
        kind: CopyKind::File,
        title,
        content: String::new(),
        language: String::new(),
        favorite: false,
        protected: false,
        created_at: created_at.clone(),
        expires_at: Some(default_expires_at()),
        filename: Some(safe),
        size: Some(bytes.len() as u64),
    };
    let token = crate::trash::stash(&st, "copypasta-item-new", &event_title, serde_json::to_value(&item)?, serde_json::json!({}))?;
    st.copypasta.update(|file| {
        file.items.insert(0, item);
        Ok(())
    })?;
    st.copypasta_events.publish(CopyPastaEvent::created(
        &event_id,
        &event_title,
        "file",
        Some(&event_filename),
        &created_at,
        v.name(),
    ));
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/copypasta",
        &token,
        &event_title,
        "add",
    )))
}

#[derive(Deserialize)]
struct EditForm {
    #[serde(default)]
    title: String,
    #[serde(default)]
    content: String,
    #[serde(default)]
    language: String,
}

/// items.edit — protected items need a login.
async fn update_item(State(st): State<AppState>, v: Viewer, Path(id): Path<String>, axum::Form(f): axum::Form<EditForm>) -> Result<Redirect, AppError> {
    if !st.app_reachable("copypasta") {
        return Err(AppError::not_found(crate::i18n::t("copypasta.err_disabled")));
    }
    // v0.0.40: EDIT gets an undo — stash the whole previous item
    // (kind "copypasta-item-edited"; the favourite/protect
    // toggles below share it).
    let prev = st.copypasta.get().items.iter().find(|i| i.id == id).cloned().ok_or_else(|| AppError::not_found(crate::i18n::t("copypasta.item_not_found")))?;
    let prev_title = prev.title.clone();
    let token = crate::trash::stash(&st, "copypasta-item-edited", &prev_title, serde_json::to_value(&prev)?, serde_json::json!({}))?;
    let (ev_title, ev_kind, ev_fav, ev_prot) = st.copypasta.update(|file| {
        let it = file.items.iter_mut().find(|i| i.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("copypasta.item_not_found")))?;
        if it.protected && !v.logged_in() {
            anyhow::bail!(crate::i18n::t("copypasta.err_protected_edit"));
        }
        if !f.title.trim().is_empty() {
            it.title = f.title.trim().to_string();
        }
        if it.kind == CopyKind::Note {
            it.content = f.content;
        }
        it.language = f.language;
        // v0.0.6 §live: the closure returns what the event needs
        // (title + kind + flags after the edit); the publish runs
        // after the store write, never inside the closure.
        Ok((
            it.title.clone(),
            if it.kind == CopyKind::File { "file" } else { "note" },
            it.favorite,
            it.protected,
        ))
    })?;
    st.copypasta_events.publish(CopyPastaEvent::updated(
        &id, &ev_title, ev_kind, ev_fav, ev_prot, v.name(),
    ));
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/copypasta",
        &token,
        &ev_title,
        "edit",
    )))
}

/// items.toggleFavorite
async fn toggle_favorite(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Redirect, AppError> {
    // v0.0.40: undoable — stash the pre-toggle item. The client
    // is optimistic and does NOT navigate; it reads the undo
    // token out of the landed URL (copypasta.ts toggleFavorite).
    let prev = st.copypasta.get().items.iter().find(|i| i.id == id).cloned().ok_or_else(|| AppError::not_found(crate::i18n::t("copypasta.item_not_found")))?;
    let label = prev.title.clone();
    let token = crate::trash::stash(&st, "copypasta-item-edited", &label, serde_json::to_value(&prev)?, serde_json::json!({}))?;
    let fav = st.copypasta.update(|file| {
        let it = file.items.iter_mut().find(|i| i.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("copypasta.item_not_found")))?;
        it.favorite = !it.favorite;
        Ok(it.favorite)
    })?;
    // v0.0.6 §live: after the store write, never inside it.
    st.copypasta_events.publish(CopyPastaEvent::favorite(&id, fav, v.name()));
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/copypasta",
        &token,
        &label,
        "edit",
    )))
}

/// Duplicate an item (v0.0.3 §a): a copy titled "X (copy)" (or
/// "X (copy 2)", … when one already exists — unique_copy_title
/// above), inserted right after the original. A file's bytes are
/// copied on disk to the new id, so the copy is independent.
/// v0.0.30 TRUE-CLONE: the copy keeps the original's content,
/// kind, language, favourite AND protected flags — only the id
/// and the created stamp are new. (Protected used to be reset
/// here; a locked note's copy silently unlocking was the bug.)
/// One deliberate exception: expiry is a deadline, not a flag —
/// a non-favourite still gets a fresh 14-day expiry instead of
/// inheriting whatever time the original had left (a copy that
/// vanished minutes later would be worse than a fresh window);
/// a favourite inherits the original's expiry. Anyone may
/// duplicate — it changes nothing about the original, and the
/// content is already visible on the card / fetchable from the
/// content endpoint.
async fn duplicate_item(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Redirect, AppError> {
    let orig = st.copypasta.get().items.iter().find(|i| i.id == id).cloned().ok_or_else(|| AppError::not_found(crate::i18n::t("copypasta.item_not_found")))?;
    let new_id = new_id();
    // Copy the file bytes first, so a disk failure fails before
    // any metadata is written (a stray file with no item is
    // cleaned up below if the metadata write then fails).
    if orig.kind == CopyKind::File {
        if let Some(name) = &orig.filename {
            let dir = files_dir(&st);
            std::fs::create_dir_all(&dir).map_err(|e| AppError::bad(crate::i18n::tf("copypasta.err_cannot_store", &[("error", &e.to_string())])))?;
            std::fs::copy(dir.join(format!("{id}-{name}")), dir.join(format!("{new_id}-{name}")))
                .map_err(|_| AppError::not_found(crate::i18n::t("copypasta.err_file_not_on_disk")))?;
        }
    }
    // v0.0.40: build the copy up front and stash it as
    // "copypasta-item-new" (undo removes the copy + its file),
    // mirroring the board/kanban clone pattern.
    let (copy, copy_title, copy_created_at) = {
        let titles: Vec<String> = st.copypasta.get().items.iter().map(|i| i.title.clone()).collect();
        let mut copy = orig.clone();
        copy.id = new_id.clone();
        copy.title = unique_copy_title(&titles, &orig.title);
        // v0.0.30 TRUE-CLONE: protected survives (see the doc
        // comment above) — only id / created are regenerated.
        copy.created_at = now_iso();
        copy.expires_at = if copy.favorite { orig.expires_at.clone() } else { Some(default_expires_at()) };
        let t = copy.title.clone();
        let c = copy.created_at.clone();
        (copy, t, c)
    };
    let token = match crate::trash::stash(&st, "copypasta-item-new", &copy_title, serde_json::to_value(&copy)?, serde_json::json!({})) {
        Ok(t) => t,
        Err(e) => {
            if orig.kind == CopyKind::File {
                if let Some(name) = &orig.filename {
                    let _ = std::fs::remove_file(files_dir(&st).join(format!("{new_id}-{name}")));
                }
            }
            return Err(e.into());
        }
    };
    let insert = st.copypasta.update(|file| {
        let pos = file.items.iter().position(|i| i.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("copypasta.item_not_found")))?;
        file.items.insert(pos + 1, copy);
        Ok(())
    });
    if let Err(e) = insert {
        if orig.kind == CopyKind::File {
            if let Some(name) = &orig.filename {
                let _ = std::fs::remove_file(files_dir(&st).join(format!("{new_id}-{name}")));
            }
        }
        return Err(AppError::bad(crate::i18n::tf("copypasta.err_duplicate_failed", &[("error", &e.to_string())])));
    }
    st.copypasta_events.publish(CopyPastaEvent::created(
        &new_id,
        &copy_title,
        if orig.kind == CopyKind::File { "file" } else { "note" },
        orig.filename.as_deref(),
        &copy_created_at,
        v.name(),
    ));
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/copypasta",
        &token,
        &copy_title,
        "clone",
    )))
}

/// Protect toggle — editors only (same rule as protecting a board post).
async fn toggle_protect(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Redirect, AppError> {
    if !v.can_edit() {
        return Err(AppError::forbidden());
    }
    // v0.0.40: undoable — stash the pre-toggle item.
    let prev = st.copypasta.get().items.iter().find(|i| i.id == id).cloned().ok_or_else(|| AppError::not_found(crate::i18n::t("copypasta.item_not_found")))?;
    let label = prev.title.clone();
    let token = crate::trash::stash(&st, "copypasta-item-edited", &label, serde_json::to_value(&prev)?, serde_json::json!({}))?;
    let prot = st.copypasta.update(|file| {
        let it = file.items.iter_mut().find(|i| i.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("copypasta.item_not_found")))?;
        it.protected = !it.protected;
        Ok(it.protected)
    })?;
    // v0.0.6 §live: after the store write, never inside it.
    st.copypasta_events.publish(CopyPastaEvent::protect(&id, prot, v.name()));
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action(
        "/copypasta",
        &token,
        &label,
        "edit",
    )))
}

/// items.remove — protected items need a login.
async fn delete_item(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Redirect, AppError> {
    // v0.0.30 §undo-delete: capture the item + its slot, stash it,
    // and — for a FILE item — copy its bytes into the trash BEFORE
    // the unlink below, so Undo brings the file back as well as the
    // card (title, content, language, favourite, protection,
    // expiry). The redirect carries `?undo=<token>`, which the
    // browser turns into the Undo toast on landing.
    let (removed, index) = {
        let file = st.copypasta.get();
        let Some(pos) = file.items.iter().position(|i| i.id == id) else {
            return Err(AppError::not_found(crate::i18n::t("copypasta.item_not_found")));
        };
        if file.items[pos].protected && !v.logged_in() {
            return Err(AppError::bad(crate::i18n::t("copypasta.err_protected_delete")));
        }
        (file.items[pos].clone(), pos)
    };
    let token = crate::trash::stash(
        &st,
        "copypasta-item",
        &removed.title,
        serde_json::to_value(&removed)?,
        serde_json::json!({ "index": index }),
    )?;
    if removed.kind == CopyKind::File {
        if let Some(name) = &removed.filename {
            let _ = crate::trash::stash_file(
                &st,
                &token,
                &files_dir(&st).join(format!("{}-{name}", removed.id)),
            );
        }
    }
    let removed = st.copypasta.update(|file| {
        let pos = file.items.iter().position(|i| i.id == id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("copypasta.item_not_found")))?;
        if file.items[pos].protected && !v.logged_in() {
            anyhow::bail!(crate::i18n::t("copypasta.err_protected_delete"));
        }
        Ok(file.items.remove(pos))
    })?;
    if removed.kind == CopyKind::File {
        if let Some(name) = removed.filename {
            let _ = std::fs::remove_file(files_dir(&st).join(format!("{}-{name}", removed.id)));
        }
    }
    // v0.0.6 §live: after the store write (the file unlink above
    // cannot fail the delete — it is best-effort, like before).
    st.copypasta_events.publish(CopyPastaEvent::deleted(&removed.id, &removed.title, v.name()));
    Ok(Redirect::to(&crate::trash::undo_redirect("/copypasta", &token, &removed.title)))
}

/// items.removeAll
async fn remove_all(State(st): State<AppState>, v: Viewer) -> Result<Redirect, AppError> {
    if !v.can_edit() {
        return Err(AppError::forbidden());
    }
    // v0.0.30 §undo-delete: delete-all stashes EVERY item (whole
    // structs, in order) plus every file item's bytes, under ONE
    // token — one Undo brings the whole board back.
    let all = st.copypasta.get().items.clone();
    let token = crate::trash::stash(
        &st,
        "copypasta-all",
        &crate::i18n::tf("copypasta.all_items", &[("count", &all.len().to_string())]),
        serde_json::to_value(&all)?,
        serde_json::json!({}),
    )?;
    for it in &all {
        if it.kind == CopyKind::File {
            if let Some(name) = &it.filename {
                let _ = crate::trash::stash_file(
                    &st,
                    &token,
                    &files_dir(&st).join(format!("{}-{name}", it.id)),
                );
            }
        }
    }
    st.copypasta.update(|file| {
        file.items.clear();
        Ok(())
    })?;
    for it in &all {
        if it.kind == CopyKind::File {
            if let Some(name) = &it.filename {
                let _ = std::fs::remove_file(files_dir(&st).join(format!("{}-{name}", it.id)));
            }
        }
    }
    // v0.0.6 §live: no ids — subscribers resync the list.
    st.copypasta_events.publish(CopyPastaEvent::deleted_all(v.name()));
    Ok(Redirect::to(&crate::trash::undo_redirect("/copypasta", &token, &crate::i18n::tf("copypasta.all_items", &[("count", &all.len().to_string())]))))
}

/// items.getNoteContent — the copy/edit/delete-confirm source.
/// Notes come back as JSON `{id, title, content}`; a file item
/// returns its bytes as a download, exactly like
/// GET /copypasta/files/{id}. 404 when the id is unknown. Full
/// content is never embedded in the page HTML.
async fn item_content(State(st): State<AppState>, v: Viewer, Path(id): Path<String>) -> Result<Response, AppError> {
    let item = st.copypasta.get().items.iter().find(|i| i.id == id).cloned().ok_or_else(|| AppError::not_found(crate::i18n::t("copypasta.item_not_found")))?;
    if item.kind == CopyKind::Note {
        return Ok(Json(json!({ "id": item.id, "title": item.title, "content": item.content })).into_response());
    }
    download_file(State(st), v, Path(id), Query(InlineQuery::default())).await
}

/// `?inline=1` on the download URL: serve the bytes for display
/// instead of download. Only honoured for images (see
/// is_image_file / sniff_image_content_type) — everything else
/// still downloads, so a `?inline=1` on a .zip cannot turn into an
/// inline render.
///
/// v0.0.4 §image — WHY the previews never painted: the card `<img>`
/// uses `?inline=1`, but a plain `bool` field made axum reject the
/// request outright — serde_urlencoded only accepts `true`/`false`
/// for bools, so every preview came back `400 "provided string was
/// not 'true' or 'false'"` (reproduced with curl before the fix:
/// `?inline=1` → 400, `?inline=true` → 200 image/png). The
/// deserializer below accepts 1/true/yes/on (anything else is
/// false), so the `?inline=1` URLs the cards already emit — and
/// any bookmarked ones — work.
fn de_inline_bool<'de, D>(d: D) -> Result<bool, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let s = String::deserialize(d)?;
    Ok(matches!(s.to_ascii_lowercase().as_str(), "1" | "true" | "yes" | "on"))
}

#[derive(Deserialize, Default)]
struct InlineQuery {
    #[serde(default, deserialize_with = "de_inline_bool")]
    inline: bool,
}

/// items.getNoteContent / file download.
async fn download_file(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>, Query(q): Query<InlineQuery>) -> Result<Response, AppError> {
    let item = st.copypasta.get().items.iter().find(|i| i.id == id).cloned().ok_or_else(|| AppError::not_found(crate::i18n::t("copypasta.item_not_found")))?;
    if item.kind == CopyKind::Note {
        return Ok((StatusCode::OK, item.content).into_response());
    }
    let name = item.filename.clone().unwrap_or_default();
    let bytes = std::fs::read(files_dir(&st).join(format!("{id}-{name}"))).map_err(|_| AppError::not_found(crate::i18n::t("copypasta.err_file_not_on_disk")))?;
    // v0.0.3 §b: card <img> previews use ?inline=1. The default
    // (no query) still sends Content-Disposition: attachment, so
    // the Download button and the "open in new tab" link keep
    // downloading exactly as before.
    // v0.0.4 §image: inline when the extension says image OR the
    // bytes sniff as one; the sniffed type wins when present
    // (bytes don't lie about a misnamed file). A non-image with
    // ?inline=1 still falls through to the attachment below.
    if q.inline {
        if let Some(ctype) =
            sniff_image_content_type(&bytes).or_else(|| image_content_type(&name))
        {
            return Ok((
                StatusCode::OK,
                [(header::CONTENT_TYPE, header::HeaderValue::from_static(ctype))],
                bytes,
            )
                .into_response());
        }
    }
    Ok((
        StatusCode::OK,
        [(header::CONTENT_DISPOSITION, format!("attachment; filename=\"{name}\""))],
        bytes,
    )
        .into_response())
}

/// system.getDiskSpace — totals over the CopyPasta items + the
/// partition the data dir lives on (disk.rs, same as Manage).
async fn disk_info(State(st): State<AppState>, _v: Viewer) -> Json<Value> {
    let file = st.copypasta.get();
    let now = now_iso();
    // v0.0.36 item 4: notes are stored with `size: None` (only
    // uploaded files carry a stored size), so summing the bare
    // size field reported "Total Size: 0 B" for a notes-only
    // board — the JS live update overwrote the correct first-paint
    // total with 0 on every load. Fall back to the content length,
    // exactly as the page's first-paint total does above.
    let total_size: u64 = file.items.iter().map(|i| i.size.unwrap_or_else(|| i.content.len() as u64)).sum();
    let expired = file.items.iter().filter(|i| {
        i.expires_at.as_deref().is_some_and(|e| !i.favorite && e < now.as_str())
    }).count();
    let part = disk::partition_usage(&st.cfg.data_dir);
    Json(json!({
        "totalSize": total_size,
        "totalItems": file.items.len(),
        "expiredItems": expired,
        "diskSpace": part.map(|p| json!({"mount": p.mount, "total": p.total, "used": p.used, "free": p.free, "free_human": disk::human_bytes(p.free)})),
    }))
}

/// items.cleanExpired — removes expired, non-favourite items (and
/// their files). Returns how many were removed.
async fn clean_expired(State(st): State<AppState>, v: Viewer) -> Result<Json<Value>, AppError> {
    // v0.0.60 (item 5): collect the expired FILE items first. An
    // expired card's bytes live on disk under
    // data/copypasta/files/ (`{id}-{filename}`), and the metadata
    // removal below must unlink them too — otherwise the card
    // vanishes from the UI while its bytes stay orphaned on disk
    // forever, and the banner's "permanently deleted" would be a
    // lie. Single-delete and remove-all already unlink (same
    // path, same best-effort rule); this sweep did not, although
    // its doc comment always said "(and their files)".
    let expired_files: Vec<(String, String)> = st
        .copypasta
        .get()
        .items
        .iter()
        .filter(|i| is_expired(i))
        .filter(|i| i.kind == CopyKind::File)
        .filter_map(|i| i.filename.as_ref().map(|name| (i.id.clone(), name.clone())))
        .collect();
    let removed = st.copypasta.update(|file| {
        let before = file.items.len();
        file.items.retain(|i| !is_expired(i));
        Ok(before - file.items.len())
    })?;
    // Best-effort, after the store write — a failed unlink must not
    // fail the sweep (same rule as delete_item / remove_all: the
    // metadata is already gone, so there is nothing to roll back).
    for (id, name) in &expired_files {
        let _ = std::fs::remove_file(files_dir(&st).join(format!("{id}-{name}")));
    }
    // v0.0.6 §live: only when something actually expired — the
    // hourly sweep usually removes nothing, and a no-op event
    // would make every open tab re-fetch the list for nothing.
    // No ids — subscribers resync the list.
    if removed > 0 {
        st.copypasta_events.publish(CopyPastaEvent::cleaned(removed, v.name()));
    }
    Ok(Json(json!({"removed": removed})))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// v0.0.64 (item 6 audit): only the UI's expiry choices are
    /// honoured; a huge posted value reads as the 14-day default
    /// instead of overflowing chrono.
    #[test]
    fn expires_hours_whitelist() {
        for ok in [0, 24, 168, 336, 720] {
            assert_eq!(valid_expires_hours(ok), ok);
        }
        for bad in [1, 25, 999_999_999_999, u64::MAX] {
            assert_eq!(valid_expires_hours(bad), 336);
        }
    }

    /// v0.0.64 (item 6 audit): upload names are capped, dot-only
    /// names become "file", paths are stripped.
    #[test]
    fn safe_filename_caps_and_strips() {
        assert_eq!(safe_filename(".."), "file");
        assert_eq!(safe_filename("../../etc/passwd"), "passwd");
        assert_eq!(safe_filename("漢字.png"), "__.png");
        let long = format!("{}.png", "a".repeat(300));
        assert!(safe_filename(&long).chars().count() <= 120);
    }

    /// v0.0.4 §image: `?inline=1` — the exact query the card
    /// `<img>` emits — must parse as inline=true. Before the fix a
    /// plain `bool` field made serde_urlencoded reject it with
    /// `400 "provided string was not 'true' or 'false'"`, so no
    /// image preview ever painted. The deserializer itself is
    /// exercised here through serde_json (same `String` path the
    /// query parser takes); the live query string is proved by
    /// the curl smoke test (`?inline=1` → 200 image/png).
    #[test]
    fn inline_query_accepts_1_true_yes_on() {
        let parse = |s: &str| serde_json::from_str::<InlineQuery>(s).unwrap().inline;
        assert!(parse(r#"{"inline": "1"}"#));
        assert!(parse(r#"{"inline": "true"}"#));
        assert!(parse(r#"{"inline": "yes"}"#));
        assert!(parse(r#"{"inline": "on"}"#));
        assert!(!parse(r#"{"inline": "0"}"#));
        assert!(!parse(r#"{"inline": "false"}"#));
        assert!(!parse(r#"{"inline": "banana"}"#));
        assert!(
            !serde_json::from_str::<InlineQuery>("{}").unwrap().inline,
            "absent: plain download"
        );
    }

    /// v0.0.4 §image: magic bytes identify the type even when the
    /// extension lies (or is missing), and non-images sniff as
    /// nothing — so `?inline=1` on a .zip still downloads.
    #[test]
    fn sniff_identifies_images_by_magic_bytes() {
        assert_eq!(
            sniff_image_content_type(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0]),
            Some("image/png")
        );
        assert_eq!(
            sniff_image_content_type(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some("image/jpeg")
        );
        assert_eq!(sniff_image_content_type(b"GIF89a...."), Some("image/gif"));
        let mut webp = b"RIFF____WEBP".to_vec();
        webp[4..8].copy_from_slice(&[0, 0, 0, 0]);
        assert_eq!(sniff_image_content_type(&webp), Some("image/webp"));
        assert_eq!(
            sniff_image_content_type(b"<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"),
            Some("image/svg+xml")
        );
        assert_eq!(
            sniff_image_content_type(b"<?xml version=\"1.0\"?><svg></svg>"),
            Some("image/svg+xml")
        );
        assert_eq!(sniff_image_content_type(b"PK\x03\x04 zip bytes"), None);
        assert_eq!(sniff_image_content_type(b"hello world"), None);
        assert_eq!(sniff_image_content_type(b""), None);
    }

    /// v0.0.30 TRUE-CLONE: duplicating a protected + favourite
    /// note keeps BOTH flags (and content, kind, language). Before
    /// the fix duplicate_item reset protected to false, so the copy
    /// of a locked note silently unlocked. Driven through the REAL
    /// router (tower oneshot, same harness as the shortcut test in
    /// admin.rs): a throwaway data dir seeded from the seed JSON,
    /// admin session created directly in AppState.sessions.
    #[tokio::test]
    async fn duplicate_keeps_protected_and_favourite() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-copypasta-duplicate-test-{}",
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
        st.copypasta
            .update(|file| {
                file.items.push(CopyItem {
                    id: "cp1".to_string(),
                    kind: CopyKind::Note,
                    title: "Secret Note".to_string(),
                    content: "hunter2".to_string(),
                    language: "text".to_string(),
                    favorite: true,
                    protected: true,
                    created_at: "2026-11-01T00:00:00Z".to_string(),
                    expires_at: None,
                    filename: None,
                    size: None,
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
                    .uri("/copypasta/cp1/duplicate")
                    .header("cookie", cookie)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            res.status(),
            StatusCode::SEE_OTHER,
            "duplicate redirects back to /copypasta"
        );
        let items = st.copypasta.get().items.clone();
        let copy = items
            .iter()
            .find(|i| i.title == "Secret Note (copy)")
            .expect("the duplicate is stored");
        assert!(copy.protected, "the duplicate of a protected item stays protected");
        assert!(copy.favorite, "the duplicate of a favourite item stays a favourite");
        assert_eq!(copy.content, "hunter2", "content survives the duplicate");
        assert_eq!(copy.kind, CopyKind::Note, "kind survives the duplicate");
        assert_eq!(copy.language, "text", "language survives the duplicate");
        assert_ne!(copy.id, "cp1", "the duplicate gets a fresh id");
        assert_ne!(
            copy.created_at, "2026-11-01T00:00:00Z",
            "the duplicate gets a fresh created stamp"
        );
        let pos = items.iter().position(|i| i.id == "cp1").unwrap();
        assert_eq!(
            items[pos + 1].id, copy.id,
            "the duplicate is inserted right after the original"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// v0.0.60 (item 5): the hourly sweep must unlink an expired
    /// FILE card's bytes, not just its metadata. Before the fix
    /// clean_expired only retained the non-expired metadata, so
    /// an expired attachment vanished from the UI while its bytes
    /// stayed orphaned under data/copypasta/files/ forever — even
    /// though the handler's own doc comment said "(and their
    /// files)". Favourites never expire (metadata AND bytes stay)
    /// and unexpired files are untouched. Driven through the REAL
    /// router: POST /api/copypasta/clean-expired, no login needed
    /// (the sweep calls it anonymously from the page).
    #[tokio::test]
    async fn clean_expired_unlinks_expired_file_bytes() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-copypasta-clean-expired-test-{}",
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
        let item = |id: &str, kind: CopyKind, favorite: bool, expires_at: Option<&str>, filename: Option<&str>| CopyItem {
            id: id.to_string(),
            kind,
            title: id.to_string(),
            content: String::new(),
            language: "text".to_string(),
            favorite,
            protected: false,
            created_at: "2026-11-01T00:00:00Z".to_string(),
            expires_at: expires_at.map(str::to_string),
            filename: filename.map(str::to_string),
            size: None,
        };
        st.copypasta
            .update(|file| {
                file.items.push(item("expired-file", CopyKind::File, false, Some("2000-01-01T00:00:00Z"), Some("old.txt")));
                file.items.push(item("expired-note", CopyKind::Note, false, Some("2000-01-01T00:00:00Z"), None));
                file.items.push(item("fav-file", CopyKind::File, true, Some("2000-01-01T00:00:00Z"), Some("keep.txt")));
                file.items.push(item("fresh-file", CopyKind::File, false, Some("2999-01-01T00:00:00Z"), Some("new.txt")));
                Ok(())
            })
            .unwrap();
        let files = files_dir(&st);
        std::fs::create_dir_all(&files).unwrap();
        std::fs::write(files.join("expired-file-old.txt"), b"orphan me").unwrap();
        std::fs::write(files.join("fav-file-keep.txt"), b"keep me").unwrap();
        std::fs::write(files.join("fresh-file-new.txt"), b"fresh").unwrap();
        let res = crate::router(st.clone())
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/copypasta/clean-expired")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK, "the sweep answers 200");
        let body = axum::body::to_bytes(res.into_body(), usize::MAX).await.unwrap();
        let v: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(v["removed"], 2, "exactly the two expired items are removed");
        let ids: Vec<String> = st.copypasta.get().items.iter().map(|i| i.id.clone()).collect();
        assert!(!ids.contains(&"expired-file".to_string()), "expired file metadata is gone");
        assert!(!ids.contains(&"expired-note".to_string()), "expired note metadata is gone");
        assert!(ids.contains(&"fav-file".to_string()), "a favourite never expires");
        assert!(ids.contains(&"fresh-file".to_string()), "an unexpired file stays");
        assert!(!files.join("expired-file-old.txt").exists(), "the expired file's bytes are unlinked");
        assert!(files.join("fav-file-keep.txt").exists(), "the favourite's bytes stay");
        assert!(files.join("fresh-file-new.txt").exists(), "the fresh file's bytes stay");
        let _ = std::fs::remove_dir_all(&dir);
    }
}








