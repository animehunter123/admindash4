//! RemoteShell — run commands on homelab servers (admindash4 v0.0.2).
//!
//! Re-implemented from the old Flask API (`old/remoteshell/
//! remoteshell-api/app.py`) as Rust, with the same endpoints in
//! spirit and the same response shape (`{stdout, stderr, rc,
//! error_msg, details}` — the old `ApiResponse`).
//!
//! Transports (v0.0.2 — no more shelling out to `ssh` / `sshpass` /
//! `pwsh`, and NEVER a silent local fallback):
//!   bash            — runs locally via `bash -c <command>` ON THIS
//!                     CONTAINER, and only for a local target. See
//!                     `bash_guard` below: a remote target with
//!                     method=bash is refused before anything runs.
//!                     (v0.0.1 ran bash for ANY target, so `bash`
//!                     + target `zelda` + `hostname` returned the
//!                     container's own hostname with rc=0.)
//!   ssh-key         — `ssh2` (libssh2, vendored C library built by
//!                     libssh2-sys — no system libssh2, no `ssh`
//!                     binary needed): key auth, key from
//!                     `remoteshell.ssh_key_path` or
//!                     `data/ssh_keys/id_rsa`. Host keys are NOT
//!                     verified, matching the old Flask behaviour
//!                     (`StrictHostKeyChecking=no` / Paramiko
//!                     AutoAddPolicy) — homelab only.
//!   ssh-password    — same `ssh2` session, `userauth_password`.
//!                     No `sshpass` anywhere. The password comes
//!                     per request, is never stored, and is never
//!                     written to any log or to the job record.
//!   powershell-winrm — `winrm-rs` 1.4.1 (pinned to 1.x: 2.x changes
//!                     the defaults to HTTPS/5986): real WinRM over
//!                     HTTP port 5985, NTLMv2, `ssl=False` — the
//!                     pypsrp `Client(target, user, pass, ssl=False)`
//!                     equivalent. `powershell` (the v0.0.1 name) is
//!                     kept as an alias. There is NO `pwsh
//!                     Invoke-Command` path any more: the old code
//!                     shelled to pwsh on the container, which is
//!                     not WinRM at all and is not installed in the
//!                     image. A `DOMAIN\user` username is split into
//!                     domain + user for NTLM; a plain username lets
//!                     the server advertise its domain.
//!
//! `TIMEOUT_SEC` is 15, exactly like the Flask API: a run that
//! takes longer is killed/reported as a timeout. ssh2 is blocking,
//! so it runs in `tokio::task::spawn_blocking` with the session
//! timeout set to 15 s and an outer tokio timeout of 20 s (the
//! outer one only guards a wedged blocking thread; the inner one
//! reports first). WinRM uses `run_powershell_with_timeout(15s)`
//! for RemoteShell's own calls. The DNS/DHCP cleaner passes
//! longer per-call budgets through `run_winrm_with_timeout` /
//! `run_winrm_many_with_timeout` for its bulk work (see the
//! timeout audit in dnsdhcp/mod.rs) — those never change the
//! 15 s RemoteShell budget.
//!
//! Groups (`POST /api/remoteshell/run-group`) run every command in
//! a group sequentially. Consecutive commands that share one
//! connection (same ssh target + method + username, or same WinRM
//! target + username) share ONE ssh2 session / ONE WinRM shell —
//! the session/shell is opened once for the run of commands, not
//! once per command. Each command still gets its own 15 s budget
//! and its own output section.
//!
//! Scripts (`POST /api/remoteshell/run-script`) run one multi-line
//! script as a single session: ssh feeds it to `bash -s` on stdin,
//! WinRM runs it as one PowerShell script block, bash runs it with
//! `bash -c`.
//!
//! Job history: the last 50 runs live in the single JSON file
//! (`remoteshell.jobs`, newest first) — one record per command
//! (a group records one job per command, labelled
//! `group: <name> / <label>`). `details` is always
//! `{method, target}` — never the command's secrets, never a
//! password, only a key *path*.
//!
//! v0.0.3 — saved hosts, host groups and saved commands (see
//! `notes/REMOTESHELL-MODEL.md` for the full model):
//!   * `remoteshell.hosts` — a saved host is a name + hostname +
//!     method + username + #tags. NO password is ever stored: the
//!     host create/update request has no password field at all
//!     (by construction it cannot be saved), and the password is
//!     typed per run or a key is used instead.
//!   * `remoteshell.host_groups` — a named list of host ids; a run
//!     on a group runs the same command/script on every host in
//!     it (`POST /api/remoteshell/run-host-group`), one output
//!     section per host.
//!   * `remoteshell.saved_commands` — a saved command or
//!     multi-line script (label, method, text, `is_script`, tags,
//!     optional target host or host group). The page's mode switch
//!     (SSH username/password, default, vs PowerShell/WinRM) only
//!     changes which form fields are shown and which method is
//!     sent — it is a browser preference, kept in localStorage
//!     under `admindash4.remoteshell.mode`.
//!   * Lazy migration (`migrate_legacy_groups`): the old
//!     `remoteshell.groups` buttons (v0.0.2) become saved commands
//!     the first time the page loads — one SavedCommand per old
//!     RemoteCommand, tagged with the old group name, pointed at a
//!     saved host created from its target/method/username. The
//!     old `groups` data is kept as-is for backwards compat (the
//!     `run-group` endpoint still runs it); the migration only
//!     runs while `saved_commands` is empty, so it never runs twice.
use axum::{
    Json, Router,
    extract::{Path, State},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use maud::html;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    net::{TcpStream, ToSocketAddrs},
    path::PathBuf,
    process::Stdio,
    time::{Duration, Instant},
};
use tokio::{process::Command, task, time::timeout};

use crate::{AppState, auth::Viewer, error::AppError, layout::{self, Shell}, model::{RemoteCommand, RemoteGroup, RemoteHost, RemoteHostGroup, RemoteShellFile, SavedCommand, new_id, now_iso, parse_words}};

pub const TIMEOUT_SEC: u64 = 15;
const MAX_JOBS: usize = 50;
const SSH_PORT: u16 = 22;
/// Outer guard around a blocking ssh2 run: the session's own
/// 15 s timeout reports first; this only bounds a wedged thread.
const SSH_OUTER_TIMEOUT: Duration = Duration::from_secs(TIMEOUT_SEC + 5);

/// The bash-guard refusal (see `bash_guard`). Names the container
/// and the remote methods, so a user who hit it knows what to pick.
pub const BASH_REMOTE_MSG: &str = "bash runs on THIS container — choose ssh-key, ssh-password or powershell-winrm for a remote host";

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/remoteshell", get(page))
        .route("/api/remoteshell/execute", post(execute))
        .route("/api/remoteshell/run-group", post(run_group))
        .route("/api/remoteshell/run-script", post(run_script))
        .route("/api/remoteshell/run-host-group", post(run_host_group))
        .route("/api/remoteshell/jobs", get(jobs))
        // v0.0.3 CRUD (JSON in/out, like the run endpoints above —
        // CopyPasta's CRUD is Form+Redirect because its page posts
        // plain forms; RemoteShell's page uses fetch+JSON, so its
        // CRUD does too). Create = POST on the collection, update =
        // POST on /{id} and delete = POST on /{id}/delete, exactly
        // the shape copypasta.rs uses for its update/delete routes.
        // No main.rs change is needed: main.rs only merges this
        // router (`.merge(remoteshell::router())`).
        .route("/api/remoteshell/hosts", get(list_hosts).post(create_host))
        .route("/api/remoteshell/hosts/{id}", post(update_host))
        .route("/api/remoteshell/hosts/{id}/delete", post(delete_host))
        .route("/api/remoteshell/host-groups", get(list_host_groups).post(create_host_group))
        .route("/api/remoteshell/host-groups/{id}", post(update_host_group))
        .route("/api/remoteshell/host-groups/{id}/delete", post(delete_host_group))
        .route("/api/remoteshell/commands", get(list_commands).post(create_command))
        .route("/api/remoteshell/commands/{id}", post(update_command))
        .route("/api/remoteshell/commands/{id}/delete", post(delete_command))
}

/// v0.0.29 §3: a denied viewer no longer gets the bare 404s below
/// — visiting /remoteshell directly answers 303 home + a toast
/// (see pages::hidden_app_redirect). The v0.0.5 route rule is
/// unchanged: the page still serves only when `reachable_for`
/// allows it for this viewer.
async fn page(State(st): State<AppState>, v: Viewer) -> Response {
    let vis = st.app_visibility("remoteshell");
    if vis.is_off() || !vis.reachable_for(v.logged_in()) {
        return crate::pages::hidden_app_redirect("remoteshell", &v);
    }
    // First page load runs the lazy migration (old group buttons ->
    // saved commands); later loads are a no-op (see
    // `migrate_legacy_groups`).
    ensure_migrated(&st);
    let file = st.remoteshell.get();
    let ver = &st.cfg.version;
    // v0.0.4: the distinct #tags for the filter chips above each
    // list (sorted, de-duplicated — the chips are just buttons that
    // set the same filter the #tag search box in the subnavbar
    // sets, scoped to their own panel).
    let mut host_tags: Vec<String> = vec![];
    for h in &file.hosts {
        for t in &h.tags {
            if !host_tags.iter().any(|x| x == t) {
                host_tags.push(t.clone());
            }
        }
    }
    for g in &file.host_groups {
        for t in &g.tags {
            if !host_tags.iter().any(|x| x == t) {
                host_tags.push(t.clone());
            }
        }
    }
    host_tags.sort();
    let mut cmd_tags: Vec<String> = vec![];
    for c in &file.saved_commands {
        for t in &c.tags {
            if !cmd_tags.iter().any(|x| x == t) {
                cmd_tags.push(t.clone());
            }
        }
    }
    cmd_tags.sort();
    layout::shell(
        &st,
        &v,
        Shell { title: "RemoteShell", current: "/remoteshell", search_index: None, async_css: false },
        html! {
            main.wide {
                // Sticky subnavbar — v0.0.5: the sticky rules now
                // live in pages.css as .rs-subnav, the same values
                // as CopyPasta's .cp-subnav (sticky, just under
                // the sticky top bar, z 30); remoteshell.js
                // corrects `top` at runtime from the real
                // .topbar height, exactly like copypasta.ts
                // placeSubnav. The host picker moved out of here
                // into wizard Step 1 below; the subnav keeps the
                // mode switch, the #tag filter and the Run button,
                // so they stay reachable while scrolling.
                div.rs-subnav #rs-subnav {
                    // v0.0.23: .rs-subnav-group is flex NOWRAP (pages.css) —
                    // the old inline flex-wrap is what dropped the #tag
                    // filter onto a second row (Lock's photo).
                    div.rs-subnav-group {
                        h1 { "RemoteShell" }
                        // Mode switch: SSH (username/password, the
                        // default) or PowerShell (WinRM). It only
                        // changes which fields the run form shows
                        // and which method is sent — and it is
                        // remembered per browser in localStorage
                        // (key: admindash4.remoteshell.mode).
                        div.rs-mode role="group" aria-label="Connection mode" style="display: inline-flex; border: 1px solid var(--border); border-radius: 6px; overflow: hidden;" {
                            button.btn.small #rs-mode-ssh type="button" data-rs-mode="ssh" aria-pressed="true" title="SSH — username/password, or a key" { "SSH" }
                            button.btn.small #rs-mode-powershell type="button" data-rs-mode="powershell" aria-pressed="false" title="PowerShell over WinRM (port 5985, NTLM)" { "PowerShell" }
                        }
                        input #rs-tag-filter type="search" placeholder="Filter by #tag…" aria-label="Filter saved items by hashtag";
                    }
                    div.rs-subnav-group {
                        span.muted #rs-mode-hint { "SSH · username/password" }
                        button.btn.primary #rs-subnav-run type="button" { "▶ Run" }
                    }
                }
                @if !vis.navbar_anon && v.can_edit() {
                    div.banner { "RemoteShell is not shown in the navbar to visitors right now — only logged-in users see the link. Change it from “Pages & sections” on /admin/tree." }
                }
                // v0.0.5 — wizard at the top, collapsed sections
                // below. The first screen is just the wizard
                // (Where / What / Run) + Output: everything else —
                // Saved hosts, Commands & scripts, Job history —
                // lives in a <details> section further down, and
                // editing a host / group / command opens a modal
                // (a native <dialog>, the three dialogs at the end
                // of main) instead of a long inline form. The
                // transports, the bash guard, the run-group /
                // run-script endpoints, the saved hosts/commands
                // and the history are unchanged from v0.0.4; only
                // the grouping changed.
                p.muted {
                    "Three steps: " strong { "1. Where" } " — pick a saved host or host group, or type a one-off host; "
                    strong { "2. What" } " — pick a saved command or type one; "
                    strong { "3. Run" } " — and read the output per host. Every run is capped at " (TIMEOUT_SEC) " seconds "
                    "and kept in the job history (last " (MAX_JOBS) "). "
                    "bash runs on THIS container only — a remote target needs ssh-key, "
                    "ssh-password or powershell-winrm. Passwords are sent per request and never stored."
                }
                section.rs-wizard aria-label="Run a command" {
                    form #rs-custom class="stack" {
                        section.rs-step aria-label="Step 1: Where" {
                            h2 { "1. Where — pick a host" }
                            p.muted {
                                "Pick a saved host or a host group — the run repeats on every host in a group. "
                                "Or type a one-off host below: it is not saved, just this once. "
                                "The example hosts (linux-svr01, linux-svr02, windows-svr01, windows-svr02) are placeholders — "
                                "edit the hostname to point at your own server, they will not resolve as-is."
                            }
                            label { "Saved host or host group"
                                select #rs-host-picker aria-label="Host or host group to run on" {
                                    option value="" { "One-off host (type below — not saved, just this once)" }
                                    @for h in &file.hosts {
                                        option value=(format!("host:{}", h.id)) { (h.name) " — " (h.hostname) }
                                    }
                                    @if !file.host_groups.is_empty() {
                                        optgroup label="Host groups" {
                                            @for g in &file.host_groups {
                                                option value=(format!("group:{}", g.id)) { (g.name) " (" (g.host_ids.len()) " hosts)" }
                                            }
                                        }
                                    }
                                }
                            }
                            label { "One-off host"
                                // v0.0.31: NO `required` here, on
                                // purpose — the target is legitimately
                                // empty for a host-group run, and HTML
                                // `required` would stop the submit
                                // before the app's own validator ever
                                // saw it: clicking ▶ Run with an empty
                                // target showed only the browser's
                                // native bubble, never the app's
                                // "Pick a host (or a host group)…"
                                // message, and a group run could never
                                // start from the button at all. The
                                // shared validateRun() owns this check
                                // now (message in the output panel +
                                // focus on the field to fix).
                                input #rs-target type="text" name="target" placeholder="Target host (e.g. linux-svr01, or localhost for bash)" autofocus;
                            }
                            p.muted { "Not saved — just this once. Leave this empty when you picked a saved host or group above." }
                            div.row {
                                // v0.0.4 verified: ssh-password is the
                                // default method in EVERY method select
                                // on this page (this run form, the
                                // add-host form and the save-command
                                // form) — it is `selected` in all
                                // three, and the mode switch defaults
                                // to SSH (username/password) too.
                                label { "Method"
                                    select #rs-method name="method" {
                                        option value="bash" { "bash (local only)" }
                                        option value="ssh-key" { "ssh — key" }
                                        option value="ssh-password" selected { "ssh — password" }
                                        option value="powershell-winrm" { "powershell / WinRM (5985)" }
                                    }
                                }
                                label { "Username"
                                    input #rs-username type="text" name="username" placeholder="Username (ssh / powershell)";
                                }
                                label { "Password — typed per run, never stored"
                                    input #rs-password type="password" name="password" placeholder="Password (ssh-password / WinRM only)" autocomplete="off";
                                }
                            }
                            p.muted #rs-key-note hidden { "Key auth uses the server key (remoteshell.ssh_key_path, or data/ssh_keys/id_rsa) — no password needed." }
                        }
                        section.rs-step aria-label="Step 2: What" {
                            h2 { "2. What — pick a command or script" }
                            label { "Saved command"
                                select #rs-saved-picker {
                                    option value="" { "— Pick a saved command, or type a fresh one —" }
                                    @for c in &file.saved_commands {
                                        option value=(c.id) { (c.label) " · " (c.method) @if c.is_script { " · script" } }
                                    }
                                }
                            }
                            // The switch: one command, or a group of
                            // commands as a multi-line script (the
                            // old separate "Run script" form, now a
                            // toggle on this one form — same
                            // /api/remoteshell/run-script endpoint).
                            label.inline { input #rs-is-script type="checkbox"; " Run as a script (multi-line, one session)" }
                            label #rs-command-wrap { "Command"
                                // v0.0.31: NO `required` — same reason
                                // as #rs-target above: an empty
                                // command (or an empty script, when
                                // the toggle is on) must reach
                                // validateRun(), which refuses it with
                                // the app's own message instead of the
                                // browser's native bubble. The script
                                // box never carried `required`.
                                input #rs-command type="text" name="command" placeholder="Command to run";
                            }
                            label #rs-script-wrap hidden { "Script"
                                // v0.0.4: the script box is a
                                // highlighted editor — the same
                                // overlay trick as the widget
                                // workbench (a highlighted <pre>
                                // under a transparent <textarea>,
                                // wired by remoteshell.ts), with
                                // bash highlighting (comments, strings,
                                // commands). The submitted text is the
                                // textarea's text, unchanged.
                                div.rs-code-wrap {
                                    pre.rs-code-pre aria-hidden="true" { code {} }
                                    textarea #rs-script-text class="rs-code-input code-input" name="script" rows="6" placeholder="Multi-line script…" {}
                                }
                            }
                            // Filled by the Step 1 host picker so
                            // the job record knows which saved host /
                            // group the run used (RemoteJob.host/tags).
                            input #rs-run-host type="hidden" name="host" value="";
                            input #rs-run-group-id type="hidden" name="host_group" value="";
                        }
                        section.rs-step aria-label="Step 3: Run" {
                            h2 { "3. Run — and see the output per host" }
                            div.actions { span.actions-right { button.btn.primary.rs-run-big type="submit" { "▶ Run" } } }
                        }
                    }
                }
                        h2 { "Output" }
                        pre #rs-output { "Pick a host and a command — the output appears here." }
                        div.actions { span.actions-right {
                            button.btn #rs-save-output type="button" { "💾 Save this command / script" }
                        } }
                        p.muted { "Save stores the last run's command (or script) in the Saved commands list, so you can load it again later." }
                // v0.0.5 — collapsed sections (<details>, not
                // tabs: no JavaScript to open/close, each section
                // opens independently of the others, and the #tag
                // filter / chips open the section they match in —
                // see remoteshell.ts). The first screen stays
                // wizard + output only.
                details.rs-details #rs-details-hosts {
                    summary { "Saved hosts" span.muted { " — hosts & host groups (click to open)" } }
                    section.rs-panel aria-label="Hosts" {
                            div.rs-panel-head {
                                h2 { "Hosts" }
                                button.btn.small.primary #rs-add-host-btn type="button" { "＋ Add host" }
                                button.btn.small #rs-add-group-btn type="button" { "＋ Add group" }
                            }
                            p.muted { "A saved host keeps only name, hostname, method, username and #tags. The password is typed per run (or a key is used) — it is never stored." }
                            @if !host_tags.is_empty() {
                                div.rs-chips role="group" aria-label="Filter hosts by hashtag" {
                                    button.rs-chip type="button" data-rs-chip-panel="hosts" data-rs-chip-tag="" aria-pressed="true" { "All" }
                                    @for t in &host_tags {
                                        button.rs-chip type="button" data-rs-chip-panel="hosts" data-rs-chip-tag=(t) { "#" (t) }
                                    }
                                }
                            }
                            div #rs-host-list class="stack" {
                            @for h in &file.hosts {
                                div.rs-item data-rs-tags=(h.tags.join(" ")) style="border: 1px solid var(--border); border-radius: 8px; padding: .6rem .8rem;" {
                                    div.row { strong { (h.name) } " " span.muted { (h.hostname) " · " (h.method) @if !h.username.is_empty() { " · " (h.username) } } }
                                    @if !h.tags.is_empty() { p.muted { @for t in &h.tags { "#" (t) " " } } }
                                    div.actions { span.actions-right {
                                        button.btn.small type="button" data-rs-edit-host=(h.id) data-rs-host-name=(h.name) data-rs-host-hostname=(h.hostname) data-rs-host-method=(h.method) data-rs-host-username=(h.username) data-rs-host-tags=(h.tags.join(" ")) { "Edit" }
                                        button.btn.small.danger type="button" data-rs-delete-host=(h.id) data-rs-delete-label=(h.name) { "Delete" }
                                    } }
                                }
                            }
                            @if file.hosts.is_empty() { p.muted { "No saved hosts yet — use “＋ Add host” above." } }
                        }
                        h2 { "Host groups" }
                        p.muted { "A run on a group runs the same command on every host in it, with one output section per host." }
                        div #rs-host-group-list class="stack" {
                            @for g in &file.host_groups {
                                div.rs-item data-rs-tags=(g.tags.join(" ")) style="border: 1px solid var(--border); border-radius: 8px; padding: .6rem .8rem;" {
                                    div.row { strong { (g.name) } " " span.muted { "(" (g.host_ids.len()) " hosts)" } }
                                    p.muted {
                                        @for hid in &g.host_ids {
                                            @if let Some(h) = file.hosts.iter().find(|x| x.id == *hid) { (h.name) " " }
                                        }
                                    }
                                    @if !g.tags.is_empty() { p.muted { @for t in &g.tags { "#" (t) " " } } }
                                    div.actions { span.actions-right {
                                        button.btn.small type="button" data-rs-edit-group=(g.id) data-rs-group-name=(g.name) data-rs-group-hosts=(g.host_ids.join(" ")) data-rs-group-tags=(g.tags.join(" ")) { "Edit" }
                                        button.btn.small.danger type="button" data-rs-delete-group=(g.id) data-rs-delete-label=(g.name) { "Delete" }
                                    } }
                                }
                            }
                            @if file.host_groups.is_empty() { p.muted { "No host groups yet — use “＋ Add group” above." } }
                        }
                        }
                    }
                    details.rs-details #rs-details-commands {
                        summary { "Commands & scripts" span.muted { " — saved commands & scripts (click to open)" } }
                        section.rs-panel aria-label="Commands and scripts" {
                            div.rs-panel-head {
                                h2 { "Commands & scripts" }
                                button.btn.small.primary #rs-add-cmd-btn type="button" { "＋ Save command" }
                            }
                            @if !file.groups.is_empty() {
                                p.muted { "The old group buttons (" @for g in &file.groups { (g.name) " " } ") were migrated into this list on first load — one saved command per old button, tagged with its old group name. The old groups are still in the file for backwards compat." }
                            }
                            @if !cmd_tags.is_empty() {
                                div.rs-chips role="group" aria-label="Filter commands by hashtag" {
                                    button.rs-chip type="button" data-rs-chip-panel="commands" data-rs-chip-tag="" aria-pressed="true" { "All" }
                                    @for t in &cmd_tags {
                                        button.rs-chip type="button" data-rs-chip-panel="commands" data-rs-chip-tag=(t) { "#" (t) }
                                    }
                                }
                            }
                            div #rs-cmd-list class="stack" {
                            @for c in &file.saved_commands {
                                @let preview = c.command.lines().next().unwrap_or("");
                                div.rs-item data-rs-tags=(c.tags.join(" ")) style="border: 1px solid var(--border); border-radius: 8px; padding: .6rem .8rem;" {
                                    // v0.0.33 — the space between the label and the
                                    // method span is a literal " " text node: Maud
                                    // emits NO whitespace between sibling
                                    // elements, so without it the row read
                                    // "lsssh-key · command" (the label ran
                                    // straight into the method). The same
                                    // missing space lived on the host and
                                    // host-group rows above — fixed there too.
                                    // (A CSS margin was NOT used: it would
                                    // have moved every .row on the page.)
                                    div.row { strong { (c.label) } " " span.muted { (c.method) @if c.is_script { " · script" } @else { " · command" } } }
                                    p { code { (preview) } @if c.command.lines().count() > 1 { span.muted { " (+" (c.command.lines().count() - 1) " more lines)" } } }
                                    @if !c.tags.is_empty() { p.muted { @for t in &c.tags { "#" (t) " " } } }
                                    @if !c.target_host.is_empty() { p.muted { "Host: " @if let Some(h) = file.hosts.iter().find(|x| x.id == c.target_host) { (h.name) } @else { (c.target_host) } } }
                                    @if !c.target_group.is_empty() { p.muted { "Group: " @if let Some(g) = file.host_groups.iter().find(|x| x.id == c.target_group) { (g.name) } @else { (c.target_group) } } }
                                    div.actions { span.actions-right {
                                        button.btn.small type="button" data-rs-load-cmd=(c.id) { "Load" }
                                        button.btn.small type="button" data-rs-run-cmd=(c.id) { "▶ Run" }
                                        button.btn.small type="button" data-rs-edit-cmd=(c.id) { "Edit" }
                                        button.btn.small.danger type="button" data-rs-delete-cmd=(c.id) data-rs-delete-label=(c.label) { "Delete" }
                                    } }
                                }
                            }
                            @if file.saved_commands.is_empty() { p.muted { "No saved commands yet — run something, then press “Save this command / script”, or use “＋ Save command” above." } }
                        }
                    }
                }
                details.rs-details #rs-details-jobs {
                    summary { "Job history" span.muted { " — recent runs, newest first (click to open)" } }
                    div #rs-jobs {
                        @for j in file.jobs.iter().take(10) {
                            p.muted { (j.started_at) " · " (j.method) " " (j.target) " · rc=" (j.rc) " · " (j.label)
                                @if !j.host.is_empty() { " · host=" (j.host) }
                                @if !j.tags.is_empty() { " · " @for t in &j.tags { "#" (t) " " } }
                            }
                        }
                        @if file.jobs.is_empty() { p.muted { "No runs yet." } }
                    }
                }
                // v0.0.5 — the three manage forms live in native
                // <dialog>s now, not inline: Edit / Add opens the
                // modal instead of scrolling to a long form. A
                // <dialog> with an h2.modal-title gets the shared
                // behaviour from app.ts for free (delegated drag
                // by the title, double-click maximise, the lazy
                // resize grip, native Esc closing the topmost) —
                // no second modal system, no app.ts change. The
                // ✕ (data-rs-close-dialog) and a backdrop click
                // close them; remoteshell.ts wires both.
                dialog.rs-dialog #rs-host-dialog {
                    button.modal-x type="button" data-rs-close-dialog="rs-host-dialog" aria-label="Close" { "✕" }
                    h2.modal-title { "Host" }
                    p.error #rs-host-error hidden {}
                    form #rs-host-form class="stack" {
                        input #rs-host-id type="hidden" value="";
                        label { "Name" input #rs-host-name type="text" placeholder="e.g. zelda" autofocus required; }
                        label { "Hostname" input #rs-host-hostname type="text" placeholder="linux-svr01 or 192.168.1.10" required; }
                        div.row {
                            label { "Method"
                                select #rs-host-method {
                                    option value="ssh-key" { "ssh — key" }
                                    option value="ssh-password" selected { "ssh — password" }
                                    option value="powershell-winrm" { "powershell / WinRM (5985)" }
                                    option value="bash" { "bash (local only)" }
                                }
                            }
                            label { "Username" input #rs-host-username type="text" placeholder="operator"; }
                        }
                        label { "Password (optional — NEVER stored)"
                            // No `name` attribute on purpose: this
                            // field is never submitted to the
                            // server. remoteshell.js copies it
                            // into the run form's password box so
                            // you can type credentials once and
                            // run straight away; the create/update
                            // request carries no password at all.
                            input #rs-host-password type="password" placeholder="Only used for the next run — never saved" autocomplete="off";
                        }
                        label { "#tags (space or comma separated)" input #rs-host-tags type="text" placeholder="#nas #linux"; }
                        div.actions { span.actions-right {
                            button.btn.small #rs-host-cancel type="button" hidden { "Cancel edit" }
                            button.btn.primary type="submit" { "Save host" }
                        } }
                    }
                }
                dialog.rs-dialog #rs-host-group-dialog {
                    button.modal-x type="button" data-rs-close-dialog="rs-host-group-dialog" aria-label="Close" { "✕" }
                    h2.modal-title { "Host group" }
                    p.error #rs-host-group-error hidden {}
                    form #rs-host-group-form class="stack" {
                        input #rs-host-group-id type="hidden" value="";
                        label { "Name" input #rs-host-group-name type="text" placeholder="e.g. All Linux boxes" autofocus required; }
                        fieldset style="border: 1px solid var(--border); border-radius: 8px; padding: .6rem .8rem;" {
                            legend { "Hosts in this group" }
                            @for h in &file.hosts {
                                label.inline { input type="checkbox" name="host_ids" value=(h.id); (h.name) " (" (h.hostname) ")" }
                            }
                            @if file.hosts.is_empty() { p.muted { "Save a host first." } }
                        }
                        label { "#tags (space or comma separated)" input #rs-host-group-tags type="text" placeholder="#prod"; }
                        div.actions { span.actions-right {
                            button.btn.small #rs-host-group-cancel type="button" hidden { "Cancel edit" }
                            button.btn.primary type="submit" { "Save group" }
                        } }
                    }
                }
                dialog.rs-dialog #rs-cmd-dialog {
                    button.modal-x type="button" data-rs-close-dialog="rs-cmd-dialog" aria-label="Close" { "✕" }
                    h2.modal-title { "Command / script" }
                    p.error #rs-cmd-error hidden {}
                    form #rs-cmd-form class="stack" {
                        input #rs-cmd-id type="hidden" value="";
                        label { "Label" input #rs-cmd-label type="text" placeholder="e.g. Check disk space" autofocus required; }
                        div.row {
                            label { "Method"
                                select #rs-cmd-method {
                                    option value="bash" { "bash (local only)" }
                                    option value="ssh-key" { "ssh — key" }
                                    option value="ssh-password" selected { "ssh — password" }
                                    option value="powershell-winrm" { "powershell / WinRM (5985)" }
                                }
                            }
                            label.inline { input #rs-cmd-is-script type="checkbox"; " Multi-line script" }
                        }
                        label { "Command / script"
                            // v0.0.4: highlighted like the run
                            // form's script box (same overlay,
                            // same bash highlighting).
                            div.rs-code-wrap {
                                pre.rs-code-pre aria-hidden="true" { code {} }
                                textarea #rs-cmd-text class="rs-code-input code-input" rows="4" placeholder="hostname; df -h" required {}
                            }
                        }
                        div.row {
                            label { "Run on host (optional)"
                                select #rs-cmd-host {
                                    option value="" { "— no fixed host —" }
                                    @for h in &file.hosts {
                                        option value=(h.id) { (h.name) " — " (h.hostname) }
                                    }
                                }
                            }
                            label { "…or host group (optional)"
                                select #rs-cmd-group {
                                    option value="" { "— no fixed group —" }
                                    @for g in &file.host_groups {
                                        option value=(g.id) { (g.name) }
                                    }
                                }
                            }
                        }
                        label { "#tags (space or comma separated)" input #rs-cmd-tags type="text" placeholder="#daily #disk"; }
                        div.actions { span.actions-right {
                            button.btn.small #rs-cmd-cancel type="button" hidden { "Cancel edit" }
                            button.btn.primary type="submit" { "Save command" }
                        } }
                    }
                }
            }
            link rel="stylesheet" href=(format!("/static/pages.css?v={ver}"));
            script src=(format!("/static/remoteshell.js?v={ver}")) defer {};
        },
    )
    .into_response()
}

#[derive(Deserialize)]
pub struct ExecuteReq {
    #[serde(default)]
    pub label: String,
    pub target: String,
    pub method: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    pub command: String,
    /// v0.0.3: id of the saved host this run is on ("" for a
    /// one-off target) — recorded on the job, never a secret.
    #[serde(default)]
    pub host: String,
    /// v0.0.3: tags copied from the saved host / saved command.
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Serialize)]
pub struct ExecuteResp {
    pub stdout: String,
    pub stderr: String,
    pub rc: i32,
    pub error_msg: String,
    pub details: Value,
}

#[derive(Deserialize)]
pub struct RunGroupReq {
    pub group: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
}

#[derive(Deserialize)]
pub struct RunScriptReq {
    pub target: String,
    pub method: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    pub script: String,
    /// v0.0.3: same as ExecuteReq.host/tags — which saved host
    /// (or group, as tags) this script ran on.
    #[serde(default)]
    pub host: String,
    #[serde(default)]
    pub tags: Vec<String>,
}

#[derive(Serialize)]
pub struct CommandResult {
    pub label: String,
    pub target: String,
    pub method: String,
    pub command: String,
    pub stdout: String,
    pub stderr: String,
    pub rc: i32,
    pub error_msg: String,
}

#[derive(Serialize)]
pub struct RunGroupResp {
    pub group: String,
    pub results: Vec<CommandResult>,
    pub rc: i32,
    pub error_msg: String,
}

/// Canonical method name. "powershell" is the v0.0.1 name and stays
/// as an alias for "powershell-winrm"; "winrm" maps there too.
pub fn normalize_method(m: &str) -> String {
    match m.trim().to_lowercase().as_str() {
        "powershell" | "winrm" | "powershell-winrm" => "powershell-winrm".to_string(),
        other => other.to_string(),
    }
}

/// This container's own hostname: $HOSTNAME (set by Docker) or
/// /proc/sys/kernel/hostname. Used by the bash guard so `bash` on
/// the container's own hostname is still local.
pub fn local_hostname() -> String {
    std::env::var("HOSTNAME")
        .ok()
        .filter(|h| !h.trim().is_empty())
        .or_else(|| {
            std::fs::read_to_string("/proc/sys/kernel/hostname")
                .ok()
                .map(|s| s.trim().to_string())
        })
        .unwrap_or_default()
}

/// Is `target` this machine? localhost / 127.0.0.1 / ::1 / the
/// container's own hostname, with an optional `:port` stripped
/// (careful: `::1` itself contains colons, so a trailing `:digits`
/// is only stripped when the part before it does not end in `:`).
pub fn is_local_target(target: &str) -> bool {
    let t = target.trim().to_lowercase();
    if t == "::1" {
        return true;
    }
    let host = match t.rsplit_once(':') {
        Some((h, p))
            if !p.is_empty()
                && p.chars().all(|c| c.is_ascii_digit())
                && !h.is_empty()
                && !h.ends_with(':') =>
        {
            h
        }
        _ => t.as_str(),
    };
    matches!(host, "localhost" | "localhost.localdomain" | "127.0.0.1")
        || host == local_hostname().to_lowercase()
}

/// The v0.0.1 bug fix: `bash` runs ON THIS CONTAINER. A remote
/// target with method=bash is refused before anything runs —
/// never silently executed locally and returned as if it came
/// from the remote host. Returns the refusal message, or None
/// when the run may proceed.
pub fn bash_guard(method: &str, target: &str) -> Option<&'static str> {
    if method == "bash" && !is_local_target(target) {
        Some(BASH_REMOTE_MSG)
    } else {
        None
    }
}

fn err_resp(method: &str, target: &str, msg: String) -> ExecuteResp {
    ExecuteResp {
        stdout: String::new(),
        stderr: String::new(),
        rc: -1,
        error_msg: msg,
        details: json!({"method": method, "target": target}),
    }
}

async fn run_timed(mut cmd: Command) -> (String, String, i32, String) {
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped()).stdin(Stdio::null());
    cmd.kill_on_drop(true);
    let child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => return (String::new(), String::new(), -1, format!("could not start command: {e}")),
    };
    let mut handle = tokio::spawn(async move { child.wait_with_output().await });
    match timeout(Duration::from_secs(TIMEOUT_SEC), &mut handle).await {
        Ok(Ok(Ok(out))) => (
            String::from_utf8_lossy(&out.stdout).into_owned(),
            String::from_utf8_lossy(&out.stderr).into_owned(),
            out.status.code().unwrap_or(-1),
            String::new(),
        ),
        Ok(Ok(Err(e))) => (String::new(), String::new(), -1, format!("command failed: {e}")),
        Ok(Err(e)) => (String::new(), String::new(), -1, format!("command task failed: {e}")),
        Err(_) => {
            // Aborting drops the task's Child; kill_on_drop(true)
            // above makes that kill the process.
            handle.abort();
            (String::new(), String::new(), -1, format!("command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed"))
        }
    }
}

fn ssh_key_path(st: &AppState) -> Option<PathBuf> {
    if let Some(p) = &st.remoteshell.get().ssh_key_path {
        let pb = PathBuf::from(p);
        if pb.exists() {
            return Some(pb);
        }
    }
    let def = st.cfg.data_dir.join("ssh_keys").join("id_rsa");
    if def.exists() { Some(def) } else { None }
}

// ---------------------------------------------------------------------------
// ssh2 (blocking — always called inside spawn_blocking)
// ---------------------------------------------------------------------------

/// Everything one SSH connection needs. The password is held only
/// for the duration of the run (never stored, never logged).
#[derive(Clone)]
struct SshCreds {
    target: String,
    username: String,
    /// None = key auth; Some = password auth.
    password: Option<String>,
    key_path: Option<PathBuf>,
}

fn ssh_connect(creds: &SshCreds) -> Result<ssh2::Session, String> {
    // A target may carry a port ("host:2222"); otherwise 22.
    // (Same `:digits` rule as is_local_target, so "::1" is not
    // split into a bogus host/port pair.)
    let (host, port) = match creds.target.rsplit_once(':') {
        Some((h, p))
            if !p.is_empty()
                && p.chars().all(|c| c.is_ascii_digit())
                && !h.is_empty()
                && !h.ends_with(':') =>
        {
            (h, p.parse::<u16>().unwrap_or(SSH_PORT))
        }
        _ => (creds.target.as_str(), SSH_PORT),
    };
    let addr = format!("{host}:{port}");
    let sock_addr = addr
        .to_socket_addrs()
        .map_err(|e| format!("could not resolve {}: {e}", creds.target))?
        .next()
        .ok_or_else(|| format!("could not resolve {}", creds.target))?;
    let tcp = TcpStream::connect_timeout(&sock_addr, Duration::from_secs(10))
        .map_err(|e| format!("could not connect to {host}:{port}: {e}"))?;
    tcp.set_read_timeout(Some(Duration::from_secs(TIMEOUT_SEC)))
        .map_err(|e| format!("could not set SSH read timeout: {e}"))?;
    tcp.set_write_timeout(Some(Duration::from_secs(TIMEOUT_SEC)))
        .map_err(|e| format!("could not set SSH write timeout: {e}"))?;
    let mut sess = ssh2::Session::new().map_err(|e| format!("could not create SSH session: {e}"))?;
    sess.set_tcp_stream(tcp);
    sess.set_timeout((TIMEOUT_SEC * 1000) as u32);
    sess.handshake()
        .map_err(|e| format!("SSH handshake with {} failed: {e}", creds.target))?;
    match (&creds.password, &creds.key_path) {
        (Some(pw), _) => {
            sess.userauth_password(&creds.username, pw)
                .map_err(|e| format!("SSH password authentication failed for {}@{}: {e}", creds.username, creds.target))?;
        }
        (None, Some(key)) => {
            // A sibling `<key>.pub` is offered when present; ssh2
            // also derives it from the private key when absent.
            let pubkey = {
                let p = key.with_extension("pub");
                if p.exists() { Some(p) } else { None }
            };
            sess.userauth_pubkey_file(&creds.username, pubkey.as_deref(), key, None)
                .map_err(|e| format!("SSH key authentication failed for {}@{}: {e}", creds.username, creds.target))?;
        }
        (None, None) => {
            return Err("no SSH key found: set remoteshell.ssh_key_path in data/admindash4.json or place a key at data/ssh_keys/id_rsa".to_string());
        }
    }
    if !sess.authenticated() {
        return Err(format!("SSH authentication failed for {}@{}", creds.username, creds.target));
    }
    Ok(sess)
}

/// Read a finished channel to the end: stdout, stderr, exit code.
/// A read that runs past TIMEOUT_SEC (the session timeout fires
/// first) is reported as a timeout, not as the remote rc.
fn ssh_drain(channel: &mut ssh2::Channel, started: Instant) -> (String, String, i32, String) {
    let mut stdout = String::new();
    let mut stderr = String::new();
    if let Err(e) = channel.read_to_string(&mut stdout) {
        return (stdout, stderr, -1, ssh_timeout_or(e, started));
    }
    if let Err(e) = channel.stderr().read_to_string(&mut stderr) {
        return (stdout, stderr, -1, ssh_timeout_or(e, started));
    }
    if let Err(e) = channel.wait_close() {
        let msg = if started.elapsed() >= Duration::from_secs(TIMEOUT_SEC) {
            format!("command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed")
        } else {
            format!("error closing SSH channel: {e}")
        };
        return (stdout, stderr, -1, msg);
    }
    let rc = channel.exit_status().unwrap_or(-1);
    let error_msg = if started.elapsed() >= Duration::from_secs(TIMEOUT_SEC) {
        format!("command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed")
    } else {
        String::new()
    };
    (stdout, stderr, rc, error_msg)
}

fn ssh_timeout_or(e: std::io::Error, started: Instant) -> String {
    if started.elapsed() >= Duration::from_secs(TIMEOUT_SEC) {
        format!("command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed")
    } else {
        format!("error reading SSH output: {e}")
    }
}

/// One command over an already-open session.
fn ssh_exec(sess: &ssh2::Session, command: &str) -> (String, String, i32, String) {
    let started = Instant::now();
    let mut channel = match sess.channel_session() {
        Ok(c) => c,
        Err(e) => return (String::new(), String::new(), -1, format!("could not open SSH channel: {e}")),
    };
    if let Err(e) = channel.exec(command) {
        return (String::new(), String::new(), -1, format!("could not start remote command: {e}"));
    }
    ssh_drain(&mut channel, started)
}

/// One multi-line script over an already-open session: fed to
/// `bash -s` on stdin, so quoting inside the script is the remote
/// shell's problem, not the SSH command line's.
fn ssh_exec_script(sess: &ssh2::Session, script: &str) -> (String, String, i32, String) {
    let started = Instant::now();
    let mut channel = match sess.channel_session() {
        Ok(c) => c,
        Err(e) => return (String::new(), String::new(), -1, format!("could not open SSH channel: {e}")),
    };
    if let Err(e) = channel.exec("bash -s") {
        return (String::new(), String::new(), -1, format!("could not start remote shell: {e}"));
    }
    if let Err(e) = channel.write_all(script.as_bytes()) {
        return (String::new(), String::new(), -1, format!("could not send script over SSH: {e}"));
    }
    // send_eof is ssh2::Error, write_all is io::Error — two
    // separate checks, not one chained Result.
    if let Err(e) = channel.send_eof() {
        return (String::new(), String::new(), -1, format!("could not close SSH stdin: {e}"));
    }
    ssh_drain(&mut channel, started)
}

/// One command, own connection (blocking — call in spawn_blocking).
fn ssh_run_one(creds: SshCreds, command: &str) -> (String, String, i32, String) {
    match ssh_connect(&creds) {
        Ok(sess) => ssh_exec(&sess, command),
        Err(e) => (String::new(), String::new(), -1, e),
    }
}

/// Several commands over ONE connection (blocking — call in
/// spawn_blocking). A connection failure fails every command in
/// the run with the same message.
fn ssh_run_many(creds: SshCreds, commands: &[String]) -> Vec<(String, String, i32, String)> {
    match ssh_connect(&creds) {
        Ok(sess) => commands.iter().map(|c| ssh_exec(&sess, c)).collect(),
        Err(e) => commands
            .iter()
            .map(|_| (String::new(), String::new(), -1, e.clone()))
            .collect(),
    }
}

/// One script, own connection (blocking — call in spawn_blocking).
fn ssh_run_script(creds: SshCreds, script: &str) -> (String, String, i32, String) {
    match ssh_connect(&creds) {
        Ok(sess) => ssh_exec_script(&sess, script),
        Err(e) => (String::new(), String::new(), -1, e),
    }
}

/// ssh2 runs in spawn_blocking (see the `run_ssh_*` wrappers
/// below): the session's own 15 s timeout reports first; the
/// outer tokio timeout only bounds a wedged blocking thread,
/// which keeps running detached — its connection is dropped
/// when it finally returns.

// ---------------------------------------------------------------------------
// WinRM (winrm-rs, async — the pypsrp equivalent)
// ---------------------------------------------------------------------------

/// `DOMAIN\user` -> (user, domain); anything else -> (username, "").
/// An empty domain lets the server advertise its own in the NTLM
/// challenge, exactly like pypsrp did with a bare username.
fn split_winrm_user(username: &str) -> (String, String) {
    match username.split_once('\\') {
        Some((d, u)) if !d.is_empty() && !u.is_empty() => (u.to_string(), d.to_string()),
        _ => (username.to_string(), String::new()),
    }
}

/// `winrm_client` with an explicit per-command timeout (v0.0.34):
/// the operation timeout bounds each Receive poll, so a command
/// that legitimately produces no output for a while (a big
/// export, a ping sweep) must not be killed by a 15 s poll
/// budget — the poll budget follows the command budget. The
/// RemoteShell's own calls still pass 15 s (see `run_winrm`).
fn winrm_client_with_timeout(username: &str, password: &str, timeout: Duration) -> Result<winrm_rs::WinrmClient, String> {
    let (user, domain) = split_winrm_user(username.trim());
    // WinrmConfig::default() is HTTP on 5985 with NTLM — the Flask
    // Client(target, user, pass, ssl=False) equivalent. The
    // operation timeout bounds each Receive poll; the per-command
    // bound comes from run_powershell_with_timeout below.
    let mut cfg = winrm_rs::WinrmConfig::default();
    cfg.connect_timeout_secs = 10;
    cfg.operation_timeout_secs = timeout.as_secs();
    winrm_rs::WinrmClient::new(
        cfg,
        winrm_rs::WinrmCredentials::new(user, password, domain),
    )
    .map_err(|e| format!("could not build WinRM client: {e}"))
}

fn winrm_out(out: winrm_rs::CommandOutput) -> (String, String, i32, String) {
    (
        String::from_utf8_lossy(&out.stdout).into_owned(),
        String::from_utf8_lossy(&out.stderr).into_owned(),
        out.exit_code,
        String::new(),
    )
}

/// One PowerShell script on one Windows host over WinRM (HTTP 5985,
/// NTLM). `password` is used for this call only. The 15 s budget
/// is the RemoteShell default: a user-typed command that runs
/// longer is killed, exactly as before.
pub(crate) async fn run_winrm(target: &str, username: &str, password: &str, script: &str) -> (String, String, i32, String) {
    run_winrm_with_timeout(target, username, password, script, Duration::from_secs(TIMEOUT_SEC)).await
}

/// `run_winrm` with an explicit per-command timeout (v0.0.34 —
/// the DNS/DHCP cleaner needs longer budgets for bulk work: a
/// parallel ping batch, a /24 scan, a full export; see the
/// timeout audit in dnsdhcp/mod.rs). RemoteShell's own callers
/// keep passing 15 s via `run_winrm`, so raising a cleaner
/// timeout can never silently change RemoteShell behaviour.
pub(crate) async fn run_winrm_with_timeout(target: &str, username: &str, password: &str, script: &str, timeout: Duration) -> (String, String, i32, String) {
    if username.trim().is_empty() {
        return (String::new(), String::new(), -1, "username is required for powershell-winrm.".to_string());
    }
    if password.is_empty() {
        return (String::new(), String::new(), -1, "password is required for powershell-winrm (per request — never stored).".to_string());
    }
    // v0.0.30: WinRM call logging (the cleaner audit) — target +
    // the script's first line (the cleaner stamps a `# AD4-…`
    // marker there, so the log names the operation) + the result.
    // The password is NEVER logged; the username is logged (it is
    // an account name, not a secret, and it names whose credential
    // a failed call used).
    tracing::debug!("[remoteshell] winrm call target={target}:5985 user={} script={} timeout={}s", username.trim(), script.lines().next().unwrap_or(""), timeout.as_secs());
    let client = match winrm_client_with_timeout(username, password, timeout) {
        Ok(c) => c,
        Err(e) => return (String::new(), String::new(), -1, e),
    };
    let result = match client
        .run_powershell_with_timeout(target, script, timeout)
        .await
    {
        Ok(out) => winrm_out(out),
        Err(winrm_rs::WinrmError::Timeout(secs)) => (
            String::new(),
            String::new(),
            -1,
            format!("WinRM command took longer than {secs} seconds and was killed"),
        ),
        Err(e) => (
            String::new(),
            String::new(),
            -1,
            format!("WinRM error talking to {target}:5985: {e}"),
        ),
    };
    tracing::debug!("[remoteshell] winrm result target={target}:5985 rc={} err={}", result.2, if result.3.is_empty() { "(none)" } else { result.3.as_str() });
    result
}

/// Several PowerShell scripts over ONE WinRM shell (one
/// `open_shell`, one `close`). Each script still gets its own
/// 15 s budget via `tokio::time::timeout`; on a timeout the shell
/// is closed (which kills the runaway command server-side) and
/// the remaining scripts fail with the shell-closed message.
/// RemoteShell's own callers use this 15 s form; the cleaner
/// uses `run_winrm_many_with_timeout` for its bulk exports.
pub(crate) async fn run_winrm_many(
    target: &str,
    username: &str,
    password: &str,
    scripts: &[String],
) -> Vec<(String, String, i32, String)> {
    run_winrm_many_with_timeout(target, username, password, scripts, Duration::from_secs(TIMEOUT_SEC)).await
}

/// `run_winrm_many` with an explicit per-script timeout
/// (v0.0.34 — the cleaner fetch exports; see the timeout audit
/// in dnsdhcp/mod.rs). Each script gets the full `timeout`
/// budget; the shell is still closed on a timeout, killing the
/// runaway command server-side.
pub(crate) async fn run_winrm_many_with_timeout(
    target: &str,
    username: &str,
    password: &str,
    scripts: &[String],
    budget: Duration,
) -> Vec<(String, String, i32, String)> {
    let need = |msg: &str| {
        scripts
            .iter()
            .map(|_| (String::new(), String::new(), -1, msg.to_string()))
            .collect::<Vec<_>>()
    };
    if username.trim().is_empty() {
        return need("username is required for powershell-winrm.");
    }
    if password.is_empty() {
        return need("password is required for powershell-winrm (per request — never stored).");
    }
    let client = match winrm_client_with_timeout(username, password, budget) {
        Ok(c) => c,
        Err(e) => return need(&e),
    };
    // v0.0.30: same WinRM call logging as run_winrm (target +
    // per-script markers + per-script result, never the password).
    tracing::debug!("[remoteshell] winrm call target={target}:5985 user={} scripts={} markers={:?}", username.trim(), scripts.len(), scripts.iter().map(|s| s.lines().next().unwrap_or("").to_string()).collect::<Vec<_>>());
    let mut shell = match client.open_shell(target).await {
        Ok(s) => Some(s),
        Err(e) => {
            tracing::debug!("[remoteshell] winrm result target={target}:5985 open-shell failed: {e}");
            return need(&format!("WinRM error opening a shell on {target}:5985: {e}"));
        }
    };
    let mut out: Vec<(String, String, i32, String)> = Vec::with_capacity(scripts.len());
    for script in scripts {
        if shell.is_none() {
            // A previous command timed out and the shell was
            // closed (killing the runaway command server-side).
            out.push((
                String::new(),
                String::new(),
                -1,
                "WinRM shell was closed after a timed-out command; remaining commands were not run.".to_string(),
            ));
            continue;
        }
        let sh = shell.as_ref().unwrap();
        match timeout(budget, sh.run_powershell(script)).await {
            Ok(Ok(o)) => out.push(winrm_out(o)),
            Ok(Err(e)) => out.push((
                String::new(),
                String::new(),
                -1,
                format!("WinRM error talking to {target}:5985: {e}"),
            )),
            Err(_) => {
                out.push((
                    String::new(),
                    String::new(),
                    -1,
                    format!("WinRM command took longer than {} seconds and was killed", budget.as_secs()),
                ));
                // Closing the shell kills the runaway command
                // server-side; the shell cannot be reused after.
                if let Some(sh) = shell.take() {
                    let _ = sh.close().await;
                }
            }
        }
    }
    if let Some(sh) = shell.take() {
        let _ = sh.close().await;
    }
    tracing::debug!("[remoteshell] winrm result target={target}:5985 scripts={} rcs={:?}", scripts.len(), out.iter().map(|o| o.2).collect::<Vec<_>>());
    out
}

// ---------------------------------------------------------------------------
// Shared dispatch
// ---------------------------------------------------------------------------

/// Credentials for one ssh run, resolved from the request + the
/// stored key path. `password` is Some only for ssh-password.
fn ssh_creds(st: &AppState, target: &str, username: &str, method: &str, password: &str) -> Result<SshCreds, String> {
    if username.trim().is_empty() {
        return Err(format!("username is required for {method}."));
    }
    match method {
        "ssh-key" => Ok(SshCreds {
            target: target.to_string(),
            username: username.trim().to_string(),
            password: None,
            key_path: ssh_key_path(st),
        }),
        "ssh-password" => {
            if password.is_empty() {
                return Err("password is required for ssh-password (per request — never stored).".to_string());
            }
            Ok(SshCreds {
                target: target.to_string(),
                username: username.trim().to_string(),
                password: Some(password.to_string()),
                key_path: None,
            })
        }
        _ => Err(format!("not an ssh method: {method}")),
    }
}

/// Run one command by method. The bash guard is applied by the
/// caller (execute/run-group/run-script) before this is reached.
/// Returns (stdout, stderr, rc, error_msg).
async fn dispatch(
    st: &AppState,
    method: &str,
    target: &str,
    username: &str,
    password: &str,
    command: &str,
) -> (String, String, i32, String) {
    match method {
        "bash" => {
            let mut c = Command::new("bash");
            c.arg("-c").arg(command);
            run_timed(c).await
        }
        "ssh-key" | "ssh-password" => {
            let creds = match ssh_creds(st, target, username, method, password) {
                Ok(c) => c,
                Err(e) => return (String::new(), String::new(), -1, e),
            };
            let cmd = command.to_string();
            run_ssh_one(creds, cmd).await
        }
        "powershell-winrm" => run_winrm(target, username, password, command).await,
        other => (
            String::new(),
            String::new(),
            -1,
            format!("unknown method '{other}' — use bash, ssh-key, ssh-password or powershell-winrm"),
        ),
    }
}

/// The ssh single-run wrapper: a spawn failure or an outer
/// timeout becomes an error tuple, never a crash or a silent
/// success.
async fn run_ssh_one(creds: SshCreds, command: String) -> (String, String, i32, String) {
    let res = timeout(
        SSH_OUTER_TIMEOUT,
        task::spawn_blocking(move || ssh_run_one(creds, &command)),
    )
    .await;
    match res {
        Ok(Ok(r)) => r,
        Ok(Err(e)) => (
            String::new(),
            String::new(),
            -1,
            format!("SSH task failed: {e}"),
        ),
        Err(_) => (
            String::new(),
            String::new(),
            -1,
            format!("SSH command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed"),
        ),
    }
}

async fn run_ssh_many(creds: SshCreds, commands: Vec<String>) -> Vec<(String, String, i32, String)> {
    // `commands` moves into the blocking closure, so count first:
    // the error arms below can only use the count, not the vec.
    let n = commands.len().max(1);
    let res = timeout(
        SSH_OUTER_TIMEOUT.saturating_mul(n as u32),
        task::spawn_blocking(move || ssh_run_many(creds, &commands)),
    )
    .await;
    match res {
        Ok(Ok(r)) => r,
        Ok(Err(e)) => (0..n)
            .map(|_| (String::new(), String::new(), -1, format!("SSH task failed: {e}")))
            .collect(),
        Err(_) => (0..n)
            .map(|_| {
                (
                    String::new(),
                    String::new(),
                    -1,
                    format!("SSH command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed"),
                )
            })
            .collect(),
    }
}

async fn run_ssh_script(creds: SshCreds, script: String) -> (String, String, i32, String) {
    let res = timeout(
        SSH_OUTER_TIMEOUT,
        task::spawn_blocking(move || ssh_run_script(creds, &script)),
    )
    .await;
    match res {
        Ok(Ok(r)) => r,
        Ok(Err(e)) => (
            String::new(),
            String::new(),
            -1,
            format!("SSH task failed: {e}"),
        ),
        Err(_) => (
            String::new(),
            String::new(),
            -1,
            format!("SSH command took longer than {TIMEOUT_SEC} seconds (TIMEOUT_SEC) and was killed"),
        ),
    }
}

/// Record one finished run. The password is NOT in the record
/// (it never reaches this function). `host` is the saved-host id
/// ("" for a one-off target) and `tags` are copied from the saved
/// host / saved command at run time (v0.0.3, RemoteJob.host/tags).
fn record_job(
    st: &AppState,
    label: String,
    target: &str,
    method: &str,
    command: &str,
    stdout: &str,
    stderr: &str,
    rc: i32,
    error_msg: &str,
    host: &str,
    tags: &[String],
) {
    let job = crate::model::RemoteJob {
        id: new_id(),
        label,
        target: target.to_string(),
        method: method.to_string(),
        command: command.to_string(),
        stdout: stdout.to_string(),
        stderr: stderr.to_string(),
        rc,
        error_msg: error_msg.to_string(),
        started_at: now_iso(),
        finished_at: now_iso(),
        host: host.to_string(),
        tags: tags.to_vec(),
    };
    let _ = st.remoteshell.update(|f| {
        f.jobs.insert(0, job);
        f.jobs.truncate(MAX_JOBS);
        Ok(())
    });
}

async fn execute(State(st): State<AppState>, _v: Viewer, Json(req): Json<ExecuteReq>) -> Result<Json<ExecuteResp>, AppError> {
    if !st.app_reachable("remoteshell") {
        return Err(AppError::not_found("RemoteShell is disabled."));
    }
    let method = normalize_method(&req.method);
    let target = req.target.trim().to_string();
    let command = req.command.trim().to_string();
    if target.is_empty() || command.is_empty() {
        return Err(AppError::bad("target and command are both required."));
    }
    // The v0.0.1 bug fix: refuse a remote bash run outright.
    if let Some(msg) = bash_guard(&method, &target) {
        return Ok(Json(err_resp(&method, &target, msg.to_string())));
    }
    let label = if req.label.trim().is_empty() { command.clone() } else { req.label.trim().to_string() };
    let details = json!({"method": method, "target": target});
    let (stdout, stderr, rc, error_msg) =
        dispatch(&st, &method, &target, &req.username, &req.password, &command).await;
    record_job(&st, label, &target, &method, &command, &stdout, &stderr, rc, &error_msg, &req.host, &req.tags);
    Ok(Json(ExecuteResp { stdout, stderr, rc, error_msg, details }))
}

/// One segment of a group run: consecutive commands sharing one
/// connection, so they can share one session/shell. `bash`
/// commands are never segmented (each is its own local run).
struct Segment {
    /// "bash" | "ssh" | "winrm"
    transport: &'static str,
    target: String,
    method: String,
    username: String,
    commands: Vec<RemoteCommand>,
}

async fn run_group(State(st): State<AppState>, _v: Viewer, Json(req): Json<RunGroupReq>) -> Result<Json<RunGroupResp>, AppError> {
    if !st.app_reachable("remoteshell") {
        return Err(AppError::not_found("RemoteShell is disabled."));
    }
    let name = req.group.trim().to_string();
    if name.is_empty() {
        return Err(AppError::bad("group is required."));
    }
    // One `get()` for both lookups: a second `get()` inside the
    // `or_else` would borrow from a temporary that dies at once.
    let file = st.remoteshell.get();
    let group: RemoteGroup = file
        .groups
        .iter()
        .find(|g| g.name == name)
        .or_else(|| file.groups.iter().find(|g| g.name.eq_ignore_ascii_case(&name)))
        .cloned()
        .ok_or_else(|| AppError::not_found(format!("no RemoteShell group named '{name}'")))?;
    if group.commands.is_empty() {
        return Err(AppError::bad(format!("group '{name}' has no commands.")));
    }

    // Segment consecutive commands that share one connection.
    let mut segments: Vec<Segment> = Vec::new();
    for c in &group.commands {
        let method = normalize_method(&c.method);
        let username = if c.username.trim().is_empty() { req.username.clone() } else { c.username.clone() };
        let transport = match method.as_str() {
            "ssh-key" | "ssh-password" => "ssh",
            "powershell-winrm" => "winrm",
            _ => "bash",
        };
        let same = segments.last().is_some_and(|s: &Segment| {
            s.transport == transport && s.target == c.target && s.method == method && s.username == username
        });
        if same {
            segments.last_mut().unwrap().commands.push(c.clone());
        } else {
            segments.push(Segment {
                transport,
                target: c.target.clone(),
                method,
                username,
                commands: vec![c.clone()],
            });
        }
    }

    let mut results: Vec<CommandResult> = Vec::new();
    for seg in segments {
        match seg.transport {
            "ssh" => {
                // One ssh2 session for the whole segment.
                let cmds: Vec<String> = seg.commands.iter().map(|c| c.command.clone()).collect();
                let outs = match ssh_creds(&st, &seg.target, &seg.username, &seg.method, &req.password) {
                    Ok(creds) => run_ssh_many(creds, cmds).await,
                    Err(e) => cmds
                        .iter()
                        .map(|_| (String::new(), String::new(), -1, e.clone()))
                        .collect(),
                };
                for (c, (stdout, stderr, rc, error_msg)) in seg.commands.iter().zip(outs.into_iter()) {
                    record_job(&st, format!("group: {} / {}", group.name, c.label), &c.target, &seg.method, &c.command, &stdout, &stderr, rc, &error_msg, "", &parse_words(&group.name));
                    results.push(CommandResult {
                        label: c.label.clone(),
                        target: c.target.clone(),
                        method: seg.method.clone(),
                        command: c.command.clone(),
                        stdout,
                        stderr,
                        rc,
                        error_msg,
                    });
                }
            }
            "winrm" => {
                let scripts: Vec<String> = seg.commands.iter().map(|c| c.command.clone()).collect();
                let outs = run_winrm_many(&seg.target, &seg.username, &req.password, &scripts).await;
                for (c, (stdout, stderr, rc, error_msg)) in seg.commands.iter().zip(outs.into_iter()) {
                    record_job(&st, format!("group: {} / {}", group.name, c.label), &c.target, &seg.method, &c.command, &stdout, &stderr, rc, &error_msg, "", &parse_words(&group.name));
                    results.push(CommandResult {
                        label: c.label.clone(),
                        target: c.target.clone(),
                        method: seg.method.clone(),
                        command: c.command.clone(),
                        stdout,
                        stderr,
                        rc,
                        error_msg,
                    });
                }
            }
            _ => {
                // bash (or unknown): one local run per command, with
                // the guard applied per command.
                for c in &seg.commands {
                    let (stdout, stderr, rc, error_msg) = match bash_guard(&seg.method, &c.target) {
                        Some(msg) => (String::new(), String::new(), -1, msg.to_string()),
                        None => dispatch(&st, &seg.method, &c.target, &seg.username, &req.password, &c.command).await,
                    };
                    record_job(&st, format!("group: {} / {}", group.name, c.label), &c.target, &seg.method, &c.command, &stdout, &stderr, rc, &error_msg, "", &parse_words(&group.name));
                    results.push(CommandResult {
                        label: c.label.clone(),
                        target: c.target.clone(),
                        method: seg.method.clone(),
                        command: c.command.clone(),
                        stdout,
                        stderr,
                        rc,
                        error_msg,
                    });
                }
            }
        }
    }

    let rc = results.iter().map(|r| r.rc).find(|rc| *rc != 0).unwrap_or(0);
    let error_msg = results
        .iter()
        .filter(|r| !r.error_msg.is_empty())
        .map(|r| format!("{}: {}", r.label, r.error_msg))
        .collect::<Vec<_>>()
        .join("; ");
    Ok(Json(RunGroupResp { group: group.name, results, rc, error_msg }))
}

async fn run_script(State(st): State<AppState>, _v: Viewer, Json(req): Json<RunScriptReq>) -> Result<Json<ExecuteResp>, AppError> {
    if !st.app_reachable("remoteshell") {
        return Err(AppError::not_found("RemoteShell is disabled."));
    }
    let method = normalize_method(&req.method);
    let target = req.target.trim().to_string();
    let script = req.script.trim().to_string();
    if target.is_empty() || script.is_empty() {
        return Err(AppError::bad("target and script are both required."));
    }
    if let Some(msg) = bash_guard(&method, &target) {
        return Ok(Json(err_resp(&method, &target, msg.to_string())));
    }
    let details = json!({"method": method, "target": target});
    let (stdout, stderr, rc, error_msg) = match method.as_str() {
        "bash" => {
            let mut c = Command::new("bash");
            c.arg("-c").arg(&script);
            run_timed(c).await
        }
        "ssh-key" | "ssh-password" => {
            match ssh_creds(&st, &target, &req.username, &method, &req.password) {
                Ok(creds) => run_ssh_script(creds, script.clone()).await,
                Err(e) => (String::new(), String::new(), -1, e),
            }
        }
        "powershell-winrm" => run_winrm(&target, &req.username, &req.password, &script).await,
        other => (
            String::new(),
            String::new(),
            -1,
            format!("unknown method '{other}' — use bash, ssh-key, ssh-password or powershell-winrm"),
        ),
    };
    record_job(&st, "script".to_string(), &target, &method, &script, &stdout, &stderr, rc, &error_msg, &req.host, &req.tags);
    Ok(Json(ExecuteResp { stdout, stderr, rc, error_msg, details }))
}

async fn jobs(State(st): State<AppState>, _v: Viewer) -> Json<Value> {
    Json(json!(st.remoteshell.get().jobs))
}

// ---------------------------------------------------------------------------
// v0.0.3 — saved hosts, host groups, saved commands, lazy migration
// ---------------------------------------------------------------------------

/// The one place that runs the lazy migration: `page()` and the
/// three list endpoints call this first, so the migration happens
/// on the first page load or the first API call after an upgrade.
/// The store's no-op guard means the `update` below writes nothing
/// (and snapshots nothing) when there is nothing to migrate.
fn ensure_migrated(st: &AppState) {
    let _ = st.remoteshell.update(|f| {
        migrate_legacy_groups(f);
        Ok(())
    });
}

/// Convert the old v0.0.2 `groups` buttons into the v0.0.3 model.
/// Returns how many SavedCommands were created (0 when there is
/// nothing to do). Runs only while `saved_commands` is empty, so
/// it never runs twice and never overwrites a command Lock saved
/// by hand. Each old RemoteCommand becomes one SavedCommand,
/// tagged with the words of its old group name ("Example Linux"
/// -> ["Example", "Linux"], via `parse_words`, so the #tag filter
/// can find it) and pointed at a saved host created from its
/// target/method/username — the target hostname would otherwise
/// be lost, because SavedCommand only stores a host *id*. Hosts
/// are deduplicated on (hostname, method, username). The old
/// `groups` are kept as-is for backwards compat (the `run-group`
/// endpoint still runs them); this function never deletes them.
pub fn migrate_legacy_groups(file: &mut RemoteShellFile) -> usize {
    // Nothing to do when there are no old groups, or when saved
    // commands already exist (the migration already ran, or Lock
    // saved commands by hand — never overwrite those).
    if file.groups.is_empty() || !file.saved_commands.is_empty() {
        return 0;
    }
    let mut made = 0;
    for g in &file.groups {
        let tags = parse_words(&g.name);
        for c in &g.commands {
            // Find (or create) the saved host this command ran on.
            let host_id = match file
                .hosts
                .iter()
                .find(|h| h.hostname == c.target && normalize_method(&h.method) == normalize_method(&c.method) && h.username == c.username)
                .map(|h| h.id.clone())
            {
                Some(id) => id,
                None => {
                    // A human name: the hostname, with the method
                    // in brackets when that name is already taken.
                    let mut name = c.target.clone();
                    if file.hosts.iter().any(|h| h.name == name) {
                        name = format!("{} ({})", c.target, normalize_method(&c.method));
                    }
                    let id = new_id();
                    file.hosts.push(RemoteHost {
                        id: id.clone(),
                        name,
                        hostname: c.target.clone(),
                        method: normalize_method(&c.method),
                        username: c.username.clone(),
                        tags: tags.clone(),
                    });
                    id
                }
            };
            file.saved_commands.push(SavedCommand {
                id: new_id(),
                label: c.label.clone(),
                method: normalize_method(&c.method),
                command: c.command.clone(),
                is_script: false,
                tags: tags.clone(),
                target_host: host_id,
                target_group: String::new(),
                created_at: now_iso(),
                updated_at: now_iso(),
            });
            made += 1;
        }
    }
    made
}

/// The four method names a host / saved command may carry.
/// Anything else is a 400 — the run endpoints already refuse an
/// unknown method at run time, but a saved record should never
/// hold one in the first place.
fn valid_method(m: &str) -> bool {
    matches!(m, "bash" | "ssh-key" | "ssh-password" | "powershell-winrm")
}

fn require_app(st: &AppState) -> Result<(), AppError> {
    if !st.app_reachable("remoteshell") {
        return Err(AppError::not_found("RemoteShell is disabled."));
    }
    Ok(())
}

// --- Hosts ---
//
// NOTE on the password field: HostForm has NO password field —
// there is deliberately nothing to send. The add-host form's
// password box (frontend) is never submitted; it only copies its
// value into the run form. A password can therefore never be
// stored, whatever the client sends.

#[derive(Deserialize)]
pub struct HostForm {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub hostname: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub username: String,
    /// "#a #b" or "a, b" — parsed with `parse_words` (model.rs).
    #[serde(default)]
    pub tags: String,
}

fn check_host_form(f: &HostForm) -> Result<(String, String, Vec<String>), AppError> {
    let name = f.name.trim().to_string();
    let hostname = f.hostname.trim().to_string();
    if name.is_empty() || hostname.is_empty() {
        return Err(AppError::bad("name and hostname are both required."));
    }
    let method = normalize_method(&f.method);
    if !valid_method(&method) {
        return Err(AppError::bad(format!(
            "unknown method '{}' — use bash, ssh-key, ssh-password or powershell-winrm",
            f.method
        )));
    }
    // bash needs no user (it runs locally); the remote methods do.
    if method != "bash" && f.username.trim().is_empty() {
        return Err(AppError::bad(format!("username is required for {method}.")));
    }
    Ok((method, f.username.trim().to_string(), parse_words(&f.tags)))
}

async fn list_hosts(State(st): State<AppState>, _v: Viewer) -> Result<Json<Vec<RemoteHost>>, AppError> {
    require_app(&st)?;
    ensure_migrated(&st);
    Ok(Json(st.remoteshell.get().hosts.clone()))
}

async fn create_host(State(st): State<AppState>, _v: Viewer, Json(f): Json<HostForm>) -> Result<Json<RemoteHost>, AppError> {
    require_app(&st)?;
    let (method, username, tags) = check_host_form(&f)?;
    let host = RemoteHost {
        id: new_id(),
        name: f.name.trim().to_string(),
        hostname: f.hostname.trim().to_string(),
        method,
        username,
        tags,
    };
    let saved = host.clone();
    st.remoteshell.update(|file| {
        file.hosts.push(host);
        Ok(())
    })?;
    Ok(Json(saved))
}

async fn update_host(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>, Json(f): Json<HostForm>) -> Result<Json<RemoteHost>, AppError> {
    require_app(&st)?;
    let (method, username, tags) = check_host_form(&f)?;
    let saved = st.remoteshell.update(|file| {
        let h = file.hosts.iter_mut().find(|h| h.id == id).ok_or_else(|| anyhow::anyhow!("no saved host with id '{id}'"))?;
        h.name = f.name.trim().to_string();
        h.hostname = f.hostname.trim().to_string();
        h.method = method;
        h.username = username;
        h.tags = tags;
        Ok(h.clone())
    })?;
    Ok(Json(saved))
}

async fn delete_host(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>) -> Result<Json<Value>, AppError> {
    require_app(&st)?;
    // A host other records point at cannot be deleted while it is
    // still referenced — deleting it would strand saved commands
    // and host groups. Remove those references first (edit the
    // command / group), then delete the host.
    // v0.0.30 §undo-delete: stash the host + its slot first; the
    // token rides in the JSON so the page's Undo toast can offer it.
    let (host, index) = {
        let file = st.remoteshell.get();
        let Some(pos) = file.hosts.iter().position(|h| h.id == id) else {
            return Err(AppError::not_found(format!("no saved host with id '{id}'")));
        };
        (file.hosts[pos].clone(), pos)
    };
    let token = crate::trash::stash(
        &st,
        "remoteshell-host",
        &host.name,
        serde_json::to_value(&host)?,
        serde_json::json!({ "index": index }),
    )?;
    let removed = st.remoteshell.update(|file| {
        if file.saved_commands.iter().any(|c| c.target_host == id) {
            anyhow::bail!("host is still the target of a saved command — retarget or delete that command first");
        }
        if file.host_groups.iter().any(|g| g.host_ids.iter().any(|h| h == &id)) {
            anyhow::bail!("host is still in a host group — remove it from the group first");
        }
        let pos = file.hosts.iter().position(|h| h.id == id).ok_or_else(|| anyhow::anyhow!("no saved host with id '{id}'"))?;
        Ok(file.hosts.remove(pos))
    })?;
    Ok(Json(json!({ "deleted": removed.id, "undo_token": token, "undo_label": removed.name })))
}

// --- Host groups ---

#[derive(Deserialize)]
pub struct HostGroupForm {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub host_ids: Vec<String>,
    #[serde(default)]
    pub tags: String,
}

fn check_host_group_form(st: &AppState, f: &HostGroupForm) -> Result<Vec<String>, AppError> {
    let name = f.name.trim().to_string();
    if name.is_empty() {
        return Err(AppError::bad("name is required."));
    }
    // Every member must be a real saved host — a group holding a
    // deleted host's id would fail half its runs.
    let file = st.remoteshell.get();
    for hid in &f.host_ids {
        if !file.hosts.iter().any(|h| &h.id == hid) {
            return Err(AppError::bad(format!("no saved host with id '{hid}'")));
        }
    }
    Ok(f.host_ids.clone())
}

async fn list_host_groups(State(st): State<AppState>, _v: Viewer) -> Result<Json<Vec<RemoteHostGroup>>, AppError> {
    require_app(&st)?;
    ensure_migrated(&st);
    Ok(Json(st.remoteshell.get().host_groups.clone()))
}

async fn create_host_group(State(st): State<AppState>, _v: Viewer, Json(f): Json<HostGroupForm>) -> Result<Json<RemoteHostGroup>, AppError> {
    require_app(&st)?;
    let host_ids = check_host_group_form(&st, &f)?;
    let group = RemoteHostGroup {
        id: new_id(),
        name: f.name.trim().to_string(),
        host_ids,
        tags: parse_words(&f.tags),
    };
    let saved = group.clone();
    st.remoteshell.update(|file| {
        file.host_groups.push(group);
        Ok(())
    })?;
    Ok(Json(saved))
}

async fn update_host_group(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>, Json(f): Json<HostGroupForm>) -> Result<Json<RemoteHostGroup>, AppError> {
    require_app(&st)?;
    let host_ids = check_host_group_form(&st, &f)?;
    let saved = st.remoteshell.update(|file| {
        let g = file.host_groups.iter_mut().find(|g| g.id == id).ok_or_else(|| anyhow::anyhow!("no host group with id '{id}'"))?;
        g.name = f.name.trim().to_string();
        g.host_ids = host_ids;
        g.tags = parse_words(&f.tags);
        Ok(g.clone())
    })?;
    Ok(Json(saved))
}

async fn delete_host_group(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>) -> Result<Json<Value>, AppError> {
    require_app(&st)?;
    // v0.0.30 §undo-delete: stash the group + its slot first, and
    // remember which saved commands lose their target in the
    // delete below — the restore re-points exactly those commands
    // (they are kept, just untargeted, while the group is gone).
    let (group, index, cleared) = {
        let file = st.remoteshell.get();
        let Some(pos) = file.host_groups.iter().position(|g| g.id == id) else {
            return Err(AppError::not_found(format!("no host group with id '{id}'")));
        };
        let cleared: Vec<String> = file
            .saved_commands
            .iter()
            .filter(|c| c.target_group == id)
            .map(|c| c.id.clone())
            .collect();
        (file.host_groups[pos].clone(), pos, cleared)
    };
    let token = crate::trash::stash(
        &st,
        "remoteshell-group",
        &group.name,
        serde_json::to_value(&group)?,
        serde_json::json!({ "index": index, "cleared_command_ids": cleared }),
    )?;
    let removed = st.remoteshell.update(|file| {
        // Saved commands pointed at the group lose their target
        // instead of breaking: clear the pointer, keep the command.
        for c in file.saved_commands.iter_mut().filter(|c| c.target_group == id) {
            c.target_group = String::new();
            c.updated_at = now_iso();
        }
        let pos = file.host_groups.iter().position(|g| g.id == id).ok_or_else(|| anyhow::anyhow!("no host group with id '{id}'"))?;
        Ok(file.host_groups.remove(pos))
    })?;
    Ok(Json(json!({ "deleted": removed.id, "undo_token": token, "undo_label": removed.name })))
}

// --- Saved commands / scripts ---

#[derive(Deserialize)]
pub struct SavedCommandForm {
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub method: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub is_script: bool,
    #[serde(default)]
    pub tags: String,
    /// Saved-host id, or "" for "no fixed host".
    #[serde(default)]
    pub target_host: String,
    /// Host-group id, or "" for "no fixed group".
    #[serde(default)]
    pub target_group: String,
}

fn check_saved_command_form(st: &AppState, f: &SavedCommandForm) -> Result<(String, String, Vec<String>), AppError> {
    let label = f.label.trim().to_string();
    let command = f.command.trim().to_string();
    if label.is_empty() || command.is_empty() {
        return Err(AppError::bad("label and command are both required."));
    }
    let method = normalize_method(&f.method);
    if !valid_method(&method) {
        return Err(AppError::bad(format!(
            "unknown method '{}' — use bash, ssh-key, ssh-password or powershell-winrm",
            f.method
        )));
    }
    // A fixed target must exist; a command may also have neither
    // (it is then run on whatever host the run form picks).
    let file = st.remoteshell.get();
    if !f.target_host.is_empty() && !file.hosts.iter().any(|h| h.id == f.target_host) {
        return Err(AppError::bad(format!("no saved host with id '{}'", f.target_host)));
    }
    if !f.target_group.is_empty() && !file.host_groups.iter().any(|g| g.id == f.target_group) {
        return Err(AppError::bad(format!("no host group with id '{}'", f.target_group)));
    }
    Ok((method, command, parse_words(&f.tags)))
}

async fn list_commands(State(st): State<AppState>, _v: Viewer) -> Result<Json<Vec<SavedCommand>>, AppError> {
    require_app(&st)?;
    ensure_migrated(&st);
    Ok(Json(st.remoteshell.get().saved_commands.clone()))
}

async fn create_command(State(st): State<AppState>, _v: Viewer, Json(f): Json<SavedCommandForm>) -> Result<Json<SavedCommand>, AppError> {
    require_app(&st)?;
    let (method, command, tags) = check_saved_command_form(&st, &f)?;
    let now = now_iso();
    let cmd = SavedCommand {
        id: new_id(),
        label: f.label.trim().to_string(),
        method,
        command,
        is_script: f.is_script,
        tags,
        target_host: f.target_host.trim().to_string(),
        target_group: f.target_group.trim().to_string(),
        created_at: now.clone(),
        updated_at: now,
    };
    let saved = cmd.clone();
    st.remoteshell.update(|file| {
        file.saved_commands.push(cmd);
        Ok(())
    })?;
    Ok(Json(saved))
}

async fn update_command(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>, Json(f): Json<SavedCommandForm>) -> Result<Json<SavedCommand>, AppError> {
    require_app(&st)?;
    let (method, command, tags) = check_saved_command_form(&st, &f)?;
    let saved = st.remoteshell.update(|file| {
        let c = file.saved_commands.iter_mut().find(|c| c.id == id).ok_or_else(|| anyhow::anyhow!("no saved command with id '{id}'"))?;
        c.label = f.label.trim().to_string();
        c.method = method;
        c.command = command;
        c.is_script = f.is_script;
        c.tags = tags;
        c.target_host = f.target_host.trim().to_string();
        c.target_group = f.target_group.trim().to_string();
        c.updated_at = now_iso();
        Ok(c.clone())
    })?;
    Ok(Json(saved))
}

async fn delete_command(State(st): State<AppState>, _v: Viewer, Path(id): Path<String>) -> Result<Json<Value>, AppError> {
    require_app(&st)?;
    // v0.0.30 §undo-delete: stash the command + its slot first;
    // the token rides in the JSON for the page's Undo toast.
    let (cmd, index) = {
        let file = st.remoteshell.get();
        let Some(pos) = file.saved_commands.iter().position(|c| c.id == id) else {
            return Err(AppError::not_found(format!("no saved command with id '{id}'")));
        };
        (file.saved_commands[pos].clone(), pos)
    };
    let token = crate::trash::stash(
        &st,
        "remoteshell-command",
        &cmd.label,
        serde_json::to_value(&cmd)?,
        serde_json::json!({ "index": index }),
    )?;
    let removed = st.remoteshell.update(|file| {
        let pos = file.saved_commands.iter().position(|c| c.id == id).ok_or_else(|| anyhow::anyhow!("no saved command with id '{id}'"))?;
        Ok(file.saved_commands.remove(pos))
    })?;
    Ok(Json(json!({ "deleted": removed.id, "undo_token": token, "undo_label": removed.label })))
}

// --- Run one command/script on every host in a group ---
//
// The counterpart of `run_group` (which runs the saved commands of
// an old group): this runs ONE command/script on every host of a
// host group. Each host uses its own saved method + username; the
// password comes per request (ssh-password / WinRM) and is never
// stored. Runs are sequential, each with its own 15 s budget, and
// each records its own job (host = that host's id, tags = the
// host's tags plus the group's tags).

#[derive(Deserialize)]
pub struct RunHostGroupReq {
    pub group_id: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub script: String,
    #[serde(default)]
    pub is_script: bool,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
}

#[derive(Serialize)]
pub struct HostGroupResult {
    pub host_id: String,
    pub host: String,
    pub target: String,
    pub method: String,
    pub stdout: String,
    pub stderr: String,
    pub rc: i32,
    pub error_msg: String,
}

#[derive(Serialize)]
pub struct RunHostGroupResp {
    pub group: String,
    pub results: Vec<HostGroupResult>,
    pub rc: i32,
    pub error_msg: String,
}

async fn run_host_group(State(st): State<AppState>, _v: Viewer, Json(req): Json<RunHostGroupReq>) -> Result<Json<RunHostGroupResp>, AppError> {
    require_app(&st)?;
    let file = st.remoteshell.get();
    let group: RemoteHostGroup = file
        .host_groups
        .iter()
        .find(|g| g.id == req.group_id)
        .cloned()
        .ok_or_else(|| AppError::not_found(format!("no host group with id '{}'", req.group_id)))?;
    if group.host_ids.is_empty() {
        return Err(AppError::bad(format!("host group '{}' has no hosts.", group.name)));
    }
    // The text to run: a script when is_script (or a script body
    // with no single command), else the single command.
    let text = if req.is_script || !req.script.trim().is_empty() {
        req.script.trim().to_string()
    } else {
        req.command.trim().to_string()
    };
    if text.is_empty() {
        return Err(AppError::bad("command (or script) is required."));
    }
    let label = if req.label.trim().is_empty() { text.clone() } else { req.label.trim().to_string() };
    // Resolve the hosts now (one get): a host deleted mid-run
    // would otherwise panic the loop — it is skipped instead.
    let hosts: Vec<RemoteHost> = group
        .host_ids
        .iter()
        .filter_map(|hid| file.hosts.iter().find(|h| &h.id == hid).cloned())
        .collect();
    if hosts.is_empty() {
        return Err(AppError::not_found(format!("host group '{}' has no hosts that still exist.", group.name)));
    }

    let mut results: Vec<HostGroupResult> = Vec::new();
    for h in hosts {
        let method = normalize_method(&h.method);
        let username = if req.username.trim().is_empty() { h.username.clone() } else { req.username.trim().to_string() };
        // Tags on the job: the host's tags first, then the group's.
        let mut tags = h.tags.clone();
        for t in &group.tags {
            if !tags.iter().any(|x| x.eq_ignore_ascii_case(t)) {
                tags.push(t.clone());
            }
        }
        let (stdout, stderr, rc, error_msg) = match bash_guard(&method, &h.hostname) {
            Some(msg) => (String::new(), String::new(), -1, msg.to_string()),
            None => {
                if req.is_script || !req.script.trim().is_empty() {
                    // Script: one session, fed on stdin (ssh) or
                    // one script block (WinRM) — same as run_script.
                    match method.as_str() {
                        "bash" => {
                            let mut c = Command::new("bash");
                            c.arg("-c").arg(&text);
                            run_timed(c).await
                        }
                        "ssh-key" | "ssh-password" => match ssh_creds(&st, &h.hostname, &username, &method, &req.password) {
                            Ok(creds) => run_ssh_script(creds, text.clone()).await,
                            Err(e) => (String::new(), String::new(), -1, e),
                        },
                        "powershell-winrm" => run_winrm(&h.hostname, &username, &req.password, &text).await,
                        other => (
                            String::new(),
                            String::new(),
                            -1,
                            format!("unknown method '{other}' — use bash, ssh-key, ssh-password or powershell-winrm"),
                        ),
                    }
                } else {
                    dispatch(&st, &method, &h.hostname, &username, &req.password, &text).await
                }
            }
        };
        record_job(
            &st,
            format!("group: {} / {} / {}", group.name, h.name, label),
            &h.hostname,
            &method,
            &text,
            &stdout,
            &stderr,
            rc,
            &error_msg,
            &h.id,
            &tags,
        );
        results.push(HostGroupResult {
            host_id: h.id.clone(),
            host: h.name.clone(),
            target: h.hostname.clone(),
            method,
            stdout,
            stderr,
            rc,
            error_msg,
        });
    }

    let rc = results.iter().map(|r| r.rc).find(|rc| *rc != 0).unwrap_or(0);
    let error_msg = results
        .iter()
        .filter(|r| !r.error_msg.is_empty())
        .map(|r| format!("{}: {}", r.host, r.error_msg))
        .collect::<Vec<_>>()
        .join("; ");
    Ok(Json(RunHostGroupResp { group: group.name, results, rc, error_msg }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bash_guard_refuses_remote_targets() {
        // The v0.0.1 bug: these used to run locally and return the
        // container's hostname with rc=0.
        for t in ["zelda", "linux-svr01", "192.168.1.10", "nas", "winbox.lan"] {
            assert_eq!(
                bash_guard("bash", t),
                Some(BASH_REMOTE_MSG),
                "bash + {t} must be refused"
            );
        }
        // Local targets still run.
        for t in ["localhost", "LOCALHOST", "127.0.0.1", "::1", "localhost:22", "127.0.0.1:2222"] {
            assert_eq!(bash_guard("bash", t), None, "bash + {t} must be allowed");
        }
        // The container's own hostname is local too.
        let own = local_hostname();
        assert!(!own.is_empty(), "this machine must have a hostname");
        assert_eq!(bash_guard("bash", &own), None, "bash + own hostname must be allowed");
        // ...but only for bash: remote methods are never guarded.
        for m in ["ssh-key", "ssh-password", "powershell-winrm"] {
            assert_eq!(bash_guard(m, "zelda"), None, "{m} + zelda must not be guard-refused");
        }
    }

    #[test]
    fn method_aliases() {
        // v0.0.1 stored "powershell"; it still works.
        assert_eq!(normalize_method("powershell"), "powershell-winrm");
        assert_eq!(normalize_method("powershell-winrm"), "powershell-winrm");
        assert_eq!(normalize_method("winrm"), "powershell-winrm");
        assert_eq!(normalize_method(" Powershell "), "powershell-winrm");
        assert_eq!(normalize_method("ssh-key"), "ssh-key");
        assert_eq!(normalize_method("ssh-password"), "ssh-password");
        assert_eq!(normalize_method("bash"), "bash");
        assert_eq!(normalize_method("bogus"), "bogus");
    }

    #[test]
    fn winrm_domain_split() {
        assert_eq!(split_winrm_user("DOMAIN\\operator"), ("operator".to_string(), "DOMAIN".to_string()));
        assert_eq!(split_winrm_user("operator"), ("operator".to_string(), String::new()));
        assert_eq!(split_winrm_user(""), (String::new(), String::new()));
        // A UPN is left whole — NTLM handles it, the domain is
        // taken from the server challenge instead.
        assert_eq!(split_winrm_user("op@example.lan"), ("op@example.lan".to_string(), String::new()));
    }

    #[test]
    fn migration_converts_legacy_groups_to_saved_commands() {
        // The seed's two groups (see backend/seed/admindash4.json):
        // "Example Linux" (bash localhost + the ssh-key examples
        // ls / uptime / hostname / df -h / whoami on linux-svr01
        // and linux-svr02) and "Example Windows" (WinRM hostname
        // on windows-svr01 and windows-svr02). The example hosts
        // are placeholders — edit the hostname to point at your
        // own server, they will not resolve as-is.
        let mut file = RemoteShellFile {
            groups: vec![
                RemoteGroup {
                    name: "Example Linux".to_string(),
                    commands: vec![
                        RemoteCommand { label: "hostname".into(), target: "localhost".into(), method: "bash".into(), username: "".into(), command: "hostname".into() },
                        RemoteCommand { label: "ls".into(), target: "linux-svr01".into(), method: "ssh-key".into(), username: "operator".into(), command: "ls".into() },
                        RemoteCommand { label: "uptime".into(), target: "linux-svr01".into(), method: "ssh-key".into(), username: "operator".into(), command: "uptime".into() },
                        RemoteCommand { label: "hostname".into(), target: "linux-svr02".into(), method: "ssh-key".into(), username: "operator".into(), command: "hostname".into() },
                        RemoteCommand { label: "df -h".into(), target: "linux-svr01".into(), method: "ssh-key".into(), username: "operator".into(), command: "df -h".into() },
                        RemoteCommand { label: "whoami".into(), target: "linux-svr02".into(), method: "ssh-key".into(), username: "operator".into(), command: "whoami".into() },
                    ],
                },
                RemoteGroup {
                    name: "Example Windows".to_string(),
                    commands: vec![
                        RemoteCommand { label: "hostname".into(), target: "windows-svr01".into(), method: "powershell-winrm".into(), username: "operator".into(), command: "hostname".into() },
                        RemoteCommand { label: "hostname".into(), target: "windows-svr02".into(), method: "powershell-winrm".into(), username: "operator".into(), command: "hostname".into() },
                    ],
                },
            ],
            jobs: vec![],
            ssh_key_path: None,
            hosts: vec![],
            host_groups: vec![],
            saved_commands: vec![],
        };
        let made = migrate_legacy_groups(&mut file);
        assert_eq!(made, 8, "one SavedCommand per old RemoteCommand");
        assert_eq!(file.saved_commands.len(), 8);
        // Tags come from the old group name (parse_words splits it).
        assert_eq!(file.saved_commands[0].tags, vec!["Example".to_string(), "Linux".to_string()]);
        assert_eq!(file.saved_commands[6].tags, vec!["Example".to_string(), "Windows".to_string()]);
        // The friendly example hosts: linux-svr01 / linux-svr02
        // (SSH) and windows-svr01 / windows-svr02 (WinRM), plus
        // the localhost bash host — five hosts total (distinct
        // (hostname, method, username) triples, not one host per
        // command), and every saved command points at a host
        // that exists.
        assert_eq!(file.hosts.len(), 5, "distinct (hostname, method, username) triples, not one host per command");
        for want in ["localhost", "linux-svr01", "linux-svr02", "windows-svr01", "windows-svr02"] {
            assert!(file.hosts.iter().any(|h| h.hostname == want), "migration must create example host {want}");
        }
        for want in ["ls", "uptime", "hostname", "df -h", "whoami"] {
            assert!(file.saved_commands.iter().any(|c| c.command == want), "migration must create example command {want}");
        }
        for c in &file.saved_commands {
            assert!(file.hosts.iter().any(|h| h.id == c.target_host), "saved command '{}' must point at a real host", c.label);
            assert!(!c.is_script, "migrated commands are single commands, not scripts");
            assert_eq!(c.method, normalize_method(&c.method), "method is stored canonical (powershell -> powershell-winrm)");
        }
        // The old groups are kept as-is for backwards compat.
        assert_eq!(file.groups.len(), 2, "migration never deletes the old groups");
        assert_eq!(file.groups[0].commands.len(), 6);
        // Second run is a no-op: saved_commands is no longer empty.
        assert_eq!(migrate_legacy_groups(&mut file), 0, "migration must never run twice");
        assert_eq!(file.saved_commands.len(), 8);
        assert_eq!(file.hosts.len(), 5);
        // Nothing to migrate at all: empty groups, empty commands.
        let mut empty = RemoteShellFile::default();
        assert_eq!(migrate_legacy_groups(&mut empty), 0);
    }

    #[test]
    fn local_target_port_and_case() {
        assert!(is_local_target("LocalHost"));
        assert!(is_local_target("127.0.0.1:22"));
        assert!(!is_local_target("example.lan:22"));
        assert!(is_local_target("::1"));
        assert!(!is_local_target("::2"));
        assert!(!is_local_target(""));
    }

    /// Live ssh2 test: runs ONLY when the test sshd is up (see the
    /// verification notes in the v0.0.2 report). Set:
    ///   AD4_SSH_TEST_ADDR=127.0.0.1:2222 AD4_SSH_TEST_USER=<user>
    ///   AD4_SSH_TEST_KEY=/path/to/id_rsa
    /// Without those, it skips with a note instead of failing — a
    /// CI box has no sshd to talk to.
    #[test]
    fn ssh2_executes_through_the_protocol() {
        let Ok(addr) = std::env::var("AD4_SSH_TEST_ADDR") else {
            eprintln!("SKIP: set AD4_SSH_TEST_ADDR/USER/KEY to run the live ssh2 test");
            return;
        };
        let user = std::env::var("AD4_SSH_TEST_USER").unwrap_or_else(|_| "root".to_string());
        let key = std::env::var("AD4_SSH_TEST_KEY").expect("AD4_SSH_TEST_KEY must be set with AD4_SSH_TEST_ADDR");
        // The target's own hostname, asked for over SSH: if this
        // came back as the container hostname the test would still
        // pass here (same box), so the test asserts the run went
        // through a real SSH session — authenticated, exit status
        // from the server — and prints both hostnames for the
        // human running it to compare.
        let target = addr.split(':').next().unwrap_or("127.0.0.1").to_string();
        let creds = SshCreds {
            target: target.clone(),
            username: user,
            password: None,
            key_path: Some(PathBuf::from(key)),
        };
        // Point the connection at the test port, not 22: rebuild
        // the address the same way ssh_connect does, via a direct
        // session here (the test port is not the default).
        let sock_addr = addr
            .to_socket_addrs()
            .expect("test addr must resolve")
            .next()
            .expect("test addr must resolve to an address");
        let tcp = TcpStream::connect_timeout(&sock_addr, Duration::from_secs(10)).expect("connect to test sshd");
        tcp.set_read_timeout(Some(Duration::from_secs(TIMEOUT_SEC))).unwrap();
        tcp.set_write_timeout(Some(Duration::from_secs(TIMEOUT_SEC))).unwrap();
        let mut sess = ssh2::Session::new().expect("session");
        sess.set_tcp_stream(tcp);
        sess.set_timeout((TIMEOUT_SEC * 1000) as u32);
        sess.handshake().expect("SSH handshake with test sshd");
        let pubkey = creds.key_path.as_ref().map(|k| k.with_extension("pub"));
        sess.userauth_pubkey_file(&creds.username, pubkey.as_deref().filter(|p| p.exists()), creds.key_path.as_deref().unwrap(), None)
            .expect("key auth with test sshd");
        assert!(sess.authenticated(), "must be authenticated after key auth");
        let (stdout, stderr, rc, error_msg) = ssh_exec(&sess, "hostname; id -un");
        assert!(error_msg.is_empty(), "ssh exec error: {error_msg} (stderr: {stderr})");
        assert_eq!(rc, 0, "remote hostname must exit 0, got rc={rc}");
        assert!(!stdout.trim().is_empty(), "remote hostname must print something");
        eprintln!("ssh2 test: remote `hostname` returned {:?}; local hostname is {:?}", stdout.lines().next().unwrap_or(""), local_hostname());
    }
}




