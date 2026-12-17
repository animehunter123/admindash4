

//! POST /api/uploads (multipart "file") -> {"url": "/uploads/<random>.<ext>", "name": "<original filename>", "kind": "image" | "file"}
//! Used by the Tiptap editor for pasted / dropped / picked images, and by the
//! kanban card form for image/file attachments. Logged-in users only.
//!
//! Limit: 50 MB per file (SPEC §10). Images (png/jpeg/gif/webp) are kind
//! "image" and render as thumbnails; documents (pdf, office files,
    //! txt/md/csv/json/log, archives) are
//! kind "file" and render as download links. Anything else — notably
//! html/js/svg/executables — is rejected, so an upload can never become
//! a stored script served from our own origin. Files are stored under a
//! random UUID name; only the original filename is returned for display.
//!
//! Icon uploads (v3.4 §1): the icon picker sends `subdir=icons` with
//! the file; those uploads must be images and at most 2 MB, and are
//! stored under `data/uploads/icons/` (served at `/uploads/icons/…`).
use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Multipart, State},
    routing::post,
};
use serde_json::{Value, json};

use crate::{AppState, auth::Viewer, error::AppError};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/uploads", post(upload).layer(DefaultBodyLimit::max(50 * 1024 * 1024)))
}

/// (stored extension, kind) for an allowed content type.
fn from_content_type(ct: &str) -> Option<(&'static str, &'static str)> {
    match ct {
        "image/png" => Some(("png", "image")),
        "image/jpeg" => Some(("jpg", "image")),
        "image/gif" => Some(("gif", "image")),
        "image/webp" => Some(("webp", "image")),
        // .ico files (the icon picker accepts them): browsers send
        // either of these content types for a .ico.
        "image/x-icon" | "image/vnd.microsoft.icon" => Some(("ico", "image")),
        "application/pdf" => Some(("pdf", "file")),
        "text/plain" => Some(("txt", "file")),
        "text/markdown" => Some(("md", "file")),
        "text/csv" => Some(("csv", "file")),
        "application/zip" => Some(("zip", "file")),
        // v0.0.14: the office / archive / data types a message
        // board attachment realistically is.
        "application/msword" => Some(("doc", "file")),
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" => Some(("docx", "file")),
        "application/vnd.ms-excel" => Some(("xls", "file")),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" => Some(("xlsx", "file")),
        "application/vnd.ms-powerpoint" => Some(("ppt", "file")),
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" => Some(("pptx", "file")),
        "application/vnd.oasis.opendocument.text" => Some(("odt", "file")),
        "application/vnd.oasis.opendocument.spreadsheet" => Some(("ods", "file")),
        "application/json" => Some(("json", "file")),
        "application/gzip" | "application/x-gzip" => Some(("gz", "file")),
        "application/x-tar" => Some(("tar", "file")),
        "application/x-7z-compressed" => Some(("7z", "file")),
        _ => None,
    }
}

/// (stored extension, kind) for an allowed filename extension
/// (lowercased, without the dot). Fallback when the browser sends no
/// usable content type.
fn from_extension(ext: &str) -> Option<(&'static str, &'static str)> {
    match ext {
        "png" => Some(("png", "image")),
        "jpg" | "jpeg" => Some(("jpg", "image")),
        "gif" => Some(("gif", "image")),
        "webp" => Some(("webp", "image")),
        "ico" => Some(("ico", "image")),
        "pdf" => Some(("pdf", "file")),
        "txt" => Some(("txt", "file")),
        "md" => Some(("md", "file")),
        "csv" => Some(("csv", "file")),
        "zip" => Some(("zip", "file")),
        // v0.0.14: see from_content_type.
        "doc" => Some(("doc", "file")),
        "docx" => Some(("docx", "file")),
        "xls" => Some(("xls", "file")),
        "xlsx" => Some(("xlsx", "file")),
        "ppt" => Some(("ppt", "file")),
        "pptx" => Some(("pptx", "file")),
        "odt" => Some(("odt", "file")),
        "ods" => Some(("ods", "file")),
        "json" => Some(("json", "file")),
        "log" => Some(("log", "file")),
        "gz" => Some(("gz", "file")),
        "tar" => Some(("tar", "file")),
        "7z" => Some(("7z", "file")),
        _ => None,
    }
}

/// Maximum size of an icon upload (v3.4 §1): icons are small by
/// nature — a 2 MB cap keeps a bad pick from bloating the sidebar.
/// The general 50 MB limit (the `DefaultBodyLimit` layer above)
/// still applies to every other upload.
const MAX_ICON_BYTES: usize = 2 * 1024 * 1024;

async fn upload(State(st): State<AppState>, v: Viewer, mut mp: Multipart) -> Result<Json<Value>, AppError> {
    // No blanket login check here (v3.14 §1): the board is open to
    // anonymous posters (v3.9), so pasting a picture into a post must
    // not demand a login — an anonymous Ctrl+V used to fail with
    // "You are not allowed to do that." The permission is decided
    // below, once we know WHAT is being uploaded: plain images
    // and documents are open to everyone (v0.0.14 — the board's
    // Attach button must work for the open board's posters);
    // only icon uploads (they land in the sidebar/tree) still
    // need a login.
    // Icon uploads (v3.4 §1) send a `subdir` text field with the value
    // "icons" BEFORE the `file` field; the picker in app.ts does this.
    // An icon upload is stored under `data/uploads/icons/` and is
    // validated as an image of at most 2 MB.
    let mut icon_upload = false;
    let mut favicon_upload = false;
    while let Some(field) = mp.next_field().await.map_err(|e| AppError::bad(e.to_string()))? {
        if field.name() == Some("subdir") {
            let val = field.text().await.map_err(|e| AppError::bad(e.to_string()))?;
            if val.trim() == "icons" { icon_upload = true; }
            if val.trim() == "favicons" { favicon_upload = true; }
            continue;
        }
        if field.name() != Some("file") {
            continue;
        }
        let original = field
            .file_name()
            .unwrap_or("upload")
            .rsplit(['/', '\\'])
            .next()
            .unwrap_or("upload")
            .trim()
            .to_string();
        let display = if original.is_empty() || original.len() > 200 {
            "upload".to_string()
        } else {
            original.clone()
        };
        let ct = field.content_type().unwrap_or("").to_string();
        let ext_from_name = original.rsplit('.').next().unwrap_or("").to_lowercase();
        // SVG is refused everywhere, icons included: an SVG can carry
        // a script and would be served from our own origin, so it is
        // a stored-XSS vector, not an image. Say so plainly.
        if ct == "image/svg+xml" || ext_from_name == "svg" {
            return Err(AppError::bad(
                "SVG files are not accepted as icons — an SVG can contain scripts. Use a PNG, JPG, GIF, WEBP or ICO instead.",
            ));
        }
        let (ext, kind) = from_content_type(ct.as_str()).or_else(|| from_extension(&ext_from_name)).ok_or_else(|| {
            AppError::bad(format!(
                "Only images (png/jpeg/gif/webp) and documents (pdf, office files, txt/md/csv/json/log, zip/tar/gz/7z) up to 50 MB are allowed (got '{ct}'). Scripts and executables are never accepted."
            ))
        })?;
        if icon_upload || favicon_upload {
            if kind != "image" {
                return Err(AppError::bad(
                    "Icons must be an image (png, jpg, gif, webp or ico) — documents cannot be used as icons.",
                ));
            }
        }
        // Permission (v3.14 §1, amended v0.0.14): icon uploads
        // need a login (they land in the sidebar/tree). Documents
        // originally needed one too — but the message board is an
        // OPEN board (anyone may post, v3.9), and its Attach
        // button is this endpoint: a logged-out poster could
        // attach images yet got a 403 for a PDF/ZIP, which the
        // editor surfaced as a failed upload (Lock, v0.0.14).
        // Documents now follow images: open to everyone. The
        // surfaces that must stay login-only (kanban attachments)
        // sit behind login-gated pages, so opening the endpoint
        // does not open them. Executables/scripts/HTML are still
        // refused for everyone by the allow-list above.
        if icon_upload && !v.logged_in() { return Err(AppError::forbidden()); }
        // v0.0.73: an icon upload lands in the navbar/widgets, so a
        // logged-in viewer read-only for both may not upload one.
        if icon_upload && !v.can_write("navbar") && !v.can_write("widgets") && !v.is_admin() { return Err(AppError::forbidden()); }
        if favicon_upload && !v.is_admin() { return Err(AppError::forbidden()); }
        let bytes = field.bytes().await.map_err(|e| AppError::bad(e.to_string()))?;
        if (icon_upload || favicon_upload) && bytes.len() > MAX_ICON_BYTES {
            return Err(AppError::bad(format!(
                "That icon is {:.1} MB — icons must be 2 MB or smaller. Resize it (or use a PNG) and try again.",
                bytes.len() as f64 / 1024.0 / 1024.0
            )));
        }
        let (dir, url_prefix) = if favicon_upload {
            (st.cfg.data_dir.join("uploads").join("favicons"), "/uploads/favicons/")
        } else if icon_upload {
            (st.cfg.data_dir.join("uploads").join("icons"), "/uploads/icons/")
        } else {
            (st.cfg.data_dir.join("uploads"), "/uploads/")
        };
        tokio::fs::create_dir_all(&dir).await.map_err(|e| AppError::bad(e.to_string()))?;
        let name = format!("{}.{ext}", uuid::Uuid::new_v4().simple());
        tokio::fs::write(dir.join(&name), &bytes).await.map_err(|e| AppError::bad(e.to_string()))?;
        return Ok(Json(json!({ "url": format!("{url_prefix}{name}"), "name": display, "kind": kind })));
    }
    Err(AppError::bad("No 'file' field in the upload."))
}








