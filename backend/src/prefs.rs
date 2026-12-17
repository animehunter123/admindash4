

//! Per-user preferences, stored server-side in the `user_prefs` section
//! of `data/admindash4.json`.
//!
//! This is the "later user prefs" home the SSO / domain-login feature
//! creates on first sight of a user. For now it only holds the things
//! this dashboard actually lets a user change:
//!
//!   * `theme`            — one of the ten names in `THEMES` below
//!     (None = follow the OS; see §3 of the v3 spec)
//!   * `board_single_line`— message board: one line per post, click to expand
//!     (default ON — the board is single-line unless a user turns it off)
//!   * `board_page_size`  — message board posts per page (default 20
//!     since v0.0.13; 0 means "all posts on one page")
//!   * `panel_order`     — home-page panel order, e.g. ["board","links"]
//!
//! Anonymous visitors have no server-side record: the frontend keeps the
//! *board view* settings in `localStorage` (`eu_board_*`) and sends them
//! as query parameters instead. There is deliberately no localStorage
//! copy of the *order*: dragging and re-ordering are logged-in only,
//! and the order lives here, on the server. Logged-in users always win
//! from the server copy, so a preference follows them to another browser.
use axum::{
    Json, Router,
    extract::State,
    routing::post,
};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::{AppState, auth::Viewer, error::AppError, panels::REGISTRY};

pub fn default_page_size() -> usize {
    // v0.0.13 §1: the board default is 20 per page (was 10).
    20
}

/// The page sizes the board's per-page selector offers (v0.0.13
/// §1) — plus 0, which the selector renders as "All" and every
/// consumer treats as "no paging". One list, so the prefs clamp,
/// the board's view resolver and the selector can never disagree.
pub const BOARD_PAGE_SIZES: [usize; 7] = [5, 10, 20, 50, 100, 200, 300];

/// Clamp a requested page size to the offered range; 0 ("all")
/// passes through untouched.
pub fn clamp_page_size(size: usize) -> usize {
    if size == 0 { 0 } else { size.clamp(5, 300) }
}

/// Message-board sort order (v3.2 §5c). Serialised as
/// `"newest"` / `"oldest"` / `"alphabetical"` / `"attachment"` in
/// the `user_prefs` section and in the `/prefs/board` JSON. The board
/// list URL carries the same words as `?sort=…`, so anonymous
/// visitors (who have no prefs record) can sort too — the query
/// parameter is what the sort `<select>` actually sends.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BoardSort {
    /// Newest first (the historical board order).
    #[default]
    Newest,
    /// Oldest first.
    Oldest,
    /// By title (case-insensitive), then by preview text.
    Alphabetical,
    /// Posts with an attachment (`/uploads/…` in the HTML) first,
    /// then newest.
    Attachment,
}

impl BoardSort {
    /// The word used in JSON, in `?sort=…` and in `<option value>`.
    pub fn as_str(self) -> &'static str {
        match self {
            BoardSort::Newest => "newest",
            BoardSort::Oldest => "oldest",
            BoardSort::Alphabetical => "alphabetical",
            BoardSort::Attachment => "attachment",
        }
    }

    /// Parse a query / JSON value; anything unknown is the default.
    pub fn parse(s: &str) -> BoardSort {
        match s.trim().to_ascii_lowercase().as_str() {
            "oldest" => BoardSort::Oldest,
            "alphabetical" => BoardSort::Alphabetical,
            "attachment" => BoardSort::Attachment,
            _ => BoardSort::Newest,
        }
    }
}

/// The ten theme names (§3 of the v3 spec + §1 of the v3.1 spec:
/// `glass-dark` / `glass-light` are full-site glass themes, pure CSS —
/// translucent surfaces + backdrop blur over a gradient page).
/// `UserPref.theme` holds one of these, or `None` (= follow the OS —
/// the browser's `prefers-color-scheme`, applied by the inline `<head>`
/// script in layout.rs and by app.ts on first load). The same list
/// drives the theme picker in the top bar and the validation in auth.rs.
pub const THEMES: [&str; 10] =
    ["dark", "light", "ocean", "forest", "sunset", "lavender", "solar", "mono", "glass-dark", "glass-light"];

/// True when `name` is one of the ten themes. The cookie filter and
/// `/prefs/theme` both go through here, so an unknown value is never
/// trusted as a theme (it falls through to "follow the OS" / 400).
pub fn valid_theme(name: &str) -> bool {
    THEMES.contains(&name)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UserPref {
    pub username: String,
    /// One of `THEMES`; None = follow the OS.
    #[serde(default)]
    pub theme: Option<String>,
    #[serde(default)]
    pub board_single_line: bool,
    #[serde(default = "default_page_size")]
    pub board_page_size: usize,
    /// Message-board sort order (v3.2 §5c). `#[serde(default)]` =
    /// newest, so old `user-prefs.json` files load fine.
    #[serde(default)]
    pub board_sort: BoardSort,
    #[serde(default)]
    pub panel_order: Vec<String>,
}

impl UserPref {
    pub fn new(username: &str) -> Self {
        UserPref {
            username: username.to_string(),
            theme: None,
            board_single_line: true,
            board_page_size: default_page_size(),
            board_sort: BoardSort::Newest,
            panel_order: vec![],
        }
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct PrefsFile {
    #[serde(default)]
    pub prefs: Vec<UserPref>,
}

impl PrefsFile {
    /// The stored prefs for `name`, or the defaults if none were saved yet.
    pub fn for_user(&self, name: &str) -> UserPref {
        self.prefs
            .iter()
            .find(|p| p.username.eq_ignore_ascii_case(name))
            .cloned()
            .unwrap_or_else(|| UserPref::new(name))
    }

    /// Insert a default record for `name` if there isn't one yet.
    /// Returns true when a record was added.
    pub fn ensure(&mut self, name: &str) -> bool {
        if self.prefs.iter().any(|p| p.username.eq_ignore_ascii_case(name)) {
            return false;
        }
        self.prefs.push(UserPref::new(name));
        true
    }

    pub fn upsert(&mut self, pref: UserPref) {
        if let Some(slot) = self
            .prefs
            .iter_mut()
            .find(|p| p.username.eq_ignore_ascii_case(&pref.username))
        {
            *slot = pref;
        } else {
            self.prefs.push(pref);
        }
    }
}

/// Make sure `name` has a server-side prefs record (used on first login,
/// including first SSO / domain auto-login). Errors are ignored by callers:
// prefs are a convenience, never a reason to refuse a login.
pub fn ensure_prefs(st: &AppState, name: &str) {
    let _ = st.prefs.update(|f| {
        f.ensure(name);
        Ok(())
    });
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/prefs/board", post(set_board))
        .route("/prefs/panels", post(set_panels))
}

/// POST /prefs/board  (JSON: {"board_single_line": true, "board_page_size": 10, "board_sort": "newest"})
/// Logged-in users only; anonymous visitors keep the view in
/// localStorage instead (see frontend/src/app.ts) and never call this.
/// Every field is optional — a caller that only changes the sort
/// sends just `{"board_sort": "…"}`, and the other two keep their
/// saved values (they are read back from the stored record first,
//  not re-defaulted).
#[derive(Deserialize)]
struct BoardForm {
    board_single_line: Option<bool>,
    board_page_size: Option<usize>,
    board_sort: Option<String>,
}

async fn set_board(
    State(st): State<AppState>,
    v: Viewer,
    Json(f): Json<BoardForm>,
) -> Result<Json<serde_json::Value>, AppError> {
    let name = v.name().ok_or_else(AppError::forbidden)?.to_string();
    let sort = f.board_sort.as_deref().map(BoardSort::parse);
    st.prefs.update(|file| {
        let mut p = file.for_user(&name);
        if let Some(single) = f.board_single_line {
            p.board_single_line = single;
        }
        if let Some(size) = f.board_page_size {
            p.board_page_size = clamp_page_size(size);
        }
        if let Some(sort) = sort {
            p.board_sort = sort;
        }
        file.upsert(p.clone());
        Ok(())
    })?;
    let saved = st.prefs.get().for_user(&name);
    Ok(Json(json!({
        "ok": true,
        "single_line": saved.board_single_line,
        "page_size": saved.board_page_size,
        "board_sort": saved.board_sort.as_str(),
    })))
}

/// POST /prefs/panels  (JSON: {"order": ["board","links"]})
/// Only known panel ids are kept, in the order given; missing panels are
/// appended in registry order by the reader (`panels::enabled`).
#[derive(Deserialize)]
struct PanelsForm {
    order: Vec<String>,
}

async fn set_panels(
    State(st): State<AppState>,
    v: Viewer,
    Json(f): Json<PanelsForm>,
) -> Result<Json<serde_json::Value>, AppError> {
    let name = v.name().ok_or_else(AppError::forbidden)?.to_string();
    let mut order: Vec<String> = vec![];
    for id in f.order {
        if REGISTRY.iter().any(|d| d.id == id) && !order.contains(&id) {
            order.push(id);
        }
    }
    st.prefs.update(|file| {
        let mut p = file.for_user(&name);
        p.panel_order = order.clone();
        file.upsert(p);
        Ok(())
    })?;
    Ok(Json(json!({ "ok": true, "order": order })))
}








