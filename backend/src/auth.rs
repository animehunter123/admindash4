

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
/// v0.0.58 (item 1): a password session lives 60 minutes, absolute
/// from login — no sliding refresh (see `Sessions::get`, which
/// never extends the expiry). The client timer in app.ts logs the
/// browser out at the same 60 minutes and warns at 55; this TTL
/// is the server half, so a tab with stale or disabled JS still
/// loses its session on the next request after the hour. Domain /
/// SSO auto-login has no server session (the trusted header
/// re-authenticates every request), so the TTL cannot cover it —
/// the client timer is its only logout, and the changelog says so.
const SESSION_TTL: Duration = Duration::from_secs(60 * 60);

// v0.0.73: Role / Group / AccessFile live in model.rs (the data
// shapes' one home, and the only module the standalone migrator
// binary links — schema.rs's v35->v36 step needs them). Re-exported
// here so every existing `crate::auth::Role` path keeps working.
pub use crate::model::{ACCESS_APPS, AccessFile, Group, Role};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UserRec {
    pub username: String,
    pub password: String,
    pub role: Role,
    /// v0.0.73: the ACL group. Absent in a pre-v36 file (the
    /// migration fills it from `role`); `group()` derives it when
    /// absent, so the field is never load-bearing for old files.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub group: Option<Group>,
}

impl UserRec {
    /// This account's ACL group (stored, or derived from the
    /// legacy role when the stored field is absent).
    pub fn group(&self) -> Group {
        self.group.unwrap_or_else(|| Group::from_role(self.role))
    }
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
    /// v0.0.67 (item 1): the Host this request arrived on
    /// (lowercased, port stripped), and whether it is one of
    /// the nginx short hostnames (cp / remoteshell — by Host
    /// name, or by the X-Admindash4-Short-Host header nginx
    /// sets on those server blocks, so a renamed short host
    /// still counts). layout::home_href uses these so the
    /// brand/home link escapes the short host instead of
    /// bouncing back to its app. Empty/false in tests and
    /// anywhere no request exists.
    pub short_host: bool,
    /// v0.0.73: the viewer's ACL group, resolved fresh from the
    /// dataset on every request (see the extractor) — so a group
    /// change, or deleting the account, takes effect on the very
    /// next request, not at next login. None = anonymous (or a
    /// test viewer, where the group derives from the role).
    pub group: Option<Group>,
    /// v0.0.73: the access matrix as of this request.
    pub access: AccessFile,
}

impl Viewer {
    pub fn logged_in(&self) -> bool {
        self.user.is_some()
    }
    pub fn name(&self) -> Option<&str> {
        self.user.as_ref().map(|u| u.name.as_str())
    }
    /// The viewer's ACL group (None when anonymous). Test viewers
    /// that carry no resolved group derive it from the role, the
    /// same mapping the migration uses.
    pub fn group(&self) -> Option<Group> {
        self.group
            .or_else(|| self.user.as_ref().map(|u| Group::from_role(u.role)))
    }
    /// v0.0.73: may this viewer WRITE to this webapp (the matrix
    /// row), as opposed to read-only? Anonymous viewers may write
    /// to nothing through the matrix — handlers that historically
    /// allowed anonymous writes keep their own rules, and the
    /// acl_guard middleware only restricts logged-in viewers.
    pub fn can_write(&self, app: &str) -> bool {
        match self.group() {
            Some(g) if self.logged_in() => self.access.can_write(g, app),
            _ => false,
        }
    }
    /// The old editor check, now meaning "may write the navbar
    /// trees" — which is what nearly every call site (the navbar
    /// pencils, the Manage tree editor, drag) actually meant.
    /// Per-webapp call sites use `can_write` with their own row.
    pub fn can_edit(&self) -> bool {
        self.can_write("navbar")
    }
    pub fn is_admin(&self) -> bool {
        self.logged_in() && self.group() == Some(Group::Admin)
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
    /// v0.0.73: drop every live session for an account (user
    /// delete). The extractor's fresh group lookup already
    /// revokes a deleted account on its next request; this makes
    /// the revocation immediate and explicit.
    pub fn remove_user(&self, name: &str) {
        self.map.lock().unwrap().retain(|_, (u, _)| u.name != name);
    }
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
        // v0.0.73: resolve the ACL group fresh from the dataset on
        // every request. A password session whose account was
        // deleted (or renamed away) no longer resolves to a user
        // at all — deleting an account revokes its live sessions
        // on their next request. The env admin override and SSO
        // identities have no users-section record: the override is
        // admin group, a domain user is none group, and a remote
        // (non-domain) SSO user maps from their configured role.
        let mut group: Option<Group> = None;
        if let Some(u) = &user {
            if domain {
                group = Some(Group::None);
            } else if sso {
                group = Some(Group::from_role(u.role));
            } else if state
                .cfg
                .admin_override
                .as_ref()
                .is_some_and(|(name, _)| name == &u.name)
            {
                group = Some(Group::Admin);
            } else {
                match state.users.get().users.iter().find(|r| r.username == u.name) {
                    Some(rec) => group = Some(rec.group()),
                    None => user = None,
                }
            }
        }
        if let (Some(u), Some(g)) = (&mut user, group) {
            // Keep the session's legacy role in step with the
            // group, so role-reading guards and the user chip
            // never disagree with the matrix.
            u.role = g.role();
        }
        let access = state.access.get().as_ref().clone();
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
        let request_host = parts
            .headers
            .get(header::HOST)
            .and_then(|v| v.to_str().ok())
            .map(|h| h.trim().to_lowercase())
            .map(|h| h.rsplit_once(':').map(|(name, _)| name.to_string()).unwrap_or(h))
            .unwrap_or_default();
        let short_host = matches!(request_host.as_str(), "cp" | "remoteshell")
            || parts
                .headers
                .get("x-admindash4-short-host")
                .and_then(|v| v.to_str().ok())
                .is_some_and(|v| !v.trim().is_empty());
        Ok(Viewer { user, theme, sso, domain, short_host, group, access })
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
    let login_title = crate::i18n::t("auth.login_title");
    // Already logged in (password session OR Windows/domain auto-login):
    // say so, instead of showing a login form to someone who is already in.
    // A domain user only ever gets theme + their own prefs here — no edit
    // controls are rendered for them anywhere else either.
    if let Some(u) = &v.user {
        let how = if v.domain {
            crate::i18n::t("auth.how_windows")
        } else if v.sso {
            crate::i18n::t("auth.how_sso")
        } else {
            crate::i18n::t("auth.how_password")
        };
        return layout::shell(
            st,
            v,
            Shell { title: &login_title, current: "/login", search_index: None, async_css: false, frame_page: false },
            html! {
                main.narrow {
                    h1 { (crate::i18n::t("auth.logged_in_heading")) }
                    p { (crate::i18n::t("chrome.logged_in_prefix")) strong { (u.name) } (crate::i18n::tf("auth.logged_in_suffix", &[("role", u.role.label()), ("how", &how)])) }
                    @if v.domain {
                        p.muted { (crate::i18n::t("auth.domain_note")) }
                    }
                    div.actions {
                        // div (not span) for the group: it holds a
                        // <form> (Log out), and a form is flow
                        // content that cannot live inside a <span>.
                        div.actions-right {
                            a.btn.primary href=(next) { (crate::i18n::t("auth.continue_dashboard")) }
                            @if !v.sso {
                                form method="post" action="/logout" { button.btn type="submit" { (crate::i18n::t("auth.log_out")) } }
                            } @else {
                                span.muted { (crate::i18n::t("chrome.sso_logout_note")) }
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
    // (v0.0.68 item 2: `sso_configured` only chose which
    // hint paragraph to show; with the hints hidden it is
    // not read here any more. whoami still reports it.)
    let _sso_configured = st.cfg.trust_header.is_some();
    layout::shell(
        st,
        v,
        Shell { title: &login_title, current: "/login", search_index: None, async_css: false, frame_page: false },
        html! {
            main.narrow {
                h1 { (crate::i18n::t("auth.log_in")) }
                @if let Some(e) = error { p.error { (e) } }
                form.stack method="post" action="/login" {
                    input type="hidden" name="next" value=(next);
                    label { (crate::i18n::t("auth.username")) input name="username" autocomplete="username" required autofocus; }
                    label { (crate::i18n::t("auth.password")) input type="password" name="password" autocomplete="current-password" required; }
                    button.btn.primary type="submit" { (crate::i18n::t("auth.log_in")) }
                }
                // v0.0.68 (item 2): the default-accounts /
                // Windows auto-login hint paragraphs that used
                // to render here are hidden from the browser
                // (Lock's ask). The text itself stays in the
                // source — i18n keys auth.default_accounts,
                // auth.sso_configured_note and
                // auth.sso_not_configured_note in
                // i18n/catalog.json — so re-showing it is
                // putting these lines back:
                //   p.muted { (crate::i18n::t("auth.default_accounts")) }
                //   @if sso_configured {
                //       p.muted { (crate::i18n::t("auth.sso_configured_note")) }
                //   } @else {
                //       p.muted { (crate::i18n::t("auth.sso_not_configured_note")) }
                //   }
                // The default accounts themselves and the
                // auto-login behaviour are unchanged.
            }
        },
    )
}

pub async fn login_page(State(st): State<AppState>, v: Viewer, Query(q): Query<NextQuery>) -> Markup {
    login_markup(&st, &v, &safe_next(q.next), None)
}

/// v0.0.64 (item 2): the login modal's form as a fragment, fetched
/// by app.ts only when the modal is opened. The shell used to render
/// this form (password field included) hidden in every page, which
/// made Firefox warn "Password fields present on an insecure
/// (http://) page" on every load. The markup is byte-for-byte the
/// form the shell rendered before — same action, same fields, same
/// hint/footer — so logging in behaves exactly as it did; only
/// WHEN the password field enters the DOM changed. Public, like
/// /login itself (it contains no data, only labels).
pub async fn login_fragment() -> Markup {
    html! {
        form.stack method="post" action="/login" {
            h2.modal-title { (crate::i18n::t("auth.log_in")) }
            input type="hidden" name="next" value="/";
            label { (crate::i18n::t("auth.username")) input name="username" autocomplete="username" required; }
            label { (crate::i18n::t("auth.password")) input type="password" name="password" autocomplete="current-password" required; }
            // Hint above the footer (v3.9 §2): the footer is
            // a full-bleed sticky bar, so nothing may come
            // after it in the form — it would scroll under
            // the footer and be unreadable.
            // v0.0.68 (item 2): was chrome.login_hint, whose
            // second sentence was the Windows auto-login hint
            // Lock asked to hide; the short key keeps only the
            // "press \ again" part. The full text stays in
            // i18n/catalog.json under chrome.login_hint.
            p.muted { (crate::i18n::t("chrome.login_hint_short")) }
            div.actions {
                span.actions-left {}
                span.actions-right {
                    button.btn.primary type="submit" { (crate::i18n::t("auth.log_in")) }
                    button.btn type="button" data-action="close-login" { (crate::i18n::t("chrome.cancel")) }
                }
            }
        }
    }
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
            let c = format!("{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=3600");
            ([(header::SET_COOKIE, c)], Redirect::to(&next)).into_response()
        }
        None => {
            tracing::warn!("[auth] login failed user={}", f.username.trim());
            (StatusCode::UNAUTHORIZED, login_markup(&st, &v, &next, Some(&crate::i18n::t("auth.invalid_credentials")))).into_response()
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
            crate::i18n::tf(
                "auth.unknown_theme",
                &[("theme", &format!("{:?}", f.theme)), ("themes", &crate::prefs::THEMES.join(", "))],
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
            "group": v.group().map(|g| g.label()),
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









#[cfg(test)]
mod tests {
    use super::*;

    // v0.0.58 (item 1): the server half of the 60-minute autologout.
    // A password session lives 60 minutes absolute from login — the
    // client timer logs the browser out at the same hour, and this
    // TTL is what still ends the session when the tab's JS is stale
    // or disabled. Pinned here so a future "restore 12h" edit has
    // to say why.
    #[test]
    fn session_ttl_is_sixty_minutes() {
        assert_eq!(SESSION_TTL, Duration::from_secs(60 * 60));
    }
}
