

use axum::http::HeaderName;
use std::path::PathBuf;

use crate::auth::Role;

/// Runtime configuration, read from environment variables.
pub struct Config {
    pub bind: String,
    pub port: u16,
    pub data_dir: PathBuf,
    pub static_dir: PathBuf,
    /// DEV=1: re-read the inlined CSS/JS from disk on every request and disable asset caching.
    pub dev: bool,
    /// Header set by a trusted reverse proxy that already authenticated the user
    /// (e.g. `X-Remote-User` from nginx + Kerberos/SPNEGO). Empty = disabled.
    ///
    /// When the header is set, the username is checked against
    /// `data/admindash4.json` (the `domain_users` section) first: a listed
    /// user is logged in as a plain `user` (theme + own prefs only, never
    /// editor/admin). If that section is empty, the old behaviour applies
    /// instead (REMOTE_ADMINS /
    /// REMOTE_DEFAULT_ROLE). Browsers never send a Windows username on their
    /// own — Edge/Chrome/Firefox only prove it via Integrated Windows Auth
    /// (Negotiate/NTLM) to the proxy, so the proxy is what makes this work.
    /// See README.md ("Windows auto-login") for the nginx recipe.
    pub trust_header: Option<HeaderName>,
    pub remote_admins: Vec<String>,
    pub remote_default_role: Role,
    /// ADMIN_USERNAME / ADMIN_PASSWORD (same names as the old Dioxus compose file).
    pub admin_override: Option<(String, String)>,
    /// Cache-busting token for /static URLs.
    pub version: String,
    /// TEST-ONLY: AD4_CLEANER_FAKE_WINRM=1 wires a fake WinRM
    /// executor into the DNS/DHCP Cleaner (canned PowerShell
    /// output) so the page flow can be tested end to end in
    /// headless Chromium with no Windows box. Never on in
    /// production: with it on, every step "succeeds" against
    /// invented data and step 3 "creates" nothing real.
    pub cleaner_fake_winrm: bool,
    /// v0.0.30 — log level for the `tracing` subscriber (main.rs
    /// `init_logging`). From RUST_LOG first, LOG_LEVEL as an
    /// alias, default "debug" (dev.sh and docker-compose.yml both
    /// export RUST_LOG=debug, so debug is what you get unless you
    /// override it: `RUST_LOG=info ./dev.sh`, or `RUST_LOG=info`
    /// in the compose environment). The value is an EnvFilter
    /// directive, so a plain level ("debug", "info", "warn") works
    /// and so does a per-module filter
    /// ("admindash4=debug,tower_http=warn").
    /// v0.0.31 item 4(d): a plain level now means "admindash4 at
    /// that level, noisy third-party crates at WARN" (main.rs
    /// `build_log_filter`) — `RUST_LOG=debug` keeps our own
    /// `[cleaner]`/`[http]` DEBUG lines and quiets winrm-rs /
    /// reqwest / hyper / html5ever. A value with `=` in it is
    /// used exactly as given: `RUST_LOG=admindash4=debug,
    /// winrm_rs=debug` is the escape hatch that re-enables the
    /// SOAP-level detail.
    pub log_level: String,
    /// v0.0.67 (item 1): AD4_MAIN_HOST — this deployment's main
    /// hostname (e.g. "admindash4"), for the home/brand link
    /// when a page is reached through a short hostname (cp /
    /// remoteshell). Overrides site.canonical_host, because the
    /// site setting syncs with the dataset while each copy's
    /// main hostname is its own. Unset in dev.sh: home is "/".
    /// v0.0.77 (Lock's model, stated plainly): the override is
    /// SUPERFICIAL — it changes only this copy's frontend
    /// appearance and is shown read-only on Manage. It is
    /// never written into the dataset, never synced, and
    /// saving the Manage form does not change it; the Manage
    /// field keeps holding the synced value.
    /// v0.0.78 (item 3): the appearance includes the visible
    /// site title — this copy's navbar brand, page <title>
    /// and footers show the env value (layout::
    /// display_site_title), while Manage keeps showing the
    /// synced Site title / Main hostname values.
    pub main_host: Option<String>,
    /// v0.0.69 (item 2), exclusive since v0.0.70:
    /// DEFAULT_SITE_BOARD — this deployment's default tree
    /// NAME (e.g. "OR" at Site #1, "SW" at Site #2).
    /// Per-deployment on purpose, like `main_host`: it lives
    /// in docker-compose.yml / the dev.sh environment, NOT
    /// in the dataset, so sync never carries it and synced
    /// copies can each default to their own site's tree.
    /// When it names an existing site tree, that tree is the
    /// ONLY one that starts open in the left navbar and the
    /// ONLY board on the home page. Unset, empty, or naming
    /// no existing tree = the Manage navbar settings, and
    /// only the Bookmarks board on the home page.
    /// Resolution is one place:
    /// `model::resolve_default_site_board`. Trimmed here so
    /// `DEFAULT_SITE_BOARD=" OR "` still matches the OR tree.
    pub default_site_board: Option<String>,
}

/// The log level, resolved exactly the way `Config::from_env`
/// resolves it — main.rs needs it BEFORE the Config exists (the
/// subscriber is initialised at the very start of main, so the
/// first log line already goes through it).
pub fn log_level_from_env() -> String {
    env(&["RUST_LOG", "LOG_LEVEL"]).unwrap_or_else(|| "debug".into())
}

fn env(names: &[&str]) -> Option<String> {
    names.iter().find_map(|n| std::env::var(n).ok()).filter(|v| !v.trim().is_empty())
}

impl Config {
    pub fn from_env() -> Self {
        let admin_override = match (
            env(&["ADMIN_USERNAME", "adminusername"]),
            env(&["ADMIN_PASSWORD", "adminpassword"]),
        ) {
            (Some(u), Some(p)) => Some((u, p)),
            _ => None,
        };
        Config {
            bind: env(&["BIND"]).unwrap_or_else(|| "0.0.0.0".into()),
            port: env(&["PORT"]).and_then(|p| p.parse().ok()).unwrap_or(8080),
            data_dir: env(&["DATA_DIR"]).unwrap_or_else(|| "./data".into()).into(),
            static_dir: env(&["STATIC_DIR"]).unwrap_or_else(|| "./static".into()).into(),
            dev: env(&["DEV"]).is_some_and(|v| v == "1" || v.eq_ignore_ascii_case("true")),
            trust_header: env(&["TRUST_REMOTE_USER_HEADER"]).and_then(|h| h.parse().ok()),
            remote_admins: env(&["REMOTE_ADMINS"])
                .map(|s| s.split(',').map(|x| x.trim().to_lowercase()).filter(|x| !x.is_empty()).collect())
                .unwrap_or_default(),
            remote_default_role: env(&["REMOTE_DEFAULT_ROLE"])
                .and_then(|r| Role::parse(&r))
                .unwrap_or(Role::User),
            admin_override,
            version: chrono::Utc::now().timestamp().to_string(),
            cleaner_fake_winrm: env(&["AD4_CLEANER_FAKE_WINRM"]).is_some_and(|v| v == "1"),
            log_level: log_level_from_env(),
            // Trimmed like DEFAULT_SITE_BOARD (v0.0.77: it was
            // the one env value that was not, so a stray space
            // in compose made it silently not-a-hostname).
            main_host: env(&["AD4_MAIN_HOST"]).map(|v| v.trim().to_string()),
            // env() already drops empty/whitespace-only values;
            // trim the surviving value (see the field comment).
            default_site_board: env(&["DEFAULT_SITE_BOARD"]).map(|v| v.trim().to_string()),
        }
    }
}








