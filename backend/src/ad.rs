

//! Active Directory settings page (`/admin/ad`, SPEC §9).
//!
//! Admin-only. Stores the domain name, the domain service-account
//! username + password, and an "Enabled" toggle in `data/admindash4.json`
//! (the `ad` section — `JsonStore<AdFile>`, a section view of the single
//! file opened in `main.rs`; the store field this module expects on
//! `AppState` is `ad`).
//!
//! HONEST SCOPE (stated on the page itself, not just here): this app
//! does NOT speak LDAP and does NOT "join" the domain. There is no
//! LDAP crate and no bind is attempted anywhere. The "Test connection"
//! button only proves the domain is reachable: a DNS lookup plus a
//! TCP connect to ports 389/636, done with `std::net`
//! (`ToSocketAddrs` + `TcpStream::connect_timeout`, ~3s) inside a
//! Tokio blocking task — no new dependencies. The supported AD path is
//! the one that already exists: the reverse proxy does Kerberos/SPNEGO
//! and passes the proven username in `TRUST_REMOTE_USER_HEADER`,
//! which the app already trusts (round 1). This page stores the domain
//! + service account for that proxy setup and for a future LDAP step.
//!
//! The password is stored in plain text in `data/admindash4.json` (the
//! `ad` section) — homelab rule, the same as the other credentials in the
//! single file. The page says so next to the field.
//!
//! SPEED: nothing here runs on the normal request path. The check
//! runs ONLY when an admin opens this page and clicks Test. The SSO
//! header check on every request is already just a header lookup (no
//! network, no delay) — this module adds no per-request AD work.
//!
//! There is no sidebar link to this page yet: the sidebar markup lives
//! in `layout.rs`, which is outside this worker's files. The route is
//! registered in `main.rs`; the integrator adds one line to `layout.rs`
//! (see the delivery report).
use std::{
    net::{TcpStream, ToSocketAddrs},
    time::Duration,
};

use axum::{
    Form, Router,
    extract::{Query, State},
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
};
use maud::{Markup, html};
use serde::{Deserialize, Serialize};

use crate::{
    AppState,
    auth::Viewer,
    error::AppError,
    layout::{self, Shell},
};

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct AdFile {
    #[serde(default)]
    pub schema_version: u32,
    #[serde(default)]
    pub domain: String,
    #[serde(default)]
    pub username: String,
    /// Service-account password, plain text (homelab rule — same as
    /// the other credential files). Never log it, never put it in a URL.
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub enabled: bool,
    /// v0.0.28: the DNS/DHCP Cleaner's AD-side switch. The cleaner
    /// page 404s unless BOTH this and the cleaner's own `enabled`
    /// flag (its Settings section) allow — see dnsdhcp/mod.rs
    /// `cleaner_gate`. Defaults ON (a missing field on an upgraded
    /// file must not suddenly hide a page that was visible), and
    /// the seed ships it on too; turn it off here to disable the
    /// cleaner without touching the apps row.
    #[serde(default = "default_true")]
    pub cleaner_enabled: bool,
    /// v0.0.29 §1 — the MASTER switch for the AD / DNS tools:
    /// `ad.ad_tools_enabled` in admindash4.json. Default OFF
    /// (a missing field loads as false — fail closed, so a
    /// hand-made file never exposes the AD pages by accident).
    /// OFF hides BOTH /admin/ad and /dns-dhcp-cleaner entirely,
    /// regardless of the apps row, `cleaner_enabled` or the
    /// cleaner's own `enabled` switch (gate precedence: master
    /// first, the other three gates only decide when it is ON —
    /// see dnsdhcp/mod.rs `page_gate` and ad.rs `page`). The
    /// switch lives on the Manage page (Site settings, "Active
    /// Directory / DNS tools") — it cannot live on /admin/ad
    /// itself, because that page is hidden while the flag is off.
    /// The v17->v18 schema step sets it from the cleaner's
    /// current state for existing installs (cleaner enabled ->
    /// master on); the fresh seed ships it OFF, so a new install
    /// hides both pages even for admins until an admin turns it
    /// on in Manage (or sets `"ad_tools_enabled": true` in the
    /// JSON and restarts).
    #[serde(default)]
    pub ad_tools_enabled: bool,
}

fn default_true() -> bool {
    true
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/admin/ad", get(page).post(save))
        .route("/admin/ad/test", post(test_connection))
}

fn require_admin(v: &Viewer) -> Result<(), AppError> {
    if v.is_admin() {
        Ok(())
    } else {
        Err(AppError::forbidden())
    }
}

#[derive(Deserialize, Default)]
struct SavedQuery {
    saved: Option<String>,
}

fn page_markup(st: &AppState, saved: bool) -> Markup {
    let file = st.ad.get();
    let trust_header = st
        .cfg
        .trust_header
        .as_ref()
        .map(|h| h.as_str().to_string())
        .unwrap_or_else(|| "X-Remote-User".to_string());
    html! {
        main.wide {
            div.panel-head {
                h1 { "Active Directory" }
                span.actions { a.btn.small href="/" { "← Home" } }
            }
            @if saved {
                p { strong { "Saved ✓" } " — the AD settings were written to data/admindash4.json." }
            }
            p.muted {
                "What this page is — and is not: this app does "
                strong { "not" }
                " speak LDAP and does "
                strong { "not" }
                " “join” the domain. There is no LDAP client here and no bind is ever attempted; "
                "the Test button below only checks that the domain name resolves and that TCP ports "
                "389/636 answer. The supported AD path is the one that already works: the reverse proxy "
                "in front of the app does Kerberos/SPNEGO and passes the proven Windows username in the "
                "trusted header, which the app already trusts. This page stores the domain and the "
                "service account for that proxy setup and for a future LDAP step."
            }
            form.stack method="post" action="/admin/ad" {
                label {
                    "Domain name"
                    input name="domain" maxlength="253" required value=(file.domain) placeholder="corp.local";
                }
                label {
                    "Domain service-account username"
                    input name="username" maxlength="200" value=(file.username) placeholder="svc-admindash4";
                }
                label {
                    "Service-account password"
                    input type="password" name="password" maxlength="500" autocomplete="new-password" value=(file.password);
                }
                p.muted {
                    "Stored in plain text in data/admindash4.json — homelab rule, the same as the other "
                    "credentials in the single file. Do not expose the data directory."
                }
                label {
                    input type="checkbox" name="enabled" checked[file.enabled];
                    " Enabled"
                }
                h2 { "DNS/DHCP Cleaner" }
                p.muted {
                    "The cleaner page (/dns-dhcp-cleaner) is reachable only when BOTH this box and the "
                    "cleaner's own “Enable cleaner” switch (its Settings section on the cleaner page) are on — "
                    "and the apps row in Manage (“Pages & sections”) must have at least one visibility box on. "
                    "Above all of those sits the master switch — “Active Directory / DNS tools” in Manage (Site "
                    "settings): when it is off, this page and the cleaner page are both hidden entirely, even for "
                    "admins, until an admin turns it back on in Manage. "
                    "Turning this box off here disables the cleaner even if its own switch is on; the page then "
                    "redirects home with a toast naming this AD setting as the blocker."
                }
                label {
                    input type="checkbox" name="cleaner_enabled" checked[file.cleaner_enabled];
                    " Enable DNS/DHCP Cleaner"
                }
                div.actions {
                    span.actions-right {
                        button.btn.primary type="submit" { "Save" }
                        // hx-params="domain": only the domain field is
                        // sent to the test endpoint (not the password).
                        button.btn type="button"
                            hx-post="/admin/ad/test" hx-params="domain"
                            hx-target="#ad-test-result" hx-swap="innerHTML" {
                            "Test connection"
                        }
                    }
                }
            }
            div id="ad-test-result" {}

            h2 { "Single sign-on via the reverse proxy (the supported AD path)" }
            p.muted {
                "Speed: nothing on this page runs on the normal request path. The connection test runs "
                "only when an admin opens this page and clicks Test connection. The SSO header check on "
                "every request is a single header lookup (no network, no delay)."
            }
            ol {
                li {
                    "Put a reverse proxy in front of the app that does Kerberos/SPNEGO (Integrated "
                    "Windows Auth) and passes the proven username in the trusted header:"
                    pre { code {
                        "# nginx (spnego-http-auth-nginx-module)\n"
                        "auth_gss on;\n"
                        "auth_gss_keytab /etc/krb5.keytab;\n"
                        "auth_gss_service_name HTTP/dashboard.corp.local;\n"
                        "auth_gss_allow_basic_fallback off;\n"
                        "proxy_set_header " (trust_header) " $remote_user;\n"
                        "proxy_pass http://127.0.0.1:8080;"
                    } }
                    pre { code {
                        "# Apache (mod_auth_gssapi)\n"
                        "AuthType GSSAPI\n"
                        "AuthName \"Dashboard login\"\n"
                        "GssapiCredStore keytab:/etc/httpd.keytab\n"
                        "Require valid-user\n"
                        "RequestHeader set " (trust_header) " %{REMOTE_USER}s"
                    } }
                }
                li {
                    "Tell the app to trust that header: set "
                    code { "TRUST_REMOTE_USER_HEADER=" (trust_header) }
                    " in the app's environment and restart it. (The header above is the one currently "
                    "configured on this server; if it is blank, the app trusts no header yet.)"
                }
                li {
                    "Add the dashboard hostname to the intranet / trusted sites in Edge, Chrome and "
                    "Firefox, so the browser offers the Windows credentials via Integrated Windows Auth "
                    "instead of prompting."
                }
                li {
                    "Add the test service account and a regular domain-joined Windows 10 user to "
                    code { "data/admindash4.json (domain_users)" }
                    " (usernames like "
                    code { "CORP\\alice" }
                    " — the app matches the bare username)."
                }
                li {
                    "Verify the header path with curl (replace the host): "
                    code { "curl -H \"" (trust_header) ": CORP\\alice\" http://<dashboard-host>/auth/whoami" }
                    " — expect "
                    code { "{\"logged_in\":true,\"username\":\"alice\",…}" }
                    "."
                }
                li {
                    "Open "
                    code { "/login" }
                    " through the proxy as the domain user — the page should say you are already logged "
                    "in via Windows auto-login."
                }
            }
            div.banner.error {
                strong { "Warning: " }
                "only enable the header when the app is reachable solely via that proxy. The header is "
                "trusted blindly: anyone who can reach the app directly and set the header can log in as "
                "any user. Do not expose the app directly to the network while TRUST_REMOTE_USER_HEADER is set."
            }
        }
    }
}

async fn page(State(st): State<AppState>, v: Viewer, Query(q): Query<SavedQuery>) -> Response {
    // v0.0.29 §1: the master flag hides this page ENTIRELY when
    // off — even for admins, and regardless of the switches below.
    // A denied viewer gets the §3 redirect home + toast (naming
    // the master switch as the blocker) instead of a bare 404;
    // anonymous viewers also get the login modal. The switch
    // itself lives on Manage (Site settings), not here — it cannot
    // live on a page it hides.
    if !st.ad.get().ad_tools_enabled {
        return crate::pages::hidden_app_redirect_why("ad-tools", &v, Some("master"));
    }
    if !v.logged_in() {
        return Redirect::to("/login?next=/admin/ad").into_response();
    }
    if !v.is_admin() {
        return AppError::forbidden().into_response();
    }
    layout::shell(
        &st,
        &v,
        Shell { title: "Active Directory", current: "/admin/ad", search_index: None, async_css: false, frame_page: false },
        page_markup(&st, q.saved.as_deref() == Some("1")),
    )
    .into_response()
}

#[derive(Deserialize)]
struct AdForm {
    domain: Option<String>,
    username: Option<String>,
    password: Option<String>,
    enabled: Option<String>,
    cleaner_enabled: Option<String>,
}

async fn save(State(st): State<AppState>, v: Viewer, Form(f): Form<AdForm>) -> Result<Response, AppError> {
    require_admin(&v)?;
    // v0.0.29 §1: with the master flag off this page is hidden,
    // so it cannot be saved from here either — the way back on is
    // the Manage switch. (A POST that arrives anyway — a stale
    // form, a replayed request — gets the same redirect + toast
    // as the GET, not a silent save.)
    if !st.ad.get().ad_tools_enabled {
        return Ok(crate::pages::hidden_app_redirect_why("ad-tools", &v, Some("master")));
    }
    let domain = f.domain.unwrap_or_default().trim().to_string();
    let username = f.username.unwrap_or_default().trim().to_string();
    let password = f.password.unwrap_or_default();
    let enabled = f.enabled.is_some();
    let cleaner_enabled = f.cleaner_enabled.is_some();
    // v0.0.40: undoable — stash the whole previous AD section
    // (kind "ad-config"); the redirect carries the token and the
    // landing page's initPendingUndos offers the Undo toast.
    let prev = st.ad.get().as_ref().clone();
    let token = crate::trash::stash(
        &st,
        "ad-config",
        "AD settings",
        serde_json::to_value(&prev)?,
        serde_json::json!({}),
    )?;
    st.ad.update(|file| {
        file.domain = domain;
        file.username = username;
        file.password = password;
        file.enabled = enabled;
        file.cleaner_enabled = cleaner_enabled;
        Ok(())
    })?;
    Ok(Redirect::to(&crate::trash::undo_redirect_with_action("/admin/ad?saved=1", &token, "AD settings", "edit")).into_response())
}

// ---------------------------------------------------------------------------
// connection test (DNS + TCP reachability only — NOT an LDAP bind)
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct TestForm {
    domain: Option<String>,
}

#[derive(Default)]
struct AdTest {
    dns_error: Option<String>,
    addrs: Vec<String>,
    port_389: Option<bool>,
    port_636: Option<bool>,
}

/// Blocking DNS + TCP check. `ToSocketAddrs` resolves the name; then
/// each port gets a ~3s connect attempt against the first few
/// addresses. Runs in `spawn_blocking` — never on the request path.
fn check_domain(domain: &str) -> AdTest {
    let mut out = AdTest::default();
    let addrs: Vec<std::net::SocketAddr> = match (domain, 389).to_socket_addrs() {
        Ok(it) => it.collect(),
        Err(e) => {
            out.dns_error = Some(e.to_string());
            return out;
        }
    };
    if addrs.is_empty() {
        out.dns_error = Some("DNS returned no addresses.".to_string());
        return out;
    }
    out.addrs = addrs.iter().take(4).map(|a| a.ip().to_string()).collect();
    for port in [389u16, 636] {
        let mut ok = false;
        for a in addrs.iter().take(3) {
            let target = std::net::SocketAddr::new(a.ip(), port);
            if TcpStream::connect_timeout(&target, Duration::from_secs(3)).is_ok() {
                ok = true;
                break;
            }
        }
        if port == 389 {
            out.port_389 = Some(ok);
        } else {
            out.port_636 = Some(ok);
        }
    }
    out
}

fn reach(ok: bool) -> Markup {
    if ok {
        html! { strong { "reachable" } }
    } else {
        html! { strong { "not reachable" } }
    }
}

async fn test_connection(
    State(_st): State<AppState>,
    v: Viewer,
    Form(f): Form<TestForm>,
) -> Result<Markup, AppError> {
    require_admin(&v)?;
    let domain = f.domain.unwrap_or_default().trim().to_string();
    if domain.is_empty() {
        return Ok(html! {
            div.banner.error { "Enter a domain name first, then click Test connection." }
        });
    }
    let outcome = tokio::task::spawn_blocking(move || check_domain(&domain))
        .await
        .map_err(|_| AppError::bad("The connection test was interrupted."))?;
    Ok(match outcome.dns_error {
        Some(e) => html! {
            div.banner.error {
                strong { "DNS lookup failed: " } (e)
                p { "Check the domain name, and that this server can resolve it." }
            }
        },
        None => html! {
            div.banner {
                p {
                    "DNS for the domain resolved to: "
                    @for (i, a) in outcome.addrs.iter().enumerate() {
                        @if i > 0 { ", " } code { (a) }
                    }
                }
                p { "Port 389 (LDAP): " (reach(outcome.port_389.unwrap_or(false))) " · Port 636 (LDAPS): " (reach(outcome.port_636.unwrap_or(false))) }
                p.muted {
                    "TCP reachability only — this proves the domain answers on those ports. It does not "
                    "bind to LDAP and does not prove the service account can log in."
                }
            }
        },
    })
}








