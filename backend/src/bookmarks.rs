//! My Bookmarks (SPEC §5; "Admin Bookmarks" before v0.0.14) —
//! plain URL bookmarks in the sidebar, one list per user.
//!
//! Each entry is `{id, username, title, url, comments, tags[],
//! pinned, new_window, icon, custom_icon}` in the
//! `admin_bookmarks` section of the single file
//! `data/admindash4.json` (`JsonStore<UserBookmarksFile>`, opened in
//! `main.rs` — the store field this module expects on `AppState` is
//! `bookmarks`).
//!
//! v0.0.4 — SAME FIELDS AS A SYSTEM TREE LINK: a bookmark now
//! carries the fields a tree link has (title, url, tags,
//! comments, icon / custom_icon, new_window) plus its own
//! pinned / owner. The old `desc` field is gone as a name, not as
//! data: `comments` deserialises from either `"comments"` or the
//! old `"desc"` key (serde alias), so an existing data file with
//! desc-only bookmarks loads with comments=desc and
//! new_window=true (the ButtonBoard default — see model.rs
//! `Node::new`), and the next save writes the new names. No
//! schema.rs step was needed: the alias IS the migration, and it
//! also covers the `desc` entries schema.rs still writes when it
//! moves a tree node into Admin Bookmarks.
//!
//! v0.0.3 rename: the section used to be called "User Bookmarks" and
//! the JSON key `user_bookmarks`. The Rust type name `UserBookmark`
//! (and `UserBookmarksFile`) was deliberately KEPT — only the JSON
//! key, the `JsonStore` section name (`"admin-bookmarks"`), and the
//! user-visible strings changed. Old data files are migrated on load
//! (see `schema.rs`, `ad4_v1_to_v2`). The DOM id / CSS classes are
//! still `#user-bookmarks` / `.user-bookmarks-*` on purpose: the
//! frontend CSS targets those names, and renaming them is a
//! frontend job, not a data-model one.
//!
//! Owner-only: every handler checks the bookmark's `username` against
//! the logged-in user (case-insensitive); anything else is 403.
//! Anonymous users get 403 on every endpoint, and the sidebar section
//! renders nothing for them.
//!
//! Admin bookmarks are PLAIN URL bookmarks only — users CANNOT create
//! navitemjs items (only sysadmins create those, in the system tree).
//! That is stated in the sidebar note below, not just here.
//!
//! The sidebar section is rendered by `layout.rs` via
//! `sidebar_section` (exact signature below); after a mutation the
//! handlers return the re-rendered section so htmx can swap it in
//! place (`hx-target="#user-bookmarks" hx-swap="outerHTML"`).
use axum::{
    Form, Router,
    extract::{Path, Query, State},
    http::HeaderMap,
    routing::{get, post},
};
use maud::{Markup, html};
use serde::{Deserialize, Serialize};

use crate::{AppState, auth::Viewer, error::AppError, layout, model::{new_id, now_iso}};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UserBookmarksFile {
    #[serde(default)]
    pub schema_version: u32,
    #[serde(default)]
    pub bookmarks: Vec<UserBookmark>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UserBookmark {
    #[serde(default)]
    pub id: String,
    /// Owner's username, as logged in. Compared case-insensitively.
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub url: String,
    /// v0.0.4: was `desc`. The alias keeps old files loading:
    /// `"desc": "…"` deserialises into `comments`, and the next
    /// save writes `"comments"`. (A file carrying BOTH keys is a
    /// serde duplicate-field error — that shape never occurs: the
    /// old writer only ever wrote `desc`, the new one only
    /// `comments`.)
    #[serde(default, alias = "desc")]
    pub comments: String,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub pinned: bool,
    /// v0.0.4: open in a new tab, like every tree link and every
    /// ButtonBoard button. Default true (missing in old files =
    /// true, via the serde default — old bookmarks keep opening in
    /// a new tab, exactly as they did).
    #[serde(default = "new_window_default")]
    pub new_window: bool,
    /// When this bookmark last changed (v3.8): any edit, pin toggle,
    /// or clone stamps it. Old bookmarks load with "" until touched.
    #[serde(default)]
    pub updated_at: String,
    /// Optional Lucide icon name for the sidebar (v3.9 §3): user
    /// bookmarks now get the same icon picker as system bookmarks.
    #[serde(default)]
    pub icon: Option<String>,
    /// Optional custom uploaded icon URL (v3.9 §3, `/uploads/icons/…`).
    #[serde(default)]
    pub custom_icon: Option<String>,
}

fn new_window_default() -> bool {
    true
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/bookmarks", post(create))
        .route("/bookmarks/new", get(new_form))
        .route("/bookmarks/{id}/edit", get(edit_form))
        .route("/bookmarks/{id}", post(update).delete(remove))
        .route("/bookmarks/{id}/pin", post(toggle_pin))
        .route("/bookmarks/{id}/clone", post(clone))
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

/// Logged-in username, or 403 for anonymous visitors.
fn me(v: &Viewer) -> Result<String, AppError> {
    v.name()
        .map(|n| n.to_string())
        .ok_or_else(AppError::forbidden)
}

/// Owner check (case-insensitive); anything else is 403.
fn check_owner(b: &UserBookmark, name: &str) -> Result<(), AppError> {
    if b.username.eq_ignore_ascii_case(name) {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

/// A bare domain ("example.com") becomes "https://example.com";
/// absolute http(s) URLs and site-relative paths pass through.
fn normalize_url(raw: &str) -> String {
    let u = raw.trim().to_string();
    if u.starts_with("http://") || u.starts_with("https://") || u.starts_with('/') {
        u
    } else {
        format!("https://{u}")
    }
}

// ---------------------------------------------------------------------------
// sidebar section (called by layout.rs)
// ---------------------------------------------------------------------------

/// The "My Bookmarks" sidebar section (called Admin Bookmarks
/// before v0.0.14 — the data key and type names kept the old name;
/// only the labels changed). Renders ONLY when logged in:
/// the viewer's own bookmarks, pinned first, each a link (new tab)
/// with pin / edit / clone / delete icon buttons (same icon-row
/// pattern as the board's per-post icons), plus a "＋ Add" button that
/// opens the add form in the shared `#modal` dialog.
/// (v0.0.3: renamed from "User Bookmarks". The two seeded entries —
/// `Admindash3` -> `/` and `cp/` -> `http://cp/`, moved out of the
/// system tree — belong to `admin`, so they render for the admin
/// user; every other logged-in user sees their own entries here.)
///
/// v0.0.27 §12 — the section is now a FLAT LIST ONLY (no header,
/// no note): the header ("My Bookmarks" + ＋ Add) lives in the
/// wrapper that renders it (the sidebar `<details>` summary in
/// layout.rs, the "Mine" dropdown panel header in top mode), so
/// the name is never printed twice. The rows are the SAME
/// `.tree-row` rows the Bookmarks / Administrative trees use
/// (link padding 6px, 16px icon, `.tree-label` ellipsis), so a
/// bookmark row is exactly as tall as a tree row — the old
/// `.user-bookmark` flex rows (`.3rem` padding, no tree-label)
/// were the misalignment. The ＋ Add button lives outside this
/// section, so adding bookmarks never disturbs the alignment.
pub fn sidebar_section(st: &AppState, v: &Viewer) -> Markup {
    let Some(me) = v.name() else {
        return html! {};
    };
    let file = st.bookmarks.get();
    let mut mine: Vec<&UserBookmark> = file
        .bookmarks
        .iter()
        .filter(|b| b.username.eq_ignore_ascii_case(me))
        .collect();
    // Pinned first; the sort is stable, so file order is kept within
    // each group.
    mine.sort_by(|a, b| b.pinned.cmp(&a.pinned));
    html! {
        section.user-bookmarks id="user-bookmarks" {
            @if mine.is_empty() {
                p.muted { "No bookmarks yet." }
            } @else {
                ul.user-bookmarks-list.side-bookmarks-list {
                    @for b in mine {
                        (bookmark_row(b))
                    }
                }
            }
        }
    }
}

/// One bookmark row — the same `.tree-row` shape as a tree node
/// in layout.rs `menu_item`, so the heights match exactly.
fn bookmark_row(b: &UserBookmark) -> Markup {
    html! {
        li.tree-node.user-bookmark data-bookmark-id=(b.id) {
            div.tree-row {
                a href=(b.url) target=[b.new_window.then_some("_blank")] rel="noopener" title=(b.comments) {
                    (layout::icon_or_custom(b.icon.as_deref(), b.custom_icon.as_deref()))
                    @if b.pinned { span.user-bookmark-pin title="Pinned" { (layout::icon("pin")) } }
                    span.tree-label { (b.title) }
                }
                span.user-bookmark-actions {
                    button.icon-btn type="button"
                        hx-post=(format!("/bookmarks/{}/pin", b.id))
                        hx-target="#user-bookmarks" hx-swap="outerHTML"
                        title=(if b.pinned { "Unpin this bookmark" } else { "Pin this bookmark to the top" })
                        aria-pressed=(b.pinned) { (layout::icon("pin")) }
                    button.icon-btn type="button"
                        hx-get=(format!("/bookmarks/{}/edit", b.id)) hx-target="#modal-body"
                        title="Edit this bookmark" { (layout::icon("pencil")) }
                    button.icon-btn type="button"
                        hx-post=(format!("/bookmarks/{}/clone", b.id))
                        hx-target="#user-bookmarks" hx-swap="outerHTML"
                        title="Clone this bookmark" { (layout::icon("copy")) }
                    // No htmx confirm attribute: htmx fires its
                    // confirm event first (hx-on--confirm is the
                    // shorthand for it — same form as the
                    // hx-on--after-request below), so this asks
                    // the shared promise-based confirm modal (window.EUConfirm, built by
                    // the shell in app.ts) and only issues the
                    // DELETE when it resolves true. Verified
                    // against htmx 2.0.4: the confirm event's
                    // detail carries issueRequest(), and
                    // preventDefault() cancels the request.
                    button.icon-btn.danger type="button"
                        hx-delete=(format!("/bookmarks/{}", b.id))
                        hx-on--confirm="event.preventDefault(); var c=window.EUConfirm; if(c){c('Delete bookmark?','Delete this bookmark?').then(function(ok){if(ok)event.detail.issueRequest();});}else{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}"
                        hx-target="#user-bookmarks" hx-swap="outerHTML"
                        title="Delete this bookmark" { (layout::icon("trash-2")) }
                }
            }
        }
    }
}

/// v0.0.27 §12 — My Bookmarks as a real tree in Manage: the
/// viewer's own bookmarks as a tree-like list on the "My
/// Bookmarks tree" tab of /admin/tree, with the same edit / clone
/// / delete / pin actions as the nav list. The root carries its
/// own id (`#my-bookmarks-tree`, NOT `#user-bookmarks` — the nav
/// section with that id is also on the page, and the id must
/// exist exactly once), and every mutation from here carries
/// `?refresh=manage-tree` so the handlers answer with THIS list
/// instead of the nav section. Per-user, like everywhere else:
/// only the viewer's own bookmarks are listed, and every handler
/// still checks ownership.
pub fn manage_tree_section(st: &AppState, v: &Viewer) -> Markup {
    let Some(me) = v.name() else {
        return html! { p.muted { "Log in to see your bookmarks." } };
    };
    let file = st.bookmarks.get();
    let mut mine: Vec<&UserBookmark> = file
        .bookmarks
        .iter()
        .filter(|b| b.username.eq_ignore_ascii_case(me))
        .collect();
    mine.sort_by(|a, b| b.pinned.cmp(&a.pinned));
    html! {
        div id="my-bookmarks-tree" {
            div.actions {
                span.actions-left {
                    button.btn.primary.small type="button" hx-get="/bookmarks/new?refresh=manage-tree" hx-target="#modal-body" title="Add a bookmark (plain URL link)" { (layout::icon("plus")) " Add bookmark" }
                }
            }
            @if mine.is_empty() {
                p.muted { "No bookmarks yet — add one above." }
            } @else {
                ul.tree {
                    @for b in mine {
                        li data-bookmark-id=(b.id) {
                            div.row {
                                span.title {
                                    a href=(b.url) target=[b.new_window.then_some("_blank")] rel="noopener" title=(b.comments) { (b.title) }
                                }
                                span.meta {
                                    @if let Some(u) = (!b.url.is_empty()).then_some(&b.url) { code { (u) } }
                                    @for t in &b.tags { span.chip { "#" (t) } }
                                    @if b.pinned { span.chip { "pinned" } }
                                }
                                span.actions {
                                    button.mini type="button" title="Pin / unpin" hx-post=(format!("/bookmarks/{}/pin?refresh=manage-tree", b.id)) hx-target="#my-bookmarks-tree" hx-swap="outerHTML" { "📌" }
                                    button.mini type="button" title="Edit" hx-get=(format!("/bookmarks/{}/edit?refresh=manage-tree", b.id)) hx-target="#modal-body" { "✎" }
                                    button.mini type="button" title="Clone" hx-post=(format!("/bookmarks/{}/clone?refresh=manage-tree", b.id)) hx-target="#my-bookmarks-tree" hx-swap="outerHTML" { "⧉" }
                                    button.mini type="button" title="Delete" hx-delete=(format!("/bookmarks/{}?refresh=manage-tree", b.id)) hx-target="#my-bookmarks-tree" hx-swap="outerHTML"
                                        hx-on--confirm="event.preventDefault(); var c=window.EUConfirm; if(c){c('Delete bookmark?','Delete this bookmark?').then(function(ok){if(ok)event.detail.issueRequest();});}else{var t=document.createElement('div');t.className='toast';t.textContent='The confirm dialog is not available yet — please try again in a moment.';(document.getElementById('toasts')||document.body).appendChild(t);}" { "✕" }
                                }
                            }
                        }
                    }
                }
            }
            p.muted { "Plain URL links only — admin bookmarks cannot be navitemjs items (only sysadmins create those)." }
        }
    }
}

/// The list a mutation handler answers with: the nav section by
/// default, the Manage tree list when the request came from the
/// Manage tab (`?refresh=manage-tree` on the action URL).
fn after_mutation(st: &AppState, v: &Viewer, refresh: &Option<String>) -> Markup {
    if refresh.as_deref() == Some("manage-tree") {
        manage_tree_section(st, v)
    } else {
        sidebar_section(st, v)
    }
}

// ---------------------------------------------------------------------------
// forms
// ---------------------------------------------------------------------------

fn bookmark_form(action: &str, b: Option<&UserBookmark>, heading: &str, refresh: Option<&str>) -> Markup {
    let (title, url, comments, tags, new_window) = match b {
        Some(b) => (
            b.title.clone(),
            b.url.clone(),
            b.comments.clone(),
            b.tags.join(", "),
            b.new_window,
        ),
        None => (String::new(), String::new(), String::new(), String::new(), true),
    };
    // v0.0.27 §12: the swap target follows where the form was
    // opened from — the nav section, or the Manage tree list.
    let target = if refresh == Some("manage-tree") {
        "#my-bookmarks-tree"
    } else {
        "#user-bookmarks"
    };
    html! {
        // The swap target is the sidebar section, so the dialog would
        // otherwise stay open on the old form: close #modal after a
        // successful save (a failed validation leaves it open).
        form.bookmark-form hx-post=(action) hx-target=(target) hx-swap="outerHTML"
            hx-on--after-request="if(event.detail.successful) document.getElementById('modal').close()" {
            h2.modal-title { (heading) }
            @if let Some(r) = refresh { input type="hidden" name="refresh" value=(r); }
            p.muted { "Plain URL links only — admin bookmarks cannot be navitemjs items (only sysadmins create those)." }
            label { "Title" input name="title" maxlength="200" required value=(title); }
            label { "URL" input name="url" required value=(url) placeholder="https://…"; }
            label { "Comments" input name="comments" maxlength="300" value=(comments); }
            label { "Hashtags (comma-separated, min 4 letters each)" input name="tags" value=(tags) placeholder="#hash1 #hashtag2"; }
            label.inline { input type="checkbox" name="new_window" checked[new_window]; " Open in a new tab" }
            // Same icon picker as system bookmarks (v3.9 §3): Lucide
            // grid + custom upload, bound by app.ts `initIconPicker`
            // when this form lands in #modal-body.
            (layout::icon_picker(
                b.and_then(|b| b.icon.as_deref()),
                b.and_then(|b| b.custom_icon.as_deref()),
            ))
            div.actions {
                span.actions-left {
                    @if let Some(b) = b {
                        button.btn type="button" data-action="clone-item" data-url=(format!("/bookmarks/{}/clone", b.id)) data-method="post" title="Clone this bookmark (clones the saved bookmark; unsaved edits in this form are not included)" { (layout::icon("copy")) " Clone" }
                        button.btn.danger type="button" data-action="delete-item" data-url=(format!("/bookmarks/{}", b.id)) data-method="delete" title="Delete this bookmark" { (layout::icon("trash-2")) " Delete" }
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
// handlers
// ---------------------------------------------------------------------------

async fn new_form(v: Viewer, Query(q): Query<RefreshQ>) -> Result<Markup, AppError> {
    me(&v)?;
    Ok(bookmark_form("/bookmarks", None, "Add bookmark", q.refresh.as_deref()))
}

/// v0.0.27 §12: `?refresh=manage-tree` on a bookmark action URL
/// (or the hidden `refresh` field of the modal form) asks the
/// handler to answer with the Manage tree list instead of the
/// nav section.
#[derive(Deserialize, Default)]
struct RefreshQ {
    refresh: Option<String>,
}

#[derive(Deserialize)]
struct BookmarkForm {
    title: Option<String>,
    url: Option<String>,
    /// v0.0.4: the form field is now `comments`; `desc` is kept
    /// as a fallback so an old hand-posted / cached form still
    /// saves its text instead of silently dropping it.
    comments: Option<String>,
    desc: Option<String>,
    tags: Option<String>,
    /// Checkbox: present = open in a new tab. An unchecked box
    /// submits nothing, so `None` here means false — EXCEPT on
    /// create, where the form renders it checked by default.
    new_window: Option<String>,
    /// v3.9 §3: the icon picker's hidden fields (same names as the
    /// node form). Optional — a bookmark without an icon is fine.
    icon: Option<String>,
    custom_icon: Option<String>,
    /// v0.0.27 §12: which list the save answers with (see
    /// `RefreshQ` above) — carried as a hidden field by the form.
    refresh: Option<String>,
}

/// Clean the picker's two hidden fields, exactly like
/// `NodeForm::apply` does for nodes: a Lucide name is kept as-is
/// (rendering only shows valid names), and a custom icon is only
/// accepted when it is an image under /uploads/ — a hand-posted
/// form cannot smuggle in an external URL.
fn clean_icons(icon: Option<&str>, custom_icon: Option<&str>) -> (Option<String>, Option<String>) {
    let ic = icon.unwrap_or("").trim();
    let icon = (!ic.is_empty()).then(|| ic.to_string());
    let ci = custom_icon.unwrap_or("").trim();
    let ci_ok = !ci.is_empty()
        && ci.starts_with("/uploads/")
        && !ci.contains("..")
        && matches!(
            ci.rsplit('.').next().unwrap_or("").to_ascii_lowercase().as_str(),
            "png" | "jpg" | "jpeg" | "gif" | "webp" | "ico"
        );
    (icon, ci_ok.then(|| ci.to_string()))
}

async fn create(
    State(st): State<AppState>,
    v: Viewer,
    Form(f): Form<BookmarkForm>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The bookmark needs a title."));
    }
    let url = normalize_url(&f.url.unwrap_or_default());
    if url.trim().is_empty() || url == "https://" {
        return Err(AppError::bad("The bookmark needs a URL."));
    }
    let comments = f
        .comments
        .or(f.desc)
        .unwrap_or_default()
        .trim()
        .to_string();
    let tags = parse_tags(&f.tags.unwrap_or_default());
    let (icon, custom_icon) = clean_icons(f.icon.as_deref(), f.custom_icon.as_deref());
    st.bookmarks.update(|file| {
        file.bookmarks.push(UserBookmark {
            id: new_id(),
            username: owner,
            title,
            url,
            comments,
            tags,
            pinned: false,
            new_window: f.new_window.is_some(),
            updated_at: now_iso(),
            icon,
            custom_icon,
        });
        Ok(())
    })?;
    Ok(after_mutation(&st, &v, &f.refresh))
}

async fn edit_form(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<RefreshQ>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let file = st.bookmarks.get();
    let b = file
        .bookmarks
        .iter()
        .find(|b| b.id == id)
        .ok_or_else(|| AppError::not_found("bookmark not found"))?;
    check_owner(b, &owner)?;
    Ok(bookmark_form(
        &format!("/bookmarks/{id}"),
        Some(b),
        "Edit bookmark",
        q.refresh.as_deref(),
    ))
}

async fn update(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Form(f): Form<BookmarkForm>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    let title = f.title.unwrap_or_default().trim().to_string();
    if title.is_empty() {
        return Err(AppError::bad("The bookmark needs a title."));
    }
    let url = normalize_url(&f.url.unwrap_or_default());
    if url.trim().is_empty() || url == "https://" {
        return Err(AppError::bad("The bookmark needs a URL."));
    }
    let comments = f
        .comments
        .or(f.desc)
        .unwrap_or_default()
        .trim()
        .to_string();
    let tags = parse_tags(&f.tags.unwrap_or_default());
    let (icon, custom_icon) = clean_icons(f.icon.as_deref(), f.custom_icon.as_deref());
    let new_window = f.new_window.is_some();
    // Owner check first (403), so the update closure only has to find it.
    {
        let file = st.bookmarks.get();
        let b = file
            .bookmarks
            .iter()
            .find(|b| b.id == id)
            .ok_or_else(|| AppError::not_found("bookmark not found"))?;
        check_owner(b, &owner)?;
    }
    st.bookmarks.update(|file| {
        let b = file
            .bookmarks
            .iter_mut()
            .find(|b| b.id == id)
            .ok_or_else(|| anyhow::anyhow!("bookmark not found"))?;
        b.title = title;
        b.url = url;
        b.comments = comments;
        b.tags = tags;
        b.new_window = new_window;
        b.icon = icon;
        b.custom_icon = custom_icon;
        b.updated_at = now_iso();
        Ok(())
    })?;
    Ok(after_mutation(&st, &v, &f.refresh))
}

async fn remove(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<RefreshQ>,
) -> Result<(HeaderMap, Markup), AppError> {
    let owner = me(&v)?;
    {
        let file = st.bookmarks.get();
        let b = file
            .bookmarks
            .iter()
            .find(|b| b.id == id)
            .ok_or_else(|| AppError::not_found("bookmark not found"))?;
        check_owner(b, &owner)?;
    }
    // v0.0.30 §undo-delete: stash the whole bookmark + its slot
    // first, so Undo brings it back with comments and tags intact.
    let (bm, index) = {
        let file = st.bookmarks.get();
        let Some(i) = file.bookmarks.iter().position(|b| b.id == id) else {
            return Err(AppError::not_found("bookmark not found"));
        };
        (file.bookmarks[i].clone(), i)
    };
    let token = crate::trash::stash(
        &st,
        "bookmark",
        &bm.title,
        serde_json::to_value(&bm)?,
        serde_json::json!({ "index": index }),
    )?;
    st.bookmarks.update(|file| {
        let Some(i) = file.bookmarks.iter().position(|b| b.id == id) else {
            anyhow::bail!("bookmark not found");
        };
        file.bookmarks.remove(i);
        Ok(())
    })?;
    Ok((crate::trash::undo_headers(&token, &bm.title), after_mutation(&st, &v, &q.refresh)))
}

async fn toggle_pin(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<RefreshQ>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    {
        let file = st.bookmarks.get();
        let b = file
            .bookmarks
            .iter()
            .find(|b| b.id == id)
            .ok_or_else(|| AppError::not_found("bookmark not found"))?;
        check_owner(b, &owner)?;
    }
    st.bookmarks.update(|file| {
        let b = file
            .bookmarks
            .iter_mut()
            .find(|b| b.id == id)
            .ok_or_else(|| anyhow::anyhow!("bookmark not found"))?;
        b.pinned = !b.pinned;
        b.updated_at = now_iso();
        Ok(())
    })?;
    Ok(after_mutation(&st, &v, &q.refresh))
}

async fn clone(
    State(st): State<AppState>,
    v: Viewer,
    Path(id): Path<String>,
    Query(q): Query<RefreshQ>,
) -> Result<Markup, AppError> {
    let owner = me(&v)?;
    {
        let file = st.bookmarks.get();
        let b = file
            .bookmarks
            .iter()
            .find(|b| b.id == id)
            .ok_or_else(|| AppError::not_found("bookmark not found"))?;
        check_owner(b, &owner)?;
    }
    st.bookmarks.update(|file| {
        let Some(i) = file.bookmarks.iter().position(|b| b.id == id) else {
            anyhow::bail!("bookmark not found");
        };
        let mut copy = file.bookmarks[i].clone();
        copy.id = new_id();
        copy.username = owner;
        copy.title = format!("{} (copy)", copy.title);
        copy.pinned = false;
        // The copy is a new bookmark: fresh stamp.
        copy.updated_at = now_iso();
        // Insert right after the original, so the clone shows up next to it.
        file.bookmarks.insert(i + 1, copy);
        Ok(())
    })?;
    Ok(after_mutation(&st, &v, &q.refresh))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// v0.0.4: the desc -> comments migration. An old data file
    /// (desc only, no comments, no new_window) loads with
    /// comments=desc and new_window=true; a new file round-trips
    /// both fields; an explicit new_window=false is kept.
    #[test]
    fn old_desc_bookmark_migrates_to_comments() {
        let old: UserBookmark = serde_json::from_str(
            r#"{"id":"ad3-001","username":"admin","title":"Admindash3","url":"/","desc":"the old note","tags":["docs"],"pinned":false}"#,
        )
        .unwrap();
        assert_eq!(old.comments, "the old note", "old desc becomes comments");
        assert!(old.new_window, "an old bookmark without the field opens in a new tab, as before");
        let json = serde_json::to_string(&old).unwrap();
        assert!(json.contains("\"comments\":\"the old note\""), "the next save writes comments: {json}");
        assert!(!json.contains("\"desc\""), "the next save drops the old key: {json}");
        let back: UserBookmark = serde_json::from_str(&json).unwrap();
        assert_eq!(back.comments, "the old note");
        // A new-shape bookmark with new_window=false keeps it.
        let same_tab: UserBookmark = serde_json::from_str(
            r#"{"id":"x","username":"admin","title":"T","url":"https://example.com","comments":"c","tags":[],"pinned":false,"new_window":false}"#,
        )
        .unwrap();
        assert_eq!(same_tab.comments, "c");
        assert!(!same_tab.new_window, "an explicit false is kept");
        // The seeded v0.0.3 shape (desc:"", no new_window) loads.
        let seed: UserBookmark = serde_json::from_str(
            r#"{"id":"ad3-002","username":"admin","title":"cp/","url":"http://cp/","desc":"","tags":[],"pinned":false,"updated_at":"","icon":null,"custom_icon":null}"#,
        )
        .unwrap();
        assert_eq!(seed.comments, "");
        assert!(seed.new_window);
    }
}




