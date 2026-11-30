//! Users, sessions and the `Viewer` extractor.
//!
//! Every handler that needs to know "who is looking?" takes a `Viewer`.
//! Identity comes from (in order):
//!   1. the session cookie (after /login),
//!   2. a header set by a trusted reverse proxy (SSO), if TRUST_REMOTE_USER_HEADER is set.
//!      The header value is looked up in `data/admindash4.json` (the
//!      `domain_users` section): a listed
//!      user is logged in as a plain `user` — theme + their own prefs only,
//!      never editor/admin. That is the Windows auto-login: the browser
//!      itself never sends a Windows username, so the proxy in front of the
//!      app has to prove it (Kerberos/SPNEGO / Integrated Windows Auth in
//!      Edge, Chrome and Firefox) and pass it in the trusted header.
//!      Without the proxy there is nothing to detect, and the login page
//!      says so instead of pretending otherwise.
//!
//! NOTE: passwords in data/admindash4.json are plain text and sessions live in memory.
//! That is fine for a personal dashboard; swap in argon2 + persistent sessions before sharing it.
use axum::{
    Form,
    extract::{FromRequestParts, Query, State},
    http::{StatusCode, header, request::Parts},
    response::{IntoResponse, Redirect, Response},
};
use maud::{Markup, html};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    convert::Infallible,
    sync::Mutex,
    time::{Duration, Instant},
};

use crate::{
    AppState,
    layout::{self, Shell},
};

pub const SESSION_COOKIE: &str = "eu_session";
pub const THEME_COOKIE: &str = "eu_theme";
const SESSION_TTL: Duration = Duration::from_secs(12 * 3600);

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Role {
    User,
    Editor,
    Admin,
}

impl Role {
    pub fn parse(s: &str) -> Option<Role> {
        match s.trim().to_lowercase().as_str() {
            "user" => Some(Role::User),
            "editor" => Some(Role::Editor),
            "admin" => Some(Role::Admin),
            _ => None,
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            Role::User => "user",
            Role::Editor => "editor",
            Role::Admin => "admin",
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UserRec {
    pub username: String,
    pub password: String,
    pub role: Role,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct UsersFile {
    #[serde(default)]
    pub users: Vec<UserRec>,
}

/// One entry of the `domain_users` section of `data/admindash4.json` —
/// the hard-coded domain creds (plain text, admindash4 only). `username`
/// is the Windows username
/// (`CORP\\alice` / `alice@corp.local` both match `alice`).
/// There is deliberately NO password and NO role here: everyone in this
/// file logs in as a plain `user`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct DomainUser {
    pub username: String,
    #[serde(default)]
    pub display_name: Option<String>,
    /// Set to true to stop this person auto-logging-in (without deleting them).
    #[serde(default)]
    pub disabled: bool,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct DomainUsersFile {
    #[serde(default)]
    pub domain_users: Vec<DomainUser>,
}

impl DomainUsersFile {
    /// Case-insensitive lookup, ignoring disabled entries.
    pub fn find(&self, name: &str) -> Option<&DomainUser> {
        self.domain_users
            .iter()
            .find(|u| !u.disabled && u.username.eq_ignore_ascii_case(name))
    }
}

#[derive(Clone, Debug)]
pub struct User {
    pub name: String,
    pub role: Role,
}

pub struct Viewer {
    pub user: Option<User>,
    /// One of the ten theme names in `prefs::THEMES` when the visitor
    /// chose one (cookie first, then a logged-in user's saved pref);
    /// None = follow the OS.
    pub theme: Option<String>,
    pub sso: bool,
    /// True when this identity came from the `domain_users` section (Windows
    /// auto-login). Such a viewer is always a plain user: theme + own
    /// prefs only, no editing. Use it in templates to say *how* someone
    /// is logged in, e.g. "Logged in as alice (Windows)".
    pub domain: bool,
}

impl Viewer {
    pub fn logged_in(&self) -> bool {
        self.user.is_some()
    }
    pub fn name(&self) -> Option<&str> {
        self.user.as_ref().map(|u| u.name.as_str())
    }
    pub fn can_edit(&self) -> bool {
        self.user.as_ref().is_some_and(|u| u.role >= Role::Editor)
    }
    pub fn is_admin(&self) -> bool {
        self.user.as_ref().is_some_and(|u| u.role >= Role::Admin)
    }
    /// The name to pre-fill the board's Author field with (v3.9 §4):
    /// a domain (SSO) user's display name from the domain_users section when
    /// one is listed, else the username they logged in with. None
    /// when nobody is logged in at all (anonymous → the field is
    /// blank and required). Needs the AppState because the domain
    /// file lives there.
    pub fn display_name(&self, st: &AppState) -> Option<String> {
        let name = self.name()?;
        if self.domain {
            if let Some(d) = st.domain.get().find(name) {
                if let Some(dn) = &d.display_name {
                    if !dn.trim().is_empty() {
                        return Some(dn.trim().to_string());
                    }
                }
            }
        }
        Some(name.to_string())
    }
}

// ---------------------------------------------------------------------------
// sessions
// ---------------------------------------------------------------------------

#[derive(Default)]
pub struct Sessions {
    map: Mutex<HashMap<String, (User, Instant)>>,
}

impl Sessions {
    pub fn create(&self, user: User) -> String {
        let token = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
        let mut m = self.map.lock().unwrap();
        let now = Instant::now();
        m.retain(|_, (_, exp)| *exp > now);
        m.insert(token.clone(), (user, now + SESSION_TTL));
        token
    }
    pub fn get(&self, token: &str) -> Option<User> {
        let m = self.map.lock().unwrap();
        m.get(token).filter(|(_, exp)| *exp > Instant::now()).map(|(u, _)| u.clone())
    }
    pub fn remove(&self, token: &str) {
        self.map.lock().unwrap().remove(token);
    }
    /// Rename a user in every live session (v3.4 §5b): when an admin
    /// renames an account, the renamed user's existing sessions keep
    /// working under the new name — and pick up a role changed in the
    /// same edit — instead of logging them out. Sessions are keyed by
    /// token, not by username, so only the stored `User` changes.
    pub fn rename_user(&self, old: &str, new: &str, role: Role) {
        let mut m = self.map.lock().unwrap();
        for (u, _) in m.values_mut() {
            if u.name == old {
                u.name = new.to_string();
                u.role = role;
            }
        }
    }
}

pub fn cookie(parts: &Parts, name: &str) -> Option<String> {
    let h = parts.headers.get(header::COOKIE)?.to_str().ok()?;
    h.split(';').find_map(|kv| {
        let (k, v) = kv.trim().split_once('=')?;
        (k == name).then(|| v.to_string())
    })
}

/// "CORP\\alice" / "alice@corp.local" -> "alice"
fn clean_remote_user(raw: &str) -> String {
    let s = raw.trim();
    let s = s.rsplit('\\').next().unwrap_or(s);
    s.split('@').next().unwrap_or(s).trim().to_string()
}

impl FromRequestParts<AppState> for Viewer {
    type Rejection = Infallible;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> Result<Self, Self::Rejection> {
        let cookie_theme = cookie(parts, THEME_COOKIE).filter(|t| crate::prefs::valid_theme(t));
        let mut user = cookie(parts, SESSION_COOKIE).and_then(|t| state.sessions.get(&t));
        let mut sso = false;
        let mut domain = false;
        if user.is_none() {
            if let Some(h) = &state.cfg.trust_header {
                if let Some(raw) = parts.headers.get(h).and_then(|v| v.to_str().ok()) {
                    let name = clean_remote_user(raw);
                    if !name.is_empty() {
                        // Domain file wins when it has any entries at all:
                        // only a listed user auto-logs-in, and only as a
                        // plain user. An unlisted name gets nothing — the
                        // login page (not a silent failure) explains why.
                        let listed = state.domain.get().find(&name).map(|d| d.username.clone());
                        match listed {
                            Some(canonical) => {
                                user = Some(User { name: canonical, role: Role::User });
                                sso = true;
                                domain = true;
                            }
                            None if state.domain.get().domain_users.is_empty() => {
                                // Empty domain file: keep the old behaviour
                                // (REMOTE_ADMINS / REMOTE_DEFAULT_ROLE).
                                let role = if state.cfg.remote_admins.contains(&name.to_lowercase()) {
                                    Role::Admin
                                } else {
                                    state.cfg.remote_default_role
                                };
                                user = Some(User { name, role });
                                sso = true;
                            }
                            None => {}
                        }
                    }
                }
            }
        }
        // First sight of a user (password or domain): create their
        // server-side prefs record, so the login page can already show
        // them as logged in with their theme/prefs waiting.
        if let Some(u) = &user {
            crate::prefs::ensure_prefs(state, &u.name);
        }
        // Theme: the cookie wins (it is what /prefs/theme sets, and it
        // is what the browser sends on every request). With no cookie,
        // a logged-in user's saved server-side theme flows through, so
        // the choice follows them to another browser. An unknown value
        // in either place is ignored (None = follow the OS).
        let theme = cookie_theme.or_else(|| {
            user.as_ref().and_then(|u| {
                state.prefs.get().for_user(&u.name).theme.filter(|t| crate::prefs::valid_theme(t))
            })
        });
        Ok(Viewer { user, theme, sso, domain })
    }
}

fn authenticate(st: &AppState, username: &str, password: &str) -> Option<User> {
    if let Some((u, p)) = &st.cfg.admin_override {
        if u == username && p == password {
            return Some(User { name: u.clone(), role: Role::Admin });
        }
    }
    st.users
        .get()
        .users
        .iter()
        .find(|u| u.username == username && u.password == password)
        .map(|u| User { name: u.username.clone(), role: u.role })
}

// ---------------------------------------------------------------------------
// handlers
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct NextQuery {
    next: Option<String>,
}

#[derive(Deserialize)]
pub struct LoginForm {
    username: String,
    password: String,
    next: Option<String>,
}

fn safe_next(n: Option<String>) -> String {
    match n {
        Some(n) if n.starts_with('/') && !n.starts_with("//") => n,
        _ => "/".into(),
    }
}

fn login_markup(st: &AppState, v: &Viewer, next: &str, error: Option<&str>) -> Markup {
    // Already logged in (password session OR Windows/domain auto-login):
    // say so, instead of showing a login form to someone who is already in.
    // A domain user only ever gets theme + their own prefs here — no edit
    // controls are rendered for them anywhere else either.
    if let Some(u) = &v.user {
        let how = if v.domain {
            "Windows auto-login (domain user)"
        } else if v.sso {
            "single sign-on"
        } else {
            "password login"
        };
        return layout::shell(
            st,
            v,
            Shell { title: "Login", current: "/login", search_index: None, async_css: false },
            html! {
                main.narrow {
                    h1 { "You are logged in" }
                    p { "Logged in as " strong { (u.name) } " (" (u.role.label()) ", " (how) ")." }
                    @if v.domain {
                        p.muted {
                            "You were recognised from your Windows login. You have normal user "
                            "permissions — you can switch themes and set your own "
                            "message-board and panel preferences. To edit links or widgets, "
                            "log out and sign in with an editor or admin password account."
                        }
                    }
                    div.actions {
                        // div (not span) for the group: it holds a
                        // <form> (Log out), and a form is flow
                        // content that cannot live inside a <span>.
                        div.actions-right {
                            a.btn.primary href=(next) { "Continue to the dashboard →" }
                            @if !v.sso {
                                form method="post" action="/logout" { button.btn type="submit" { "Log out" } }
                            } @else {
                                span.muted { "SSO logins are ended by logging out of Windows / closing the browser." }
                            }
                        }
                    }
                }
            },
        );
    }
    // Not logged in: the form, plus an honest note about Windows detection.
    // The browser never sends a Windows username by itself, so if no
    // trusted header arrived, auto-login is simply not available on this
    // connection — see README.md ("Windows auto-login") to enable it.
    let sso_configured = st.cfg.trust_header.is_some();
    layout::shell(
        st,
        v,
        Shell { title: "Login", current: "/login", search_index: None, async_css: false },
        html! {
            main.narrow {
                h1 { "Log in" }
                @if let Some(e) = error { p.error { (e) } }
                form.stack method="post" action="/login" {
                    input type="hidden" name="next" value=(next);
                    label { "Username" input name="username" autocomplete="username" required autofocus; }
                    label { "Password" input type="password" name="password" autocomplete="current-password" required; }
                    button.btn.primary type="submit" { "Log in" }
                }
                p.muted { "Default accounts live in data/admindash4.json (admin / admin, editor / editor, sas / operator)." }
                @if sso_configured {
                    p.muted {
                        "Windows auto-login is configured on this server, but your browser did not "
                        "prove a Windows identity on this connection (no trusted header arrived). "
                        "That usually means you reached the app directly instead of through the "
                        "reverse proxy, or the browser did not do Integrated Windows Auth. "
                        "Add your Windows username to data/admindash4.json (domain_users) and come via the proxy."
                    }
                } @else {
                    p.muted {
                        "Windows auto-login is not configured on this server yet. To turn it on: "
                        "put the proxy in front (TRUST_REMOTE_USER_HEADER) and list Windows "
                        "usernames in data/admindash4.json (domain_users) — see README.md."
                    }
                }
            }
        },
    )
}

pub async fn login_page(State(st): State<AppState>, v: Viewer, Query(q): Query<NextQuery>) -> Markup {
    login_markup(&st, &v, &safe_next(q.next), None)
}

pub async fn login_submit(State(st): State<AppState>, v: Viewer, Form(f): Form<LoginForm>) -> Response {
    let next = safe_next(f.next);
    match authenticate(&st, f.username.trim(), &f.password) {
        Some(user) => {
            // v0.0.30: auth success/failure are log lines (INFO /
            // WARN). The username + role only — NEVER the password,
            // the session token, or a hash of either. A failed
            // login logs the ATTEMPTED username (that is how a
            // brute-force probe shows up in the log); it still
            // tells the browser only "Invalid username or
            // password." — never which half was wrong.
            tracing::info!("[auth] login succeeded user={} role={}", user.name, user.role.label());
            crate::prefs::ensure_prefs(&st, &user.name);
            let token = st.sessions.create(user);
            let c = format!("{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200");
            ([(header::SET_COOKIE, c)], Redirect::to(&next)).into_response()
        }
        None => {
            tracing::warn!("[auth] login failed user={}", f.username.trim());
            (StatusCode::UNAUTHORIZED, login_markup(&st, &v, &next, Some("Invalid username or password."))).into_response()
        }
    }
}

pub async fn logout(State(st): State<AppState>, parts_headers: axum::http::HeaderMap) -> Response {
    if let Some(tok) = parts_headers
        .get(header::COOKIE)
        .and_then(|h| h.to_str().ok())
        .and_then(|h| h.split(';').find_map(|kv| kv.trim().strip_prefix(&format!("{SESSION_COOKIE}="))))
    {
        // v0.0.30: name the user who logged out when the token is
        // still valid (best-effort — an expired/unknown token just
        // logs as anonymous). The token itself is never logged.
        let who = st.sessions.get(tok).map(|u| u.name).unwrap_or_else(|| "?".to_string());
        tracing::info!("[auth] logout user={who}");
        st.sessions.remove(tok);
    }
    let c = format!("{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    ([(header::SET_COOKIE, c)], Redirect::to("/")).into_response()
}

#[derive(Deserialize)]
pub struct ThemeForm {
    theme: String,
    next: Option<String>,
}

/// POST /prefs/theme  (JS calls it with fetch -> 204; the no-JS form falls back to a redirect)
/// Accepts exactly one of the ten theme names in `prefs::THEMES`, or
/// `"system"` (v3.9 §1) to CLEAR the saved choice — the user then
/// follows the OS again (no saved choice = `theme: None` in
/// the user_prefs section, cookie expired). Anything else is rejected with
/// 400. When the Manage setting disallows saved themes
/// (`SiteConfig.allow_saved_theme`), nothing is saved at all: the
/// POST is accepted (so the picker form never 400s) but the saved
/// choice is cleared and no cookie is set — the next page load
/// follows the OS. The cookie still drives first paint, but a
/// logged-in user's choice is also saved in data/admindash4.json (user_prefs),
/// so it follows them to another browser.
pub async fn set_theme(State(st): State<AppState>, v: Viewer, headers: axum::http::HeaderMap, Form(f): Form<ThemeForm>) -> Response {
    if f.theme != "system" && !crate::prefs::valid_theme(&f.theme) {
        return (
            StatusCode::BAD_REQUEST,
            format!(
                "Unknown theme {:?}. Expected one of: {}, or \"system\".",
                f.theme,
                crate::prefs::THEMES.join(", ")
            ),
        )
            .into_response();
    }
    // "system" (clear the choice) or saved themes disallowed: clear
    // the server-side pref and expire the cookie, then answer the
    // same way the save path does (204 for fetch, redirect for the
    // no-JS form).
    if f.theme == "system" || !st.site.get().allow_saved_theme {
        if let Some(name) = v.name() {
            let name = name.to_string();
            let _ = st.prefs.update(|file| {
                let mut p = file.for_user(&name);
                p.theme = None;
                file.upsert(p);
                Ok(())
            });
        }
        let c = format!("{THEME_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0");
        if headers.contains_key("x-requested-with") {
            ([(header::SET_COOKIE, c)], StatusCode::NO_CONTENT).into_response()
        } else {
            ([(header::SET_COOKIE, c)], Redirect::to(&safe_next(f.next))).into_response()
        }
    } else {
        let value = f.theme.clone();
        if let Some(name) = v.name() {
            let name = name.to_string();
            let value = value.clone();
            let _ = st.prefs.update(|file| {
                let mut p = file.for_user(&name);
                p.theme = Some(value);
                file.upsert(p);
                Ok(())
            });
        }
        let c = format!("{THEME_COOKIE}={value}; Path=/; SameSite=Lax; Max-Age=31536000");
        if headers.contains_key("x-requested-with") {
            ([(header::SET_COOKIE, c)], StatusCode::NO_CONTENT).into_response()
        } else {
            ([(header::SET_COOKIE, c)], Redirect::to(&safe_next(f.next))).into_response()
        }
    }
}



/// GET /auth/whoami — JSON for the frontend (and for curl): who am I on
/// this connection, and did Windows/domain auto-login recognise me?
/// `{ "logged_in": true, "username": "alice", "role": "user",
///    "sso": true, "domain": true }` — or `logged_in: false` with a
/// `reason` explaining why no Windows identity was seen.
pub async fn whoami(State(st): State<AppState>, v: Viewer) -> axum::Json<serde_json::Value> {
    use serde_json::json;
    match &v.user {
        Some(u) => axum::Json(json!({
            "logged_in": true,
            "username": u.name,
            "role": u.role.label(),
            "sso": v.sso,
            "domain": v.domain,
        })),
        None => axum::Json(json!({
            "logged_in": false,
            "sso_configured": st.cfg.trust_header.is_some(),
            "reason": if st.cfg.trust_header.is_some() {
                "no trusted SSO header arrived on this connection"
            } else {
                "Windows auto-login is not configured (TRUST_REMOTE_USER_HEADER is unset)"
            },
        })),
    }
}




