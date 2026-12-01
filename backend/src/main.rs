mod ad;
mod admin;
mod apps;
mod auth;
mod backup;
mod bookmarks;
mod config;
mod disk;
mod error;
mod events;
mod layout;
mod model;
mod pages;
mod panels;
mod prefs;
mod schema;
mod store;
mod trash;
mod uploads;

use anyhow::{Result, bail};
use axum::{
    Router,
    body::Body,
    http::{HeaderValue, Request, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Redirect, Response},
    routing::{get, post},
};
use std::sync::Arc;
use tower_http::{compression::CompressionLayer, services::{ServeDir, ServeFile}, set_header::SetResponseHeader};

use ad::AdFile;
use auth::{DomainUsersFile, Sessions, UsersFile};
use bookmarks::UserBookmarksFile;
use config::Config;
use layout::Assets;
use model::{AppEntry, BackupMeta, CopyPastaFile, DnsDhcpFile, KanbanFile, PostsFile, RemoteShellFile, SiteConfig, TreeFile, WidgetHistoryEntry, WidgetsFile};
use prefs::PrefsFile;
use store::{JsonFileStore, JsonStore};

#[derive(Clone)]
pub struct AppState {
    pub cfg: Arc<Config>,
    /// The single file (`data/admindash4.json`). Every section store
    /// below is a view onto this one store (see store.rs).
    pub data: Arc<JsonFileStore>,
    pub tree: Arc<JsonStore<TreeFile>>,
    pub site: Arc<JsonStore<SiteConfig>>,
    pub users: Arc<JsonStore<UsersFile>>,
    /// Hard-coded Windows/domain users (plain text, in the single file).
    pub domain: Arc<JsonStore<DomainUsersFile>>,
    /// Server-side per-user prefs.
    pub prefs: Arc<JsonStore<PrefsFile>>,
    pub posts: Arc<JsonStore<PostsFile>>,
    pub widgets: Arc<JsonStore<WidgetsFile>>,
    /// Kanban board.
    pub kanban: Arc<JsonStore<KanbanFile>>,
    /// Per-user bookmarks.
    pub bookmarks: Arc<JsonStore<UserBookmarksFile>>,
    /// Active Directory settings (admin-only page).
    pub ad: Arc<JsonStore<AdFile>>,
    /// v0.0.14: the Administrative tree (the second tree list;
    /// the old ButtonBoard data, converted by schema v8 -> v9).
    pub admin_tree: Arc<JsonStore<TreeFile>>,
    /// CopyPasta items.
    pub copypasta: Arc<JsonStore<CopyPastaFile>>,
    /// CopyPasta live-update hub (v0.0.6 §5): the tokio broadcast
    /// channel the SSE endpoint subscribes to; every CopyPasta
    /// mutation publishes here after its store write + backup.
    pub copypasta_events: Arc<events::CopyPastaEvents>,
    /// Widget launch + console history (v0.0.28: a section of
    /// the single JSON file, newest first, capped at 500 — the
    /// old separate `data/widget-history.json` is gone; see
    /// store.rs `import_legacy_widget_history` for the one-time
    /// import of that file, which is left in place untouched).
    pub widget_history: Arc<JsonStore<Vec<WidgetHistoryEntry>>>,
    /// Backup metadata (v0.0.28): what the last system snapshot
    /// was — NOT the manifest (that stays in the backup folder).
    pub backup_meta: Arc<JsonStore<BackupMeta>>,
    /// RemoteShell groups + job history.
    pub remoteshell: Arc<JsonStore<RemoteShellFile>>,
    /// DNS/DHCP Cleaner config + run history (v0.0.28, the
    /// `dns_dhcp` section of the single JSON file).
    pub dnsdhcp: Arc<JsonStore<DnsDhcpFile>>,
    pub sessions: Arc<Sessions>,
    pub assets: Arc<Assets>,
}

impl AppState {
    /// Opens the single data file (creating it from the seed on first
    /// run) and builds one section view per section. To add a new
    /// section: add a field to `AdmindashData` in store.rs, a line
    /// here, and (if it needs a page) a handler module.
    pub fn open(cfg: Config) -> Result<Self> {
        let d = cfg.data_dir.clone();
        let data = Arc::new(JsonFileStore::open(&d, include_str!("../seed/admindash4.json"))?);
        Ok(AppState {
            tree: Arc::new(JsonStore::section(data.clone(), "tree", |x| &x.tree, |x| &mut x.tree, model::normalize_tree)),
            site: Arc::new(JsonStore::section(data.clone(), "config", |x| &x.site, |x| &mut x.site, |_| false)),
            users: Arc::new(JsonStore::section(data.clone(), "users", |x| &x.users, |x| &mut x.users, |_| false)),
            domain: Arc::new(JsonStore::section(data.clone(), "domain-users", |x| &x.domain_users, |x| &mut x.domain_users, |_| false)),
            prefs: Arc::new(JsonStore::section(data.clone(), "user-prefs", |x| &x.user_prefs, |x| &mut x.user_prefs, |_| false)),
            posts: Arc::new(JsonStore::section(data.clone(), "posts", |x| &x.posts, |x| &mut x.posts, |_| false)),
            widgets: Arc::new(JsonStore::section(data.clone(), "widgets", |x| &x.widgets, |x| &mut x.widgets, |_| false)),
            kanban: Arc::new(JsonStore::section(data.clone(), "kanban", |x| &x.kanban, |x| &mut x.kanban, |_| false)),
            bookmarks: Arc::new(JsonStore::section(data.clone(), "admin-bookmarks", |x| &x.admin_bookmarks, |x| &mut x.admin_bookmarks, |_| false)),
            ad: Arc::new(JsonStore::section(data.clone(), "ad", |x| &x.ad, |x| &mut x.ad, |_| false)),
            admin_tree: Arc::new(JsonStore::section(data.clone(), "admin_tree", |x| &x.admin_tree, |x| &mut x.admin_tree, model::normalize_tree)),
            copypasta: Arc::new(JsonStore::section(data.clone(), "copypasta", |x| &x.copypasta, |x| &mut x.copypasta, |_| false)),
            copypasta_events: Arc::new(events::CopyPastaEvents::new()),
            widget_history: Arc::new(JsonStore::section(
                data.clone(),
                "widget_history",
                |x| &x.widget_history,
                |x| &mut x.widget_history,
                |h| {
                    let over = h.len() > crate::model::WIDGET_HISTORY_KEEP;
                    if over {
                        h.truncate(crate::model::WIDGET_HISTORY_KEEP);
                    }
                    over
                },
            )),
            backup_meta: Arc::new(JsonStore::section(
                data.clone(),
                "backup_meta",
                |x| &x.backup_meta,
                |x| &mut x.backup_meta,
                |_| false,
            )),
            remoteshell: Arc::new(JsonStore::section(data.clone(), "remoteshell", |x| &x.remoteshell, |x| &mut x.remoteshell, |_| false)),
            dnsdhcp: Arc::new(JsonStore::section(data.clone(), "dns_dhcp", |x| &x.dns_dhcp, |x| &mut x.dns_dhcp, |_| false)),
            sessions: Arc::new(Sessions::default()),
            assets: Arc::new(Assets::new(cfg.static_dir.clone(), cfg.dev)),
            data,
            cfg: Arc::new(cfg),
        })
    }

    /// An app's visibility row (v0.0.5 — see model.rs
    /// `AppVisibility`): the stored row when present, that id's
    /// shipped default when the registry has no row for it.
    pub fn app_visibility(&self, id: &str) -> model::AppVisibility {
        AppEntry::visibility(id, &self.data.get().apps)
    }

    /// Whether the app exists at all (v0.0.5): any visibility
    /// column on (`AppVisibility::any_on`). API endpoints use this
    /// — the v0.0.4 rule, where an API only checked the app was on
    /// at all. Page handlers do NOT use this: they gate on the
    /// viewer in front of them (`app_visibility(id).reachable_for`,
    /// `is_off`), so an app that is only on for logged-in users
    /// 404s for anonymous visitors by URL too.
    pub fn app_reachable(&self, id: &str) -> bool {
        self.app_visibility(id).any_on()
    }

    /// Nav rule (v0.0.5): this viewer sees the app's nav link.
    pub fn app_nav_visible(&self, id: &str, logged_in: bool) -> bool {
        self.app_visibility(id).navbar_visible(logged_in)
    }

    /// v0.0.29 §1 — the AD/DNS master flag (`ad.ad_tools_enabled`
    /// in admindash4.json, Manage → Site settings). OFF hides the
    /// AD settings page and the DNS/DHCP cleaner entirely, even
    /// for admins; ON lets their own gates decide as before.
    pub fn ad_tools_enabled(&self) -> bool {
        self.ad.get().ad_tools_enabled
    }
}

fn router(st: AppState) -> Router {
    let cache = if st.cfg.dev { "no-cache" } else { "public, max-age=31536000, immutable" };
    let static_svc = SetResponseHeader::overriding(
        ServeDir::new(&st.cfg.static_dir),
        header::CACHE_CONTROL,
        HeaderValue::from_static(cache),
    );
    let uploads_svc = SetResponseHeader::overriding(
        SetResponseHeader::overriding(
            ServeDir::new(st.cfg.data_dir.join("uploads")),
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ),
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=86400"),
    );

    Router::new()
        .route("/", get(pages::home))
        .route("/board", get(pages::board_page))
        .route("/widgets", get(pages::widgets_page))
        .route("/links", get(pages::links_page))
        .route("/buttonboard", get(apps::buttonboard::buttonboard_page))
        // v0.0.28: the full DNS/DHCP Cleaner — page + API in
        // apps/dnsdhcp (router there). The v0.0.27 stub page +
        // /api/check are gone.
        .merge(apps::dnsdhcp::router())
        // v0.0.23: Button Board extras — autosort toggle + Tag Editor.
        .route("/buttonboard/autosort", post(apps::buttonboard::buttonboard_autosort))
        .route("/buttonboard/tags", get(apps::buttonboard::buttonboard_tags))
        .route("/buttonboard/tags/rename", post(apps::buttonboard::buttonboard_tag_rename))
        .route("/buttonboard/tags/delete", post(apps::buttonboard::buttonboard_tag_delete))
        .route("/buttonboard/tags/add", post(apps::buttonboard::buttonboard_tag_add))
        .route("/help", get(pages::help))
        .route("/manage", get(|| async { axum::response::Redirect::to("/admin/tree") }))
        .route("/login", get(auth::login_page).post(auth::login_submit))
        .route("/logout", post(auth::logout))
        .route("/auth/whoami", get(auth::whoami))
        .route("/prefs/theme", post(auth::set_theme))
        .merge(prefs::router())
        .route("/healthz", get(|| async { "ok" }))
        // Browsers request /favicon.ico by default; the <link> in the
        // shell points at site.favicon_url (the generated PNG by
        // default, v0.0.34 — it used to point at the generated ICO,
        // which stayed a globe in Lock's Brave; the PNG at a new
        // URL bypasses his profile's stale mapping). Serve the
        // root path too so nothing 404s even with no <link> at all
        // (v3.6); the file is the same generated ICO build.mjs
        // copies into dist/ (BMP/DIB-encoded since v0.0.34).
        .route_service("/favicon.ico", ServeFile::new(st.cfg.static_dir.join("favicon.ico")))
        .merge(panels::router())
        .merge(apps::kanban::router())
        .merge(bookmarks::router())
        .merge(admin::router())
        .merge(ad::router())
        .merge(uploads::router())
        .merge(apps::copypasta::router())
        // v0.0.6 §5 — CopyPasta live updates (SSE): one broadcast
        // hub per server, served as text/event-stream; see events.rs.
        .route("/api/copypasta/events", get(events::copypasta_events))
        .route("/api/search-index", get(pages::search_index_json))
        // v0.0.30 §undo-delete — the one undo endpoint (see
        // trash.rs): POST /api/undo/{token} restores the item the
        // token was stashed for. No login: the token is the
        // permission, and it is one-shot + 5-minute expiry.
        .route("/api/undo/{token}", post(trash::undo))
        .merge(apps::remoteshell::router())
        .nest_service("/static", static_svc)
        .nest_service("/uploads", uploads_svc)
        // v0.0.36 §10 — the unknown-route fallback (Lock asked how
        // this is done in Axum): `Router::fallback` registers ONE
        // handler that runs only when NO route matched the path at
        // all. It must be added to the router AFTER all the real
        // routes above — a fallback is a catch-all, so anything
        // registered after it would never be reached; Axum matches
        // routes in registration order and the fallback is the
        // last resort. It answers 303 to `/` for page URLs (a
        // mistyped /somepagethatdoesntexist lands on home instead
        // of a dead 404 page), but /api/* keeps a real 404 — a
        // fetch client needs a status it can branch on, not a
        // redirect to an HTML page. /static/* and /uploads/* never
        // reach this handler at all: their nest_service matched
        // the prefix first and ServeDir answers its own 404.
        .fallback(unknown_route)
        .layer(CompressionLayer::new())
        // v0.0.30: request logging, outermost so it sees the final
        // status of every request (pages, API, /static, /uploads).
        .layer(middleware::from_fn(log_requests))
        .with_state(st)
}

/// v0.0.36 §10 — the fallback handler (see the `.fallback` call
/// in `router`): an unknown page URL redirects home (303, the same
/// status the hidden-app redirect uses, so a browser follows it as
/// a GET to `/`); an unknown API URL keeps a plain 404 with a
/// text body, so `fetch` callers can tell "no such endpoint" from
/// "here is the home page". The path check is a plain prefix
/// match on `/api` — no state is needed, so this handler takes
/// only the request.
async fn unknown_route(req: Request<Body>) -> Response {
    let path = req.uri().path().to_string();
    if path == "/api" || path.starts_with("/api/") {
        return (StatusCode::NOT_FOUND, "404 Not Found").into_response();
    }
    Redirect::to("/").into_response()
}

/// v0.0.30 — one DEBUG line per request: method + path + status +
/// duration. The path only, never the query string (it can carry
/// search text and `?next=` destinations — nothing secret, but
/// nothing worth logging either). Streaming responses (SSE) are
/// timed to the response head, not the last byte: the log says how
/// long the handler took to answer, not how long the client stayed
/// connected. No subscriber installed (tests) = no-op.
async fn log_requests(req: Request<Body>, next: Next) -> Response {
    let method = req.method().clone();
    let path = req.uri().path().to_string();
    let start = std::time::Instant::now();
    let resp = next.run(req).await;
    tracing::debug!("[http] {} {} -> {} in {:?}", method, path, resp.status(), start.elapsed());
    resp
}

async fn shutdown_signal() {
    let ctrl_c = async { let _ = tokio::signal::ctrl_c().await; };
    #[cfg(unix)]
    let term = async {
        if let Ok(mut s) = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            s.recv().await;
        }
    };
    #[cfg(not(unix))]
    let term = std::future::pending::<()>();
    tokio::select! { _ = ctrl_c => {}, _ = term => {} }
}

async fn serve() -> Result<()> {
    let cfg = Config::from_env();
    let addr = format!("{}:{}", cfg.bind, cfg.port);
    // v0.0.30: the boot line is a log line now (was println!), so
    // it carries a timestamp and goes through the same level
    // filter as everything else — and so the server's first lines
    // prove the config it actually started with (bind, port, data
    // dir, schema version, log level), not just that it started.
    tracing::info!(
        "[boot] admindash4 {} | bind {} | data: {} | static: {} | dev: {} | schema v{} | log level {} | sso header: {:?}",
        env!("EU_VERSION"),
        addr,
        cfg.data_dir.display(),
        cfg.static_dir.display(),
        cfg.dev,
        schema::current_version(schema::AD4_STEPS),
        cfg.log_level,
        cfg.trust_header
    );
    let st = AppState::open(cfg)?;
    let listener = tokio::net::TcpListener::bind(&addr).await?;
    tracing::info!("[boot] listening on http://{addr}");
    axum::serve(listener, router(st)).with_graceful_shutdown(shutdown_signal()).await?;
    tracing::info!("[boot] shutting down");
    Ok(())
}

/// `admindash4 check`: validate the single data file and print a summary.
fn check() -> Result<()> {
    let st = AppState::open(Config::from_env())?;
    let data = st.data.get();
    let ad = st.ad.get();
    println!(
        "OK: {} bookmarks-tree nodes, {} administrative-tree nodes, {} posts, {} widgets, {} users, {} domain users, {} pref records, {} kanban columns, {} user bookmarks, {} copypasta items, {} remoteshell groups, AD: {}",
        data.tree_node_count(),
        data.admin_tree_node_count(),
        st.posts.get().posts.len(),
        st.widgets.get().widgets.len(),
        st.users.get().users.len(),
        st.domain.get().domain_users.len(),
        st.prefs.get().prefs.len(),
        st.kanban.get().columns.len(),
        st.bookmarks.get().bookmarks.len(),
        st.copypasta.get().items.len(),
        st.remoteshell.get().groups.len(),
        if ad.domain.is_empty() {
            "not configured".to_string()
        } else {
            format!("{} ({})", ad.domain, if ad.enabled { "enabled" } else { "disabled" })
        }
    );
    Ok(())
}

/// Used by the Docker HEALTHCHECK (the image has no curl).
fn healthcheck() -> Result<()> {
    use std::io::{Read, Write};
    let port = std::env::var("PORT").ok().and_then(|p| p.parse::<u16>().ok()).unwrap_or(8080);
    let mut s = std::net::TcpStream::connect(("127.0.0.1", port))?;
    s.set_read_timeout(Some(std::time::Duration::from_secs(3)))?;
    s.write_all(b"GET /healthz HTTP/1.0\r\nHost: localhost\r\n\r\n")?;
    let mut buf = String::new();
    s.read_to_string(&mut buf)?;
    if buf.contains(" 200 ") { Ok(()) } else { bail!("unhealthy: {}", buf.lines().next().unwrap_or("")) }
}

/// v0.0.31 item 4(d) — the log filter for a plain level.
///
/// `RUST_LOG=debug` (the dev.sh + docker-compose default) used to
/// mean "everything at debug", so the winrm-rs crate's own DEBUG
/// lines — every SOAP request, every connection-pool event, the
/// base64-encoded commands — drowned the server's own `[cleaner]`
/// / `[remoteshell]` / `[http]` lines. The noisy targets are the
/// ones winrm-rs 1.4.1 actually logs through (`tracing`, target
/// `winrm_rs::...`: a debug instrument span per call plus
/// trace-level SOAP bodies) and the HTTP stack under it
/// (`reqwest`, `hyper`, `hyper_util` — the connection-pool
/// lines), plus `html5ever` (one page render emitted 26 of its
/// DEBUG lines — see RUNBOOK "Logging").
///
/// So a plain level now means "admindash4 at that level,
/// third-party crates at WARN": `RUST_LOG=debug` →
/// `admindash4=debug,winrm_rs=warn,reqwest=warn,hyper=warn,
/// hyper_util=warn,html5ever=warn`. A plain level quieter than
/// WARN (error/off) caps the third-party crates at that level
/// too — the filter never logs MORE than the level asked for.
///
/// ESCAPE HATCH: a value that already contains per-target
/// directives (`=`) is used exactly as given, so
/// `RUST_LOG=admindash4=debug,winrm_rs=debug` re-enables the
/// SOAP-level detail when Lock actually needs it, and
/// `RUST_LOG=admindash4=debug` is the old "just our code" filter.
/// An unparseable plain level is returned unchanged, so
/// `init_logging` falls back to the default with a warning, as
/// before.
fn build_log_filter(level: &str) -> String {
    const NOISY: [&str; 5] = ["winrm_rs", "reqwest", "hyper", "hyper_util", "html5ever"];
    let t = level.trim();
    if t.is_empty() {
        return build_log_filter("debug");
    }
    if t.eq_ignore_ascii_case("off") {
        return "off".to_string();
    }
    if t.contains('=') {
        return t.to_string();
    }
    let Ok(parsed) = t.parse::<tracing::Level>() else {
        return t.to_string();
    };
    // tracing::Level orders ERROR < WARN < INFO < DEBUG < TRACE
    // (least to most verbose): at WARN or below, the third-party
    // cap is the level itself; above WARN it is WARN.
    let third = if parsed <= tracing::Level::WARN { t.to_ascii_lowercase() } else { "warn".to_string() };
    let mut out = format!("admindash4={}", t.to_ascii_lowercase());
    for target in NOISY {
        out.push_str(&format!(",{target}={third}"));
    }
    out
}

/// v0.0.30 — install the one global `tracing` subscriber: a
/// human-readable fmt layer, one line per event, no module-path
/// target (every log line carries its own component tag instead:
/// `[boot]`, `[http]`, `[migrate]`, `[store]`, `[backup]`,
/// `[auth]`, `[cleaner]`). `level` is an EnvFilter directive —
/// a plain level ("debug") or a per-module filter
/// ("admindash4=debug,tower_http=warn"). An invalid directive
/// falls back to debug with a warning on stderr (there is no
/// logger yet to warn through — this is the one place that still
/// uses eprintln on purpose).
fn init_logging(level: &str) {
    use tracing_subscriber::{EnvFilter, fmt};
    let filter = EnvFilter::try_new(build_log_filter(level)).unwrap_or_else(|e| {
        eprintln!("warning: invalid RUST_LOG/LOG_LEVEL {level:?} ({e}) — falling back to debug");
        EnvFilter::new(build_log_filter("debug"))
    });
    fmt().with_env_filter(filter).with_target(false).init();
}

#[tokio::main]
async fn main() -> Result<()> {
    // v0.0.30: logging starts before anything else, so even the
    // first store open / migration step is logged. The level comes
    // from RUST_LOG (or LOG_LEVEL), default "debug" — see
    // config.rs `log_level_from_env`; dev.sh and docker-compose.yml
    // both export RUST_LOG=debug, so debug is the default unless
    // you override it.
    init_logging(&config::log_level_from_env());
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str).unwrap_or("serve") {
        "serve" => serve().await,
        "check" => check(),
        "healthcheck" => healthcheck(),
        other => {
            eprintln!("unknown command '{other}'. Commands: serve (default) | check | healthcheck");
            std::process::exit(2);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::sync::{Arc, Mutex};

    #[test]
    fn plain_debug_means_ours_debug_third_party_warn() {
        assert_eq!(
            build_log_filter("debug"),
            "admindash4=debug,winrm_rs=warn,reqwest=warn,hyper=warn,hyper_util=warn,html5ever=warn"
        );
        assert_eq!(
            build_log_filter("info"),
            "admindash4=info,winrm_rs=warn,reqwest=warn,hyper=warn,hyper_util=warn,html5ever=warn"
        );
        // A plain level quieter than WARN caps the third-party
        // crates at that level too — never more than asked for.
        assert_eq!(
            build_log_filter("error"),
            "admindash4=error,winrm_rs=error,reqwest=error,hyper=error,hyper_util=error,html5ever=error"
        );
        assert_eq!(build_log_filter("off"), "off");
        assert_eq!(build_log_filter(""), build_log_filter("debug"));
    }

    #[test]
    fn explicit_directives_pass_through_unchanged() {
        // The escape hatch: a value with `=` in it is the user's
        // filter, verbatim — this is how the SOAP-level detail
        // comes back.
        assert_eq!(
            build_log_filter("admindash4=debug,winrm_rs=debug"),
            "admindash4=debug,winrm_rs=debug"
        );
        assert_eq!(build_log_filter("admindash4=debug"), "admindash4=debug");
        // Garbage passes through unchanged so init_logging can
        // reject it and fall back with a warning, as before.
        assert_eq!(build_log_filter("bogus"), "bogus");
    }

    /// A writer that collects everything the fmt layer emits, so
    /// the filter can be tested by what it actually lets
    /// through — not just by the string it builds.
    #[derive(Clone)]
    struct VecWriter(Arc<Mutex<Vec<u8>>>);
    impl Write for VecWriter {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            self.0.lock().unwrap().extend_from_slice(buf);
            Ok(buf.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    fn capture_with_filter(filter: &str) -> String {
        let buf = Arc::new(Mutex::new(Vec::<u8>::new()));
        let writer = VecWriter(buf.clone());
        let subscriber = tracing_subscriber::fmt()
            .with_env_filter(tracing_subscriber::EnvFilter::try_new(filter).unwrap())
            .with_writer(move || writer.clone())
            .with_target(false)
            .finish();
        tracing::subscriber::with_default(subscriber, || {
            // The exact noise Lock pasted: winrm-rs DEBUG lines…
            tracing::debug!(target: "winrm_rs::client", "PSRP shell opened");
            tracing::debug!(target: "winrm_rs::credssp", "POST /wsman");
            tracing::debug!(target: "reqwest::connect", "connection pool event");
            // …and the useful lines they were drowning.
            tracing::debug!(target: "admindash4::apps::dnsdhcp", "[cleaner] fetch ok");
            tracing::debug!(target: "admindash4::apps::remoteshell", "[remoteshell] winrm call");
            // A winrm-rs WARN still gets through the default
            // filter — WARN is the cap, not a mute.
            tracing::warn!(target: "winrm_rs::client", "winrm warn stays");
        });
        String::from_utf8(buf.lock().unwrap().clone()).unwrap()
    }

    #[test]
    fn default_filter_drops_winrm_debug_and_keeps_ours() {
        let out = capture_with_filter(&build_log_filter("debug"));
        assert!(out.contains("[cleaner] fetch ok"), "our DEBUG must survive:\n{out}");
        assert!(out.contains("[remoteshell] winrm call"), "our DEBUG must survive:\n{out}");
        assert!(!out.contains("PSRP shell opened"), "winrm-rs DEBUG must be silenced:\n{out}");
        assert!(!out.contains("POST /wsman"), "winrm-rs DEBUG must be silenced:\n{out}");
        assert!(!out.contains("connection pool event"), "reqwest DEBUG must be silenced:\n{out}");
        assert!(out.contains("winrm warn stays"), "winrm-rs WARN must still get through:\n{out}");
    }

    #[test]
    fn escape_hatch_reenables_winrm_debug() {
        let out = capture_with_filter(&build_log_filter("admindash4=debug,winrm_rs=debug"));
        assert!(out.contains("PSRP shell opened"), "the escape hatch must re-enable winrm-rs DEBUG:\n{out}");
        assert!(out.contains("[cleaner] fetch ok"), "our DEBUG must survive the escape hatch too:\n{out}");
    }

    /// v0.0.36 §10 — the cleaner login redirect + the unknown-route
    /// fallback, against the REAL router (tower oneshot, no
    /// network). The state that reproduces Lock's report: master ON
    /// + the cleaner row ticked Homepage — before the fix the page
    /// served to anonymous visitors (the gate only asked the
    /// visibility row); now it 303s to the login flow. And a
    /// mistyped URL 303s home, while /api/* and /static/* keep
    /// their real 404s.
    #[tokio::test]
    async fn cleaner_requires_login_even_when_homepage_ticked_and_unknown_routes_redirect_home() {
        use axum::body::Body;
        use axum::http::{Request, StatusCode};
        use tower::ServiceExt;
        let dir = std::env::temp_dir().join(format!(
            "ad4-cleaner-login-test-{}",
            uuid::Uuid::new_v4().as_simple()
        ));
        let cfg = crate::config::Config {
            bind: "127.0.0.1".into(),
            port: 9999,
            data_dir: dir.clone(),
            static_dir: std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../frontend/dist"),
            dev: true,
            trust_header: None,
            remote_admins: vec![],
            remote_default_role: crate::auth::Role::User,
            admin_override: None,
            version: "test".into(),
            cleaner_fake_winrm: false,
            log_level: "test".into(),
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        // Lock's state: the AD/DNS master ON, and an admin who
        // ticked Homepage for the cleaner (the combination that
        // used to serve the page to anonymous visitors).
        st.ad.update(|ad| {
            ad.ad_tools_enabled = true;
            Ok(())
        })
        .expect("master on");
        st.data
            .update(|d| {
                if let Some(row) = d.apps.iter_mut().find(|a| a.id == "dns-dhcp-cleaner") {
                    row.visibility.homepage = true;
                }
                Ok(())
            })
            .expect("cleaner homepage ticked");
        let get_anon = |uri: &str| {
            Request::builder().uri(uri).body(Body::empty()).unwrap()
        };
        // 1. Anonymous, cleaner homepage-ticked: 303 to the login
        // flow (/?denied=…&reason=login), NOT the page.
        let res = crate::router(st.clone()).oneshot(get_anon("/dns-dhcp-cleaner")).await.unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER, "anon cleaner must redirect, not serve");
        assert_eq!(
            res.headers().get("location").and_then(|v| v.to_str().ok()),
            Some("/?denied=dns-dhcp-cleaner&reason=login"),
            "anon → login reason, no why (the master is on — the blocker is the login itself)"
        );
        // 2. A mistyped URL: 303 home.
        let res = crate::router(st.clone()).oneshot(get_anon("/somepagatdoesntexist")).await.unwrap();
        assert_eq!(res.status(), StatusCode::SEE_OTHER, "unknown page URL must redirect home");
        assert_eq!(
            res.headers().get("location").and_then(|v| v.to_str().ok()),
            Some("/"),
            "unknown route → /"
        );
        // 3. Unknown API: a real 404, not a redirect.
        let res = crate::router(st.clone()).oneshot(get_anon("/api/nonexistent")).await.unwrap();
        assert_eq!(res.status(), StatusCode::NOT_FOUND, "unknown /api/* keeps its 404");
        // 4. Unknown static asset: a real 404 from ServeDir.
        let res = crate::router(st.clone()).oneshot(get_anon("/static/nonexistent.svg")).await.unwrap();
        assert_eq!(res.status(), StatusCode::NOT_FOUND, "unknown /static/* keeps its 404");
        let _ = std::fs::remove_dir_all(&dir);
    }
}




