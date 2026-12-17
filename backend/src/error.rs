

use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
};

/// Handler error. The body is plain text; the frontend (htmx) shows it as a toast.
#[derive(Debug)]
pub struct AppError(pub StatusCode, pub String);

impl AppError {
    /// v0.0.16: a mutation that needs a login the viewer does not
    /// have. 401 (not 403) so the frontend sends the visitor to
    /// the login page (app.ts responseError) instead of a toast.
    pub fn unauthorized() -> Self {
        AppError(StatusCode::UNAUTHORIZED, "Log in to do that.".into())
    }
    pub fn forbidden() -> Self {
        AppError(StatusCode::FORBIDDEN, "You are not allowed to do that.".into())
    }
    pub fn bad(msg: impl Into<String>) -> Self {
        AppError(StatusCode::BAD_REQUEST, msg.into())
    }
    pub fn not_found(msg: impl Into<String>) -> Self {
        AppError(StatusCode::NOT_FOUND, msg.into())
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        (self.0, self.1).into_response()
    }
}

impl From<anyhow::Error> for AppError {
    fn from(e: anyhow::Error) -> Self {
        AppError(StatusCode::BAD_REQUEST, format!("{e:#}"))
    }
}

/// v0.0.30 §undo-delete: serialising a deleted item for the trash
/// (`serde_json::to_value`) can fail in theory — a struct that
/// cannot serialise — and every delete handler stashes with `?`,
/// so the conversion has to exist. Same 400 shape as the anyhow
/// conversion above.
impl From<serde_json::Error> for AppError {
    fn from(e: serde_json::Error) -> Self {
        AppError(StatusCode::BAD_REQUEST, format!("{e:#}"))
    }
}








