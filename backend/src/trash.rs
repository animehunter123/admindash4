

//! v0.0.30 §undo-delete — the ONE server-side trash behind every
//! Undo button in the app.
//!
//! The idea (Lock's "savestate" rule): ANY delete in the app must be
//! undoable from the page where it happened, via an Undo button.
//! Every delete handler stashes the deleted item — the WHOLE item,
//! serialised as JSON, with its original id and its original
//! position — in the `trash` section of `data/admindash4.json`
//! (v0.0.42: the last separate JSON store, `data/trash.json`,
//! was folded into the single file; store.rs imports a legacy
//! file's entries at open) BEFORE it removes it, and hands
//! the browser a one-time capability token for that entry. The
//! browser shows an Undo toast for 20 seconds; clicking Undo posts
//! the token to `POST /api/undo/{token}`, and the trash puts the
//! item back exactly where it was, with every field intact
//! (TRUE-CLONE RULE, applied to restores: a restore that loses a
//! field is a failed undo).
//!
//! Why server-side, not "the client remembers what it deleted and
//! re-creates it": re-creating through the create endpoints mints a
//! NEW id and drops fields the create form never sends (a kanban
//! card's attachments, a node's launch-widget, a post's pin), and it
//! lands at the end of the list instead of in its old slot. The
//! trash keeps the original struct, so the restore is a plain
//! re-insert — same id, same place, same everything. It also
//! survives a page reload inside the toast window (the token rides
//! in `?undo=` or in sessionStorage, and the entry lives on disk),
//! and it works the same for every surface, so there is exactly one
//! mechanism to learn instead of one per page.
//!
//! What the trash is NOT: it is not the Manage history. History
//! snapshots the WHOLE file before every mutation, so restoring one
//! from Manage would also revert every other change made since.
//! The trash restores ONE item and nothing else. (Manage history
//! is still the backstop for anything the trash cannot reach —
//! see the "no undo" list at the bottom of this file.)
//!
//! Token = authorisation. The undo endpoint takes NO login: the
//! token is a random 128-bit uuid, and possessing it IS the
//! permission — the same way a password-reset link works. A delete
//! only ever shows its token to the browser that did the delete
//! (response header, or `?undo=` on the redirect), so nobody else
//! can guess it. An entry is one-shot: a successful restore (or a
//! second attempt) consumes it, and entries expire after 5 minutes
//! even if the toast is still somehow around.
//!
//! Files: a deleted CopyPasta file item's bytes, and a deleted board
//! post's orphaned upload files, are copied into
//! `data/trash/<token>/` before the originals are unlinked, and
//! copied back on restore (only when the destination is missing —
//! a re-uploaded file with the same name is never clobbered). A
//! deleted backup is MOVED, not copied, into
//! `data/trash/backups/` (rename, so even a big backup costs
//! nothing) and moved back on restore.
//!
//! Surfaces WITHOUT an undo toast (deliberate, with the reason):
//!   * Manage reset (seed / empty-trees) — wipes whole trees. It
//!     takes a full system backup FIRST, and that backup is its
//!     undo path (Manage → Backups → Restore). A toast could never
//!     carry a whole-tree restore honestly.
//!   * Shortcut reset — same story on a smaller scale: it rewrites
//!     the whole shortcut table. Manage history restores it.
//!   * ButtonBoard tag RENAME — not a delete (nothing is lost).
//!   * DNS/DHCP cleaner runs, widget history — there is no delete
//!     endpoint for them at all, so there is nothing to undo.
//!   * The CopyPasta clean-expired sweep — automatic housekeeping,
//!     not a user edit; the history snapshot still records it.
//!   * The DNS/DHCP cleaner's step-3 execute — it writes to the
//!     SYSTEM (Pi-hole / dnsmasq), outside this file; it takes
//!     pre/post system snapshots instead.
//!   * Per-user preferences (panel order, kanban board view,
//!     personal theme) — per-user UI state written on the cheap
//!     path; no history entry, nothing shared to protect.
//!   * Backup delete when the trash MOVE itself fails (e.g. a
//!     cross-device rename) — falls back to a plain delete so a
//!     backup stays deletable; the normal path always has Undo.
//!   * Deleting a kanban card's ATTACHMENT file from disk by hand,
//!     or any file deleted outside the app — the trash only knows
//!     what the app's own delete handlers stashed.

use anyhow::{Result, bail};
use axum::{Json, extract::{Path, State}, http::{HeaderMap, header}};
use serde_json::{Value, json};
use std::fs;
use std::path::{Path as FsPath, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::AppState;
use crate::error::AppError;

/// How long the Undo toast stays on screen (the frontend counts
/// down from this; the server entry lives longer — see below — so
/// a reload inside the window can still undo).
pub const UNDO_WINDOW_SECS: u64 = 20;
/// How long a trash entry lives on disk. Longer than the toast
/// window on purpose: the toast is the only way to USE a token, so
/// an entry that outlives its toast is unreachable anyway — but the
/// extra minutes cover a slow reload or a second tab showing the
/// same toast. Entries are pruned lazily, on the next stash/take.
pub const TRASH_TTL_SECS: u64 = 300;
/// Most entries ever kept (a delete storm still cannot grow the
/// file without bound — the oldest entries go first).
const MAX_ENTRIES: usize = 50;

pub const UNDO_TOKEN_HEADER: &str = "x-ad4-undo-token";
pub const UNDO_LABEL_HEADER: &str = "x-ad4-undo-label";

/// v0.0.42: the entry/file shapes moved to model.rs (the single
/// home of data shapes) because the entries themselves now live
/// in `admindash4.json`'s `trash` section — see the v25 -> v26
/// schema step. Re-exported so existing `crate::trash::TrashEntry`
/// paths keep working.
pub use crate::model::{TrashEntry, TrashFile};

/// The retired standalone trash file's shape (`data/trash.json`,
/// pre-v0.0.42). Only the legacy import in store.rs still reads
/// this shape — from `trash.json` or an even older
/// `trashcan.json` — and it parses it as a bare `Value`, so the
/// struct itself is gone; this note is the signpost.

fn now_unix() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

fn now_iso() -> String {
    chrono::Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string()
}

fn trash_dir(data_dir: &FsPath) -> PathBuf {
    data_dir.join("trash")
}

/// v0.0.42: the entries live in the single data file now
/// (`AdmindashData.trash`), read through the store like every
/// other section. (Until this version they were a separate
/// `data/trash.json` — the last JSON store outside
/// admindash4.json; store.rs imports a legacy file's entries at
/// open and after a backup restore.)
fn load(st: &AppState) -> Vec<TrashEntry> {
    st.data.get().trash.clone()
}

/// v0.0.42: write the entries back through the store's CHEAP
/// path — a stash/consume is bookkeeping for a mutation that is
/// itself snapshotted + backed up by its own `update`, so the
/// trash must never mint history snapshots or system backups of
/// its own (the same reasoning as widget-history appends).
fn save(st: &AppState, entries: &[TrashEntry]) {
    let entries = entries.to_vec();
    let _ = st.data.update_cheap(|data| {
        data.trash = entries;
        Ok(())
    });
}

/// Drop expired entries (and their stashed files) and cap the
/// list. Runs on every stash/take, so the file can never grow
/// stale entries forever.
fn prune(data_dir: &FsPath, mut entries: Vec<TrashEntry>) -> Vec<TrashEntry> {
    let now = now_unix();
    let mut dropped: Vec<TrashEntry> = vec![];
    entries.retain(|e| {
        let expired = now.saturating_sub(e.created_unix) > TRASH_TTL_SECS;
        if expired {
            dropped.push(e.clone());
        }
        !expired
    });
    while entries.len() > MAX_ENTRIES {
        if let Some(old) = entries.first().cloned() {
            dropped.push(old);
            entries.remove(0);
        } else {
            break;
        }
    }
    for e in dropped {
        let _ = fs::remove_dir_all(trash_dir(data_dir).join(&e.token));
    }
    entries
}

fn prune_and_save(st: &AppState) {
    let entries = prune(&st.cfg.data_dir, load(st));
    save(st, &entries);
}

/// Stash a deleted item BEFORE the delete mutation runs, and get
/// back the one-time token the browser's Undo button will present.
/// The caller passes the item as a `serde_json::Value` (a struct
/// clone, serialised whole — never a hand-picked subset of fields,
/// or the restore silently loses data) and the placement context
/// (original index, parent/column/tree ids) the restore needs.
pub fn stash(
    st: &AppState,
    kind: &str,
    label: &str,
    payload: Value,
    context: Value,
) -> Result<String> {
    let data_dir = &st.cfg.data_dir;
    let token = uuid::Uuid::new_v4().as_simple().to_string();
    let mut entries = prune(data_dir, load(st));
    entries.push(TrashEntry {
        token: token.clone(),
        kind: kind.to_string(),
        label: label.to_string(),
        payload,
        context,
        created_unix: now_unix(),
        files: vec![],
    });
    save(st, &entries);
    Ok(token)
}

/// Copy one file's bytes into this token's trash dir, and record
/// it on the entry so the restore can copy it back. Best-effort:
/// a file that cannot be read (already gone, permissions) is
/// skipped — the item itself still restores, just without that
/// file, and the restore notes it in the log.
pub fn stash_file(st: &AppState, token: &str, src: &FsPath) -> Result<()> {
    let Some(name) = src.file_name().map(|n| n.to_string_lossy().into_owned()) else {
        bail!("stash_file: no file name for {}", src.display());
    };
    let data_dir = &st.cfg.data_dir;
    let dir = trash_dir(data_dir).join(token);
    fs::create_dir_all(&dir)?;
    let dest = dir.join(&name);
    fs::copy(src, &dest)?;
    let mut entries = load(st);
    if let Some(e) = entries.iter_mut().find(|e| e.token == token) {
        e.files.push(TrashFile { name, stored: format!("{token}/{}", dest.file_name().unwrap().to_string_lossy()) });
    }
    save(st, &entries);
    Ok(())
}

/// Move a whole backup (folder or zip) into the trash instead of
/// deleting it, and stash the entry for it. A rename, not a copy,
/// so even a large backup costs nothing. Returns the token. The
/// caller (backup_delete) falls back to a plain delete when this
/// fails — a backup that cannot be moved must still be deletable.
pub fn stash_backup(st: &AppState, name: &str) -> Result<String> {
    crate::backup::validate_backup_name(name)?;
    let data_dir = &st.cfg.data_dir;
    let src = data_dir.join("backups").join(name);
    if !src.exists() {
        bail!("backup not found");
    }
    let dest_dir = trash_dir(data_dir).join("backups");
    fs::create_dir_all(&dest_dir)?;
    let dest = dest_dir.join(name);
    if dest.exists() {
        bail!("a trashed backup with this name already exists");
    }
    fs::rename(&src, &dest)?;
    let token = stash(
        st,
        "backup",
        &crate::i18n::tf("trash.backup_label", &[("name", name)]),
        json!({ "name": name }),
        json!({}),
    )?;
    Ok(token)
}

/// The two headers a delete response carries so the browser can
/// offer Undo: the token, and the label percent-encoded (header
/// values must be visible ASCII, and item titles are not).
pub fn undo_headers(token: &str, label: &str) -> HeaderMap {
    let mut h = HeaderMap::new();
    if let Ok(v) = header::HeaderValue::from_str(token) {
        h.insert(UNDO_TOKEN_HEADER, v);
    }
    if let Ok(v) = header::HeaderValue::from_str(&encode_label(label)) {
        h.insert(UNDO_LABEL_HEADER, v);
    }
    h
}

/// v0.0.38: `undo_headers` plus an `X-Ad4-Undo-Action` verb
/// ("add" / "drag" / "clone") so the toast can word itself —
/// and its confirm modal — for what the undo will reverse
/// (an "add" undo removes the item; a delete undo restores it).
pub fn undo_headers_with_action(token: &str, label: &str, action: &str) -> HeaderMap {
    let mut h = undo_headers(token, label);
    if let Ok(v) = header::HeaderValue::from_str(action) {
        h.insert("X-Ad4-Undo-Action", v);
    }
    h
}

/// Percent-encode a label for the `X-Ad4-Undo-Label` header.
/// Letters, digits and `-_.~` pass through; everything else
/// (spaces, quotes, non-ASCII) becomes `%XX` per byte. The
/// browser decodes it with `decodeURIComponent`.
pub fn encode_label(label: &str) -> String {
    let mut out = String::new();
    for &b in label.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char)
            }
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

/// v0.0.44: build a redirect URL carrying a user-facing ERROR
/// message (`?error=<percent-encoded>`). A plain-form-post
/// handler whose failure is a USER error (a duplicate tree name,
/// a validation miss) redirects back to where the form was
/// opened from with this, instead of returning the AppError —
/// the browser would otherwise land on AppError's bare text
/// body, an unstyled white page (Figa's duplicate-tree-rename
/// report). app.ts `handleErrorRedirect` reads `?error=` on
/// landing, toasts it, and strips the param — the `?denied=`
/// pattern. The message rides percent-encoded (see
/// `encode_label`); the browser decodes it with
/// decodeURIComponent (via URLSearchParams).
pub fn error_redirect(base: &str, message: &str) -> String {
    let (path, frag) = match base.split_once('#') {
        Some((p, f)) => (p, Some(f)),
        None => (base, None),
    };
    let sep = if path.contains('?') { '&' } else { '?' };
    let mut url = format!("{path}{sep}error={}", encode_label(message));
    if let Some(f) = frag {
        url.push('#');
        url.push_str(f);
    }
    url
}

/// Build a redirect URL that carries the undo token AND the
/// label: the query goes before any `#fragment`, and joins with
/// `&` when the base already has a query. The browser's init reads
/// `?undo=` + `?undo_label=` and shows the toast, then strips
/// both. The label rides percent-encoded (see `encode_label`),
/// for the same ASCII-header reason as the response header.
pub fn undo_redirect(base: &str, token: &str, label: &str) -> String {
    undo_redirect_with_action(base, token, label, "")
}

/// v0.0.40: append the nav-highlight target (`hl=section:<id>`)
/// to a redirect URL built by the helpers above. app.ts reads it
/// on landing (like the undo params), scrolls the navbar to that
/// tree/list section and flashes its header, then strips it.
/// The value is a data-tree-id (registry id, "my-bookmarks", or
/// "my-list-<id>") — always header/URL-safe id characters.
pub fn with_hl(url: &str, hl: &str) -> String {
    match url.split_once('#') {
        Some((base, frag)) => format!("{base}&hl={hl}#{frag}"),
        None => format!("{url}&hl={hl}"),
    }
}

/// v0.0.39: like `undo_redirect`, plus the action kind
/// ("add" / "clone" / "rename" / "edit" / "drag") so the toast
/// the browser shows on landing carries the right verb and
/// confirm wording instead of the default "Deleted".
pub fn undo_redirect_with_action(base: &str, token: &str, label: &str, action: &str) -> String {
    let (path, frag) = match base.split_once('#') {
        Some((p, f)) => (p, Some(f)),
        None => (base, None),
    };
    let sep = if path.contains('?') { "&" } else { "?" };
    let mut url = format!("{path}{sep}undo={token}&undo_label={}", encode_label(label));
    if !action.is_empty() {
        url.push_str(&format!("&undo_action={action}"));
    }
    match frag {
        Some(f) => format!("{url}#{f}"),
        None => url,
    }
}

/// Insert at the original index, clamped to the end — the list
/// may have shrunk since the delete, and an out-of-range index
/// must land at the end, never panic.
fn insert_at<T>(v: &mut Vec<T>, index: usize, item: T) {
    let at = index.min(v.len());
    v.insert(at, item);
}

fn ctx_index(entry: &TrashEntry) -> usize {
    entry.context.get("index").and_then(|v| v.as_u64()).unwrap_or(u64::MAX) as usize
}

fn ctx_str<'a>(entry: &'a TrashEntry, key: &str) -> Option<&'a str> {
    entry.context.get(key).and_then(|v| v.as_str())
}

/// POST /api/undo/{token} — consume one trash entry and put the
/// item back. No login is required: the token IS the permission
/// (see the module docs). A consumed or expired token 404s; a
/// restore that cannot run (its column/tree was deleted since)
/// 400s and the entry is put BACK, so the user can retry after
/// fixing the cause instead of losing the item for good.
pub async fn undo(
    State(st): State<AppState>,
    Path(token): Path<String>,
) -> Result<Json<Value>, AppError> {
    let label = restore(&st, &token).map_err(|e| {
        let msg = e.to_string();
        if msg.contains("expired") || msg.contains("unknown token") {
            AppError::not_found(crate::i18n::t("trash.undo_expired"))
        } else {
            AppError::bad(msg)
        }
    })?;
    Ok(Json(json!({ "ok": true, "restored": label, "window_secs": UNDO_WINDOW_SECS })))
}

/// Consume the entry and restore it. Returns the label for the
/// "Restored ✓" toast.
pub fn restore(st: &AppState, token: &str) -> Result<String> {
    let data_dir = &st.cfg.data_dir;
    let mut entries = prune(data_dir, load(st));
    let Some(pos) = entries.iter().position(|e| e.token == token) else {
        bail!("unknown token");
    };
    let entry = entries.remove(pos);
    if now_unix().saturating_sub(entry.created_unix) > TRASH_TTL_SECS {
        save(st, &entries);
        let _ = fs::remove_dir_all(trash_dir(data_dir).join(token));
        bail!("undo expired");
    }
    save(st, &entries);
    match restore_entry(st, &entry) {
        Ok(()) => {
            let _ = fs::remove_dir_all(trash_dir(data_dir).join(token));
            tracing::info!("[trash] restored {} ({})", entry.kind, entry.label);
            Ok(entry.label)
        }
        Err(e) => {
            // The restore failed (its home is gone, or the item is
            // already back): put the entry back so the toast's
            // retry — or a second Undo click — still has it.
            let mut entries = load(st);
            if !entries.iter().any(|x| x.token == token) {
                entries.push(entry);
                save(st, &entries);
            }
            Err(e)
        }
    }
}

/// Copy a stashed file back, but only when the destination is
/// missing — a file re-created since the delete (a re-upload with
/// the same name) is never clobbered by the restore.
fn restore_file(st: &AppState, file: &TrashFile, dest: &FsPath) {
    let src = trash_dir(&st.cfg.data_dir).join(&file.stored);
    if dest.exists() || !src.exists() {
        return;
    }
    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Err(e) = fs::copy(&src, dest) {
        tracing::warn!("[trash] could not restore file {}: {e:#}", dest.display());
    }
}

/// The per-kind restore. Each branch re-inserts the payload
/// struct WHOLE (deserialised from the stashed JSON — every field
/// the struct has, including the original id) at its original
/// index, and refuses when an item with that id is already there
/// (a double restore must never duplicate the item).
fn restore_entry(st: &AppState, entry: &TrashEntry) -> Result<()> {
    use crate::model;
    match entry.kind.as_str() {
        "kanban-card" => {
            // v0.0.37: cards live inside a board — the stash ctx
            // carries board_id; a legacy stash without one is
            // searched for across every board by column id.
            let card: model::KanbanCard = serde_json::from_value(entry.payload.clone())?;
            let col_id = ctx_str(entry, "column_id").unwrap_or("").to_string();
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            let index = ctx_index(entry);
            st.kanban.update(|file| {
                file.normalise_boards();
                let board = if board_id.is_empty() {
                    file.boards.iter_mut().find(|b| b.columns.iter().any(|c| c.id == col_id))
                } else {
                    file.boards.iter_mut().find(|b| b.id == board_id)
                };
                let Some(board) = board else {
                    anyhow::bail!(crate::i18n::t("trash.board_for_card_gone"));
                };
                let Some(col) = board.columns.iter_mut().find(|c| c.id == col_id) else {
                    anyhow::bail!(crate::i18n::t("trash.column_for_card_gone"));
                };
                if col.cards.iter().any(|c| c.id == card.id) {
                    anyhow::bail!(crate::i18n::t("trash.card_already_back"));
                }
                insert_at(&mut col.cards, index, card);
                col.updated_at = now_iso();
                Ok(())
            })?;
        }
        "kanban-column" => {
            // v0.0.37: columns live inside a board (ctx board_id;
            // legacy stashes land in the first board).
            let col: model::KanbanColumn = serde_json::from_value(entry.payload.clone())?;
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            let index = ctx_index(entry);
            st.kanban.update(|file| {
                file.normalise_boards();
                let board = if board_id.is_empty() {
                    file.boards.first_mut()
                } else {
                    file.boards.iter_mut().find(|b| b.id == board_id)
                };
                let Some(board) = board else {
                    anyhow::bail!(crate::i18n::t("trash.board_for_column_gone"));
                };
                if board.columns.iter().any(|c| c.id == col.id) {
                    anyhow::bail!(crate::i18n::t("trash.column_already_back"));
                }
                insert_at(&mut board.columns, index, col);
                Ok(())
            })?;
        }
        "kanban-board" => {
            // v0.0.37: undo of a board DELETE — put the whole
            // board (columns + cards) back at its original slot.
            let board: model::KanbanBoard = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.kanban.update(|file| {
                file.normalise_boards();
                if file.boards.iter().any(|b| b.id == board.id) {
                    anyhow::bail!(crate::i18n::t("trash.board_already_back"));
                }
                insert_at(&mut file.boards, index, board);
                Ok(())
            })?;
        }
        "kanban-board-new" => {
            // v0.0.37: undo of a board CREATE / CLONE — the
            // "restore" removes the board that was just made.
            let board: model::KanbanBoard = serde_json::from_value(entry.payload.clone())?;
            st.kanban.update(|file| {
                file.normalise_boards();
                // v0.0.41: no "only board" guard anymore —
                // deleting the last board is allowed (the
                // kanban shows its empty state), so undoing
                // the create/clone of the only board removes
                // it and lands on that same empty state. The
                // pre-v0.0.41 bail here ("That is the only
                // board left") was the same last-board rule
                // delete_board used to enforce.
                let Some(i) = file.boards.iter().position(|b| b.id == board.id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_already_gone"));
                };
                file.boards.remove(i);
                Ok(())
            })?;
        }
        "kanban-card-new" => {
            // v0.0.39: undo of a card CREATE — remove the card
            // that was just added (ctx: board_id + column_id).
            let card: model::KanbanCard = serde_json::from_value(entry.payload.clone())?;
            let col_id = ctx_str(entry, "column_id").unwrap_or("").to_string();
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            st.kanban.update(|file| {
                file.normalise_boards();
                let board = file.boards.iter_mut().find(|b| b.id == board_id);
                let Some(board) = board else {
                    anyhow::bail!(crate::i18n::t("trash.board_gone_undo"));
                };
                let Some(col) = board.columns.iter_mut().find(|c| c.id == col_id) else {
                    anyhow::bail!(crate::i18n::t("trash.column_gone_undo"));
                };
                let Some(i) = col.cards.iter().position(|c| c.id == card.id) else {
                    anyhow::bail!(crate::i18n::t("trash.card_already_gone"));
                };
                col.cards.remove(i);
                col.updated_at = now_iso();
                Ok(())
            })?;
        }
        "kanban-column-new" => {
            // v0.0.39: undo of a column CREATE — remove the
            // column that was just added (ctx: board_id).
            let col: model::KanbanColumn = serde_json::from_value(entry.payload.clone())?;
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            st.kanban.update(|file| {
                file.normalise_boards();
                let Some(board) = file.boards.iter_mut().find(|b| b.id == board_id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_gone_undo"));
                };
                let Some(i) = board.columns.iter().position(|c| c.id == col.id) else {
                    anyhow::bail!(crate::i18n::t("trash.column_already_gone"));
                };
                board.columns.remove(i);
                Ok(())
            })?;
        }
        "kanban-board-renamed" => {
            // v0.0.39: undo of a board RENAME — the payload is
            // {"id", "title"} with the PREVIOUS title.
            let id = entry.payload.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let old_title = entry.payload.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            st.kanban.update(|file| {
                file.normalise_boards();
                let Some(b) = file.boards.iter_mut().find(|b| b.id == id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_gone_undo"));
                };
                b.title = old_title;
                Ok(())
            })?;
        }
        "kanban-card-edited" => {
            // v0.0.40: undo of a card EDIT — the payload is the
            // WHOLE previous card; put it back in place of the
            // edited one, wherever the card sits now (it may have
            // been dragged since — the edit undo restores the
            // card's fields, not its position).
            let prev: model::KanbanCard = serde_json::from_value(entry.payload.clone())?;
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            st.kanban.update(|file| {
                file.normalise_boards();
                let Some(board) = file.boards.iter_mut().find(|b| b.id == board_id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_for_card_lives_gone"));
                };
                for col in board.columns.iter_mut() {
                    if let Some(c) = col.cards.iter_mut().find(|c| c.id == prev.id) {
                        let keep_id = c.id.clone();
                        *c = prev.clone();
                        c.id = keep_id;
                        col.updated_at = now_iso();
                        return Ok(());
                    }
                }
                anyhow::bail!(crate::i18n::t("trash.card_gone_undo"));
            })?;
        }
        "kanban-card-moved" => {
            // v0.0.40: undo of a card MOVE (drag) — take the card
            // from wherever it is in the board and put it back in
            // its original column at its original index.
            let card_id = entry.payload.get("card_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            let from_col = ctx_str(entry, "from_column_id").unwrap_or("").to_string();
            let from_index = entry.context.get("from_index").and_then(|v| v.as_u64()).unwrap_or(u64::MAX) as usize;
            st.kanban.update(|file| {
                file.normalise_boards();
                let Some(board) = file.boards.iter_mut().find(|b| b.id == board_id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_for_card_lives_gone"));
                };
                let mut taken = None;
                for col in board.columns.iter_mut() {
                    if let Some(i) = col.cards.iter().position(|c| c.id == card_id) {
                        taken = Some(col.cards.remove(i));
                        col.updated_at = now_iso();
                        break;
                    }
                }
                let Some(card) = taken else {
                    anyhow::bail!(crate::i18n::t("trash.card_gone_undo"));
                };
                let Some(col) = board.columns.iter_mut().find(|c| c.id == from_col) else {
                    anyhow::bail!(crate::i18n::t("trash.column_for_card_came_gone"));
                };
                insert_at(&mut col.cards, from_index, card);
                col.updated_at = now_iso();
                Ok(())
            })?;
        }
        "kanban-column-edited" => {
            // v0.0.40: undo of a column EDIT (rename / colour) —
            // the payload is {"id", "title", "color"} with the
            // PREVIOUS values.
            let id = entry.payload.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let old_title = entry.payload.get("title").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let old_color = entry.payload.get("color").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            st.kanban.update(|file| {
                file.normalise_boards();
                let Some(board) = file.boards.iter_mut().find(|b| b.id == board_id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_for_column_lives_gone"));
                };
                let Some(col) = board.columns.iter_mut().find(|c| c.id == id) else {
                    anyhow::bail!(crate::i18n::t("trash.column_gone_undo"));
                };
                col.title = old_title;
                col.color = old_color;
                col.updated_at = now_iso();
                Ok(())
            })?;
        }
        "kanban-column-moved" => {
            // v0.0.40: undo of a column MOVE (drag) — put the
            // column back at its original index in the board.
            let col_id = entry.payload.get("column_id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let board_id = ctx_str(entry, "board_id").unwrap_or("").to_string();
            let from_index = entry.context.get("from_index").and_then(|v| v.as_u64()).unwrap_or(u64::MAX) as usize;
            st.kanban.update(|file| {
                file.normalise_boards();
                let Some(board) = file.boards.iter_mut().find(|b| b.id == board_id) else {
                    anyhow::bail!(crate::i18n::t("trash.board_for_column_lives_gone"));
                };
                let Some(i) = board.columns.iter().position(|c| c.id == col_id) else {
                    anyhow::bail!(crate::i18n::t("trash.column_gone_undo"));
                };
                let col = board.columns.remove(i);
                insert_at(&mut board.columns, from_index, col);
                Ok(())
            })?;
        }
        "tree-node-added" => {
            // v0.0.37: undo of a navbar "+" ADD — remove the node
            // that was just created, from its tree.
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let tree = ctx_str(entry, "tree").unwrap_or("bookmarks").to_string();
            crate::admin::update_nodes_pub(st, &tree, |nodes| {
                model::remove(nodes, &node.id).map(|_| ()).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.item_already_gone")))
            })?;
        }
        "tree-node-moved" => {
            // v0.0.37: undo of a navbar DRAG — move the node back
            // to its original tree / parent / index.
            let node_id = ctx_str(entry, "node_id").unwrap_or("").to_string();
            let from_tree = ctx_str(entry, "from_tree").unwrap_or("bookmarks").to_string();
            let to_tree = ctx_str(entry, "to_tree").unwrap_or("bookmarks").to_string();
            let parent_id = ctx_str(entry, "parent_id").map(|s| s.to_string());
            let index = ctx_index(entry);
            if from_tree == to_tree {
                crate::admin::update_nodes_pub(st, &from_tree, |nodes| {
                    model::place(nodes, &node_id, parent_id.as_deref(), index)
                })?;
            } else {
                let moved = {
                    let mut taken = None;
                    crate::admin::update_nodes_pub(st, &to_tree, |nodes| {
                        taken = model::remove(nodes, &node_id);
                        Ok(())
                    })?;
                    taken.ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.item_gone")))?
                };
                crate::admin::update_nodes_pub(st, &from_tree, |nodes| {
                    model::insert_at(nodes, parent_id.as_deref(), index, moved)
                })?;
            }
        }
        "board-post" => {
            let post: model::Post = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.posts.update(|file| {
                if file.posts.iter().any(|p| p.id == post.id) {
                    anyhow::bail!(crate::i18n::t("trash.post_already_back"));
                }
                insert_at(&mut file.posts, index, post);
                Ok(())
            })?;
            // Orphaned upload files stashed at delete time come
            // back too, so the restored post's images/links work.
            for f in &entry.files {
                restore_file(st, f, &st.cfg.data_dir.join("uploads").join(&f.name));
            }
        }
        "board-post-new" => {
            // v0.0.39: undo of a post CREATE — remove the post
            // that was just made.
            let post: model::Post = serde_json::from_value(entry.payload.clone())?;
            st.posts.update(|file| {
                let Some(i) = file.posts.iter().position(|p| p.id == post.id) else {
                    anyhow::bail!(crate::i18n::t("trash.post_already_gone"));
                };
                file.posts.remove(i);
                Ok(())
            })?;
        }
        "widget-new" => {
            // v0.0.39: undo of a widget CREATE / CLONE — remove
            // the widget that was just made.
            let w: model::Widget = serde_json::from_value(entry.payload.clone())?;
            st.widgets.update(|file| {
                let Some(i) = file.widgets.iter().position(|x| x.id == w.id) else {
                    anyhow::bail!(crate::i18n::t("trash.widget_already_gone"));
                };
                file.widgets.remove(i);
                Ok(())
            })?;
        }
        "copypasta-item-new" => {
            // v0.0.39: undo of a CopyPasta CREATE — remove the
            // item that was just made, and tell live pages.
            // v0.0.40: a FILE item's bytes go too (uploads and
            // duplicates stash through this kind as of this
            // release) — the copy owns its file exclusively.
            let it: model::CopyItem = serde_json::from_value(entry.payload.clone())?;
            let (id, title) = (it.id.clone(), it.title.clone());
            let file_path = if it.kind == model::CopyKind::File {
                it.filename.as_ref().map(|name| {
                    st.cfg.data_dir.join("copypasta").join("files").join(format!("{}-{}", it.id, name))
                })
            } else {
                None
            };
            st.copypasta.update(|file| {
                let Some(i) = file.items.iter().position(|x| x.id == it.id) else {
                    anyhow::bail!(crate::i18n::t("trash.item_already_gone"));
                };
                file.items.remove(i);
                Ok(())
            })?;
            if let Some(p) = file_path {
                let _ = fs::remove_file(p);
            }
            st.copypasta_events.publish(crate::events::CopyPastaEvent::deleted(&id, &title, None));
        }
        "widget" => {
            let w: model::Widget = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.widgets.update(|file| {
                if file.widgets.iter().any(|x| x.id == w.id) {
                    anyhow::bail!(crate::i18n::t("trash.widget_already_back"));
                }
                insert_at(&mut file.widgets, index, w);
                Ok(())
            })?;
        }
        "copypasta-item" => {
            let it: model::CopyItem = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            let (id, title) = (it.id.clone(), it.title.clone());
            let kind = match it.kind {
                model::CopyKind::File => "file",
                model::CopyKind::Note => "note",
            }
            .to_string();
            let filename = it.filename.clone();
            let created_at = it.created_at.clone();
            st.copypasta.update(|file| {
                if file.items.iter().any(|x| x.id == it.id) {
                    anyhow::bail!(crate::i18n::t("trash.item_already_back"));
                }
                insert_at(&mut file.items, index, it);
                Ok(())
            })?;
            for f in &entry.files {
                let dest = st.cfg.data_dir.join("copypasta").join("files").join(&f.name);
                restore_file(st, f, &dest);
            }
            st.copypasta_events.publish(crate::events::CopyPastaEvent::created(
                &id,
                &title,
                &kind,
                filename.as_deref(),
                &created_at,
                None,
            ));
        }
        "copypasta-all" => {
            let items: Vec<model::CopyItem> = serde_json::from_value(entry.payload.clone())?;
            // Keep the per-item details for the live-update below
            // (the update moves the structs into the store).
            let live: Vec<(String, String, String, Option<String>, String)> = items
                .iter()
                .map(|it| {
                    (
                        it.id.clone(),
                        it.title.clone(),
                        match it.kind {
                            model::CopyKind::File => "file".to_string(),
                            model::CopyKind::Note => "note".to_string(),
                        },
                        it.filename.clone(),
                        it.created_at.clone(),
                    )
                })
                .collect();
            st.copypasta.update(|file| {
                for it in items {
                    if !file.items.iter().any(|x| x.id == it.id) {
                        file.items.push(it);
                    }
                }
                Ok(())
            })?;
            for f in &entry.files {
                let dest = st.cfg.data_dir.join("copypasta").join("files").join(&f.name);
                restore_file(st, f, &dest);
            }
            // One "created" per restored item, so other open
            // CopyPasta tabs build the cards live (a single empty
            // event would build a broken phantom card — the client
            // renders from the event's fields).
            for (id, title, kind, filename, created_at) in live {
                st.copypasta_events.publish(crate::events::CopyPastaEvent::created(
                    &id,
                    &title,
                    &kind,
                    filename.as_deref(),
                    &created_at,
                    None,
                ));
            }
        }
        "tree-node" => {
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let tree = ctx_str(entry, "tree").unwrap_or("bookmarks").to_string();
            let parent = ctx_str(entry, "parent_id").map(|s| s.to_string());
            let index = ctx_index(entry);
            crate::admin::restore_tree_node(st, &tree, parent.as_deref(), index, node)?;
        }
        "tree" => {
            let tree_entry: model::TreeEntry = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            crate::admin::restore_tree_entry(st, index, tree_entry)?;
        }
        "tree-node-edited" => {
            // v0.0.39: undo of a node EDIT — the pre-edit node
            // replaces the edited one in place.
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let tree = ctx_str(entry, "tree").unwrap_or("bookmarks").to_string();
            crate::admin::replace_tree_node(st, &tree, node)?;
        }
        "tree-added" => {
            // v0.0.39: undo of a tree CLONE — remove the clone's
            // registry entry (its nodes live in the entry).
            let tree_entry: model::TreeEntry = serde_json::from_value(entry.payload.clone())?;
            crate::admin::remove_tree_entry_pub(st, &tree_entry.id)?;
        }
        "tree-renamed" => {
            // v0.0.39: undo of a tree RENAME — the old name returns.
            let id = entry
                .payload
                .get("id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let old_name = entry
                .payload
                .get("old_name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            crate::admin::rename_tree_entry_pub(st, &id, &old_name)?;
            // v0.0.67 (item 3): the rename modal also saves the
            // tree's Autosort box — undo restores it too (absent
            // in older stashes = leave it alone).
            if let Some(b) = entry.payload.get("old_autosort").and_then(|v| v.as_bool()) {
                let _ = st.data.update(|data| {
                    crate::model::ensure_tree_registry(&mut data.tree.trees);
                    if let Some(e) = data.tree.trees.iter_mut().find(|e| e.id == id) {
                        e.autosort = b;
                    }
                    Ok(())
                });
            }
            // v0.0.71 (item 2): the rename modal also saves the
            // tree icon — undo restores it too. The key's
            // PRESENCE is the signal (absent in older stashes =
            // leave the icon alone); a null value means the
            // tree had no stored icon (the fallback mapping).
            if let Some(old_icon) = entry.payload.get("old_icon") {
                let old_icon = old_icon.as_str().map(|s| s.to_string());
                let _ = st.data.update(|data| {
                    crate::model::ensure_tree_registry(&mut data.tree.trees);
                    if let Some(e) = data.tree.trees.iter_mut().find(|e| e.id == id) {
                        e.icon = old_icon.clone();
                    }
                    Ok(())
                });
            }
        }
        "my-node" => {
            // v0.0.39: undo of a My Bookmarks node DELETE — the
            // node goes back under its original parent, in its
            // owner's list (bookmarks.rs does the work).
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let username = ctx_str(entry, "username").unwrap_or("").to_string();
            let list = ctx_str(entry, "list").unwrap_or("default").to_string();
            let parent = ctx_str(entry, "parent_id").map(|s| s.to_string());
            let index = ctx_index(entry);
            crate::bookmarks::restore_node(st, &username, &list, parent.as_deref(), index, node)?;
        }
        "my-node-added" => {
            // v0.0.39: undo of a My Bookmarks ADD / CLONE — take
            // the node out again.
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let username = ctx_str(entry, "username").unwrap_or("").to_string();
            let list = ctx_str(entry, "list").unwrap_or("default").to_string();
            crate::bookmarks::remove_node_by_id(st, &username, &list, &node.id)?;
        }
        "my-node-edited" => {
            // v0.0.39: undo of a My Bookmarks EDIT / PIN — the
            // pre-edit node replaces the edited one in place.
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let username = ctx_str(entry, "username").unwrap_or("").to_string();
            let list = ctx_str(entry, "list").unwrap_or("default").to_string();
            crate::bookmarks::replace_node(st, &username, &list, node)?;
        }
        "my-node-moved" => {
            // v0.0.39: undo of a My Bookmarks DRAG — place the
            // node back at its original parent + slot.
            let node_id = entry
                .payload
                .get("node_id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let username = ctx_str(entry, "username").unwrap_or("").to_string();
            let list = ctx_str(entry, "list").unwrap_or("default").to_string();
            let parent = ctx_str(entry, "parent_id").map(|s| s.to_string());
            let index = ctx_index(entry);
            crate::bookmarks::place_node(st, &username, &list, &node_id, parent.as_deref(), index)?;
        }
        "my-list" => {
            // v0.0.39: undo of a My Bookmarks list DELETE — the
            // whole list (entry + node tree) comes back.
            let list: crate::bookmarks::UserBookmarkList =
                serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            crate::bookmarks::restore_list(st, list, index)?;
        }
        "my-list-added" => {
            // v0.0.39: undo of a list CLONE — remove the clone.
            let username = ctx_str(entry, "username").unwrap_or("").to_string();
            let list_id = entry
                .payload
                .get("list_id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            crate::bookmarks::remove_list_by_id(st, &username, &list_id)?;
        }
        "my-list-renamed" => {
            // v0.0.39: undo of a list RENAME — the old name returns.
            let username = ctx_str(entry, "username").unwrap_or("").to_string();
            let list = ctx_str(entry, "list").unwrap_or("default").to_string();
            let old_name = entry
                .payload
                .get("old_name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            crate::bookmarks::rename_list_to(st, &username, &list, &old_name)?;
        }
        "bookmark-list" => {
            // LEGACY (v0.0.38): a whole cloned My Bookmarks list
            // stashed as {list, bookmarks:[flat records]}. The
            // flat records become the list's root nodes.
            let mut list: crate::bookmarks::UserBookmarkList =
                serde_json::from_value(entry.payload["list"].clone())?;
            let books: Vec<crate::bookmarks::UserBookmark> =
                serde_json::from_value(entry.payload["bookmarks"].clone())?;
            let index = ctx_index(entry);
            if list.nodes.is_empty() {
                list.nodes = books.iter().map(crate::bookmarks::node_from_bookmark).collect();
            }
            crate::bookmarks::restore_list(st, list, index)?;
        }
        "bookmark" => {
            // LEGACY (pre-v0.0.39): a flat bookmark record. It
            // comes back as a root-level link node in its list.
            let b: crate::bookmarks::UserBookmark = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            let list = if b.list_id.is_empty() { "default".to_string() } else { b.list_id.clone() };
            let node = crate::bookmarks::node_from_bookmark(&b);
            crate::bookmarks::restore_node(st, &b.username, &list, None, index, node)?;
        }
        "shortcut" => {
            let s: model::Shortcut = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.site.update(|site| {
                if site.shortcuts.iter().any(|x| x.id == s.id) {
                    anyhow::bail!(crate::i18n::t("trash.shortcut_already_back"));
                }
                insert_at(&mut site.shortcuts, index, s);
                Ok(())
            })?;
        }
        "remoteshell-host" => {
            let h: model::RemoteHost = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.remoteshell.update(|file| {
                if file.hosts.iter().any(|x| x.id == h.id) {
                    anyhow::bail!(crate::i18n::t("trash.host_already_back"));
                }
                insert_at(&mut file.hosts, index, h);
                Ok(())
            })?;
        }
        "remoteshell-group" => {
            let g: model::RemoteHostGroup = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            let cleared: Vec<String> = entry
                .context
                .get("cleared_command_ids")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().filter_map(|v| v.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default();
            let gid = g.id.clone();
            st.remoteshell.update(|file| {
                if file.host_groups.iter().any(|x| x.id == g.id) {
                    anyhow::bail!(crate::i18n::t("trash.host_group_already_back"));
                }
                insert_at(&mut file.host_groups, index, g);
                // Deleting the group cleared its commands' target
                // pointers (they were kept, just untargeted) — the
                // restore re-points exactly those commands.
                for c in file.saved_commands.iter_mut().filter(|c| cleared.contains(&c.id)) {
                    if c.target_group.is_empty() {
                        c.target_group = gid.clone();
                        c.updated_at = now_iso();
                    }
                }
                Ok(())
            })?;
        }
        "remoteshell-command" => {
            let c: model::SavedCommand = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.remoteshell.update(|file| {
                if file.saved_commands.iter().any(|x| x.id == c.id) {
                    anyhow::bail!(crate::i18n::t("trash.command_already_back"));
                }
                insert_at(&mut file.saved_commands, index, c);
                Ok(())
            })?;
        }
        "user" => {
            let u: crate::auth::UserRec = serde_json::from_value(entry.payload.clone())?;
            let index = ctx_index(entry);
            st.users.update(|file| {
                if file.users.iter().any(|x| x.username == u.username) {
                    anyhow::bail!(crate::i18n::t("trash.user_already_back"));
                }
                insert_at(&mut file.users, index, u);
                Ok(())
            })?;
        }
        "backup" => {
            let name = entry.payload.get("name").and_then(|v| v.as_str()).unwrap_or("").to_string();
            crate::backup::validate_backup_name(&name)?;
            let src = trash_dir(&st.cfg.data_dir).join("backups").join(&name);
            let dest = st.cfg.data_dir.join("backups").join(&name);
            if dest.exists() {
                anyhow::bail!(crate::i18n::t("trash.backup_name_exists"));
            }
            if !src.exists() {
                anyhow::bail!(crate::i18n::t("trash.trashed_backup_gone"));
            }
            fs::rename(&src, &dest)?;
        }
        "buttonboard-tag" => {
            let tag = entry.payload.get("tag").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let nodes: Vec<(String, String)> = entry
                .payload
                .get("nodes")
                .and_then(|v| v.as_array())
                .map(|a| {
                    a.iter()
                        .filter_map(|n| {
                            Some((
                                n.get("tree")?.as_str()?.to_string(),
                                n.get("id")?.as_str()?.to_string(),
                            ))
                        })
                        .collect()
                })
                .unwrap_or_default();
            crate::apps::buttonboard::restore_tag(st, &tag, &nodes)?;
        }
        // v0.0.51 (item 5): scoped tag rename/delete undos.
        "tag-renamed" => {
            crate::apps::buttonboard::restore_tag_rename(st, &entry.payload)?;
        }
        "tag-deleted" => {
            crate::apps::buttonboard::restore_tag_delete(st, &entry.payload)?;
        }
        // ------------------------------------------------------
        // v0.0.40: the round-2 completeness kinds. One generic
        // shape per family: "…-edited" carries the WHOLE previous
        // record (restore = put it back by id), "…-new" carries
        // the created record (restore = remove it), "…-order"
        // carries the previous id order of a list.
        // ------------------------------------------------------
        "board-post-edited" => {
            let prev: model::Post = serde_json::from_value(entry.payload.clone())?;
            st.posts.update(|file| {
                let p = file.posts.iter_mut().find(|p| p.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.post_gone")))?;
                *p = prev;
                Ok(())
            })?;
        }
        "board-posts-order" => {
            let ids: Vec<String> = entry.payload.get("ids").and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default();
            st.posts.update(|file| {
                let mut ordered: Vec<model::Post> = Vec::with_capacity(file.posts.len());
                for id in &ids {
                    if let Some(i) = file.posts.iter().position(|p| &p.id == id) {
                        ordered.push(file.posts.remove(i));
                    }
                }
                ordered.append(&mut file.posts);
                file.posts = ordered;
                Ok(())
            })?;
        }
        "widget-edited" => {
            let prev: model::Widget = serde_json::from_value(entry.payload.clone())?;
            st.widgets.update(|file| {
                let w = file.widgets.iter_mut().find(|x| x.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.widget_gone")))?;
                *w = prev;
                Ok(())
            })?;
        }
        "widgets-order" => {
            let ids: Vec<String> = entry.payload.get("ids").and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default();
            st.widgets.update(|file| {
                let mut ordered: Vec<model::Widget> = Vec::with_capacity(file.widgets.len());
                for id in &ids {
                    if let Some(i) = file.widgets.iter().position(|x| &x.id == id) {
                        ordered.push(file.widgets.remove(i));
                    }
                }
                ordered.append(&mut file.widgets);
                file.widgets = ordered;
                Ok(())
            })?;
        }
        "copypasta-item-edited" => {
            let prev: model::CopyItem = serde_json::from_value(entry.payload.clone())?;
            st.copypasta.update(|file| {
                let it = file.items.iter_mut().find(|x| x.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.item_gone")))?;
                *it = prev;
                Ok(())
            })?;
        }
        "remoteshell-new" => {
            let section = ctx_str(entry, "section").unwrap_or("").to_string();
            let id = ctx_str(entry, "id").unwrap_or("").to_string();
            st.remoteshell.update(|file| {
                let removed = match section.as_str() {
                    "hosts" => file.hosts.iter().position(|x| x.id == id).map(|i| { file.hosts.remove(i); }).is_some(),
                    "host_groups" => file.host_groups.iter().position(|x| x.id == id).map(|i| { file.host_groups.remove(i); }).is_some(),
                    "commands" => file.saved_commands.iter().position(|x| x.id == id).map(|i| { file.saved_commands.remove(i); }).is_some(),
                    _ => false,
                };
                if removed { Ok(()) } else { anyhow::bail!(crate::i18n::t("trash.item_already_gone")) }
            })?;
        }
        "remoteshell-settings" => {
            // v0.0.47: undoing a RemoteShell settings save — the
            // payload is the previous scalar value (today only
            // the run timeout rides this kind; ctx names it).
            let field = ctx_str(entry, "field").unwrap_or("").to_string();
            st.remoteshell.update(|file| {
                match field.as_str() {
                    "timeout_sec" => {
                        file.timeout_sec = entry.payload.as_u64().ok_or_else(|| anyhow::anyhow!("bad timeout payload"))?;
                    }
                    _ => anyhow::bail!("unknown remoteshell settings field"),
                }
                Ok(())
            })?;
        }
        "remoteshell-edited" => {
            let section = ctx_str(entry, "section").unwrap_or("").to_string();
            st.remoteshell.update(|file| {
                match section.as_str() {
                    "hosts" => {
                        let prev: model::RemoteHost = serde_json::from_value(entry.payload.clone())?;
                        let x = file.hosts.iter_mut().find(|x| x.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.host_gone")))?;
                        *x = prev;
                    }
                    "host_groups" => {
                        let prev: model::RemoteHostGroup = serde_json::from_value(entry.payload.clone())?;
                        let x = file.host_groups.iter_mut().find(|x| x.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.group_gone")))?;
                        *x = prev;
                    }
                    "commands" => {
                        let prev: model::SavedCommand = serde_json::from_value(entry.payload.clone())?;
                        let x = file.saved_commands.iter_mut().find(|x| x.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.command_gone")))?;
                        *x = prev;
                    }
                    _ => anyhow::bail!("unknown remoteshell section"),
                }
                Ok(())
            })?;
        }
        // v0.0.50 (item 1): undo a saved-command drag-reorder —
        // the payload is the previous id order; re-sort the
        // current list by it (commands added since keep their
        // relative order at the end), the board-posts-order
        // shape.
        "remoteshell-commands-order" => {
            let ids: Vec<String> = entry.payload.get("ids").and_then(|v| serde_json::from_value(v.clone()).ok()).unwrap_or_default();
            st.remoteshell.update(|file| {
                let mut ordered: Vec<model::SavedCommand> = Vec::with_capacity(file.saved_commands.len());
                for id in &ids {
                    if let Some(i) = file.saved_commands.iter().position(|c| &c.id == id) {
                        ordered.push(file.saved_commands.remove(i));
                    }
                }
                ordered.append(&mut file.saved_commands);
                file.saved_commands = ordered;
                Ok(())
            })?;
        }
        "user-new" => {
            let username = entry.payload.get("username").and_then(|v| v.as_str()).unwrap_or("").to_string();
            st.users.update(|file| {
                let Some(i) = file.users.iter().position(|x| x.username == username) else {
                    anyhow::bail!(crate::i18n::t("trash.user_already_gone"));
                };
                file.users.remove(i);
                Ok(())
            })?;
        }
        "user-edited" => {
            // The edit may have RENAMED the account: ctx carries
            // the post-edit username to find the record by; the
            // payload (the previous record) replaces it whole,
            // restoring the old name/password/role.
            let prev: crate::auth::UserRec = serde_json::from_value(entry.payload.clone())?;
            let current = ctx_str(entry, "new_username").map(|s| s.to_string()).unwrap_or_else(|| prev.username.clone());
            st.users.update(|file| {
                let u = file.users.iter_mut().find(|x| x.username == current).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.user_gone")))?;
                *u = prev;
                Ok(())
            })?;
        }
        "shortcut-new" => {
            let id = entry.payload.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            st.site.update(|site| {
                let Some(i) = site.shortcuts.iter().position(|x| x.id == id) else {
                    anyhow::bail!(crate::i18n::t("trash.shortcut_already_gone"));
                };
                site.shortcuts.remove(i);
                Ok(())
            })?;
        }
        "shortcut-edited" => {
            let prev: model::Shortcut = serde_json::from_value(entry.payload.clone())?;
            st.site.update(|site| {
                let s = site.shortcuts.iter_mut().find(|x| x.id == prev.id).ok_or_else(|| anyhow::anyhow!(crate::i18n::t("trash.shortcut_gone")))?;
                *s = prev;
                Ok(())
            })?;
        }
        "site-config" => {
            // Undo of a Manage site-settings save (also the theme
            // default + ButtonBoard autosort, which live in the
            // same record): put the whole previous config back.
            // The site save ALSO writes the AD master switch (it
            // lives in the form), so that payload shape is
            // {"site": …, "ad": …} and both sections restore;
            // the plain shape is just the SiteConfig.
            if let Some(site_v) = entry.payload.get("site").cloned() {
                let prev: model::SiteConfig = serde_json::from_value(site_v)?;
                st.site.update(|site| {
                    *site = prev;
                    Ok(())
                })?;
                if let Some(ad_v) = entry.payload.get("ad").cloned() {
                    let prev_ad: crate::ad::AdFile = serde_json::from_value(ad_v)?;
                    st.ad.update(|ad| {
                        *ad = prev_ad;
                        Ok(())
                    })?;
                }
            } else {
                let prev: model::SiteConfig = serde_json::from_value(entry.payload.clone())?;
                st.site.update(|site| {
                    *site = prev;
                    Ok(())
                })?;
            }
        }
        // v0.0.73: undo a role-ACL matrix save — the previous
        // `access` section returns whole.
        "access-config" => {
            let prev: crate::model::AccessFile =
                serde_json::from_value(entry.payload.clone())?;
            st.access.update(|access| {
                *access = prev;
                Ok(())
            })?;
        }
        // v0.0.73: undo a tree import-over — the replaced tree
        // contents (and name/icon) return.
        "tree-imported-over" => {
            let tree_id = entry
                .payload
                .get("tree_id")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let name = entry
                .payload
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let icon = entry
                .payload
                .get("icon")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let nodes: Vec<model::Node> = serde_json::from_value(
                entry.payload.get("nodes").cloned().unwrap_or(serde_json::json!([])),
            )?;
            crate::admin::restore_imported_over(st, &tree_id, nodes, &name, icon)?;
        }
        "apps-config" => {
            let prev: Vec<model::AppEntry> = serde_json::from_value(entry.payload.clone())?;
            st.data.update(|data| {
                data.apps = prev;
                Ok(())
            })?;
        }
        // v0.0.42: undo a navbar tree-section reorder. The payload
        // is the previous ORDER (registry ids only), not the whole
        // registry: re-sorting the CURRENT registry by that order
        // restores the arrangement without resurrecting trees
        // deleted since, and trees created since keep their
        // relative places at the end.
        // v0.0.63 (item 2): undo a Manage > Trees switches
        // save (expanded-by-default + show-in-navbar +
        // show-in-buttonboard). The payload is the previous
        // switches per tree id plus the My Bookmarks triple;
        // ctx names the owner whose My switches restore.
        // This kind was stashed since v0.0.55 but had NO
        // handler — Undo on that save always answered
        // "unknown trash kind". Old payloads (expand only,
        // no ctx) restore what they carry and skip the rest.
        "trees-expand-defaults" => {
            let trees: Vec<Value> = entry
                .payload
                .get("trees")
                .and_then(|v| v.as_array().cloned())
                .unwrap_or_default();
            st.data.update(|data| {
                crate::model::ensure_tree_registry(&mut data.tree.trees);
                for t in &trees {
                    let Some(id) = t.get("id").and_then(|v| v.as_str()) else {
                        continue;
                    };
                    let Some(e) = data.tree.trees.iter_mut().find(|e| e.id == id) else {
                        continue;
                    };
                    if let Some(b) = t.get("expand_by_default").and_then(|v| v.as_bool()) {
                        e.expand_by_default = b;
                    }
                    if let Some(b) = t.get("show_in_navbar").and_then(|v| v.as_bool()) {
                        e.show_in_navbar = b;
                    }
                    if let Some(b) = t.get("show_in_buttonboard").and_then(|v| v.as_bool()) {
                        e.show_in_buttonboard = b;
                    }
                    if let Some(b) = t.get("autosort").and_then(|v| v.as_bool()) {
                        e.autosort = b;
                    }
                }
                Ok(())
            })?;
            if let Some(user) = ctx_str(entry, "username").map(|s| s.to_string()) {
                let expand = entry.payload.get("my_bookmarks").and_then(|v| v.as_bool());
                let nav = entry.payload.get("my_show_in_navbar").and_then(|v| v.as_bool());
                let bb = entry
                    .payload
                    .get("my_show_in_buttonboard")
                    .and_then(|v| v.as_bool());
                let _ = st.bookmarks.update(|file| {
                    if let Some(b) = expand {
                        crate::bookmarks::set_default_list_expand(file, &user, b);
                    }
                    if let (Some(n), Some(b)) = (nav, bb) {
                        crate::bookmarks::set_default_list_show(file, &user, n, b);
                    }
                    if let Some(b) = entry.payload.get("my_autosort").and_then(|v| v.as_bool()) {
                        crate::bookmarks::set_default_list_autosort(file, &user, b);
                    }
                    Ok(())
                });
            }
        }
        "trees-order" => {
            let ids: Vec<String> = serde_json::from_value(
                entry.payload.get("ids").cloned().unwrap_or(Value::Null),
            )?;
            st.data.update(|data| {
                data.tree.trees.sort_by_key(|t| {
                    ids.iter().position(|id| id == &t.id).unwrap_or(usize::MAX)
                });
                Ok(())
            })?;
        }
        "ad-config" => {
            let prev: crate::ad::AdFile = serde_json::from_value(entry.payload.clone())?;
            st.ad.update(|ad| {
                *ad = prev;
                Ok(())
            })?;
        }
        "dnsdhcp-config" => {
            let prev: model::DnsDhcpFile = serde_json::from_value(entry.payload.clone())?;
            st.dnsdhcp.update(|data| {
                *data = prev;
                Ok(())
            })?;
        }
        "buttonboard-tag-added" => {
            // The site tag list is the dataset's top-level `tags`
            // (not a SiteConfig field) — remove the added spelling.
            let tag = entry.payload.get("tag").and_then(|v| v.as_str()).unwrap_or("").to_string();
            st.data.update(|data| {
                data.tags.retain(|t| t != &tag);
                Ok(())
            })?;
        }
        "tree-node-to-my" => {
            // Undo of a Move-modal move INTO My Bookmarks: drop
            // the per-user copy and put the site node back at its
            // original parent/index.
            let node: model::Node = serde_json::from_value(entry.payload.clone())?;
            let tree = ctx_str(entry, "tree").unwrap_or("bookmarks").to_string();
            let parent_id = ctx_str(entry, "parent_id").map(|s| s.to_string());
            let index = ctx_index(entry);
            let user = ctx_str(entry, "my_user").unwrap_or("").to_string();
            let list = ctx_str(entry, "my_list").unwrap_or("default").to_string();
            let my_id = ctx_str(entry, "my_node_id").unwrap_or("").to_string();
            if !user.is_empty() && !my_id.is_empty() {
                let _ = crate::bookmarks::remove_node_by_id(st, &user, &list, &my_id);
            }
            crate::admin::update_nodes_pub(st, &tree, |nodes| {
                model::insert_at(nodes, parent_id.as_deref(), index, node)
            })?;
        }
        "cleanup-nodes" => {
            // Undo of the duplicate-cleaner's delete-all: every
            // stashed node goes back under its original parent at
            // its original index (entries were stashed in
            // document order; insert in ascending index order per
            // parent so the slots line up).
            let tree = ctx_str(entry, "tree").unwrap_or("bookmarks").to_string();
            let mut entries: Vec<serde_json::Value> = entry.payload.get("entries").and_then(|v| v.as_array().cloned()).unwrap_or_default();
            entries.sort_by_key(|e| e.get("index").and_then(|v| v.as_u64()).unwrap_or(0));
            for e in entries {
                let Some(node) = e.get("node").cloned() else { continue };
                let node: model::Node = serde_json::from_value(node)?;
                let parent_id = e.get("parent_id").and_then(|v| v.as_str()).map(|s| s.to_string());
                let index = e.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
                crate::admin::update_nodes_pub(st, &tree, |nodes| {
                    model::insert_at(nodes, parent_id.as_deref(), index, node)
                })?;
            }
        }
        "cleanup-my-nodes" => {
            let user = ctx_str(entry, "my_user").unwrap_or("").to_string();
            let mut entries: Vec<serde_json::Value> = entry.payload.get("entries").and_then(|v| v.as_array().cloned()).unwrap_or_default();
            entries.sort_by_key(|e| e.get("index").and_then(|v| v.as_u64()).unwrap_or(0));
            for e in entries {
                let Some(node) = e.get("node").cloned() else { continue };
                let node: model::Node = serde_json::from_value(node)?;
                let list = e.get("list").and_then(|v| v.as_str()).unwrap_or("default").to_string();
                let parent_id = e.get("parent_id").and_then(|v| v.as_str()).map(|s| s.to_string());
                let index = e.get("index").and_then(|v| v.as_u64()).unwrap_or(0) as usize;
                crate::bookmarks::restore_node(st, &user, &list, parent_id.as_deref(), index, node)?;
            }
        }
        other => anyhow::bail!("unknown trash kind {other}"),
    }
    Ok(())
}

/// Drop every expired entry now (used by the tests, and by any
/// future janitor — the lazy prune in stash/restore is the live
/// path, so a missing call here loses nothing).
#[allow(dead_code)]
pub fn prune_now(st: &AppState) {
    prune_and_save(st);
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    /// The test-AppState pattern every other module's router test
    /// uses (see admin.rs `shortcut_add_real_router_test`): a temp
    /// data dir seeded from the shipped seed file, DEV on.
    fn test_state() -> (AppState, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "ad4-undo-test-{}",
            uuid::Uuid::new_v4().as_simple()
        ));
        let cfg = crate::config::Config {
            bind: "127.0.0.1".into(),
            port: 9999,
            data_dir: dir.clone(),
            static_dir: std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("../frontend/dist"),
            dev: true,
            trust_header: None,
            remote_admins: vec![],
            remote_default_role: crate::auth::Role::User,
            admin_override: None,
            version: "test".into(),
            cleaner_fake_winrm: false,
            log_level: "test".into(),
            main_host: None,
            default_site_board: None,
        };
        let st = crate::AppState::open(cfg).expect("test AppState opens from the seed");
        (st, dir)
    }

    fn admin_cookie(st: &AppState) -> String {
        let token = st.sessions.create(crate::auth::User {
            name: "admin".into(),
            role: crate::auth::Role::Admin,
        });
        format!("{}={token}", crate::auth::SESSION_COOKIE)
    }

    /// v0.0.30 §undo-delete: the full round trip through the REAL
    /// router — delete a kanban card (all fields: contents, colour,
    /// tags, due, assignee, attachments), take the undo token from
    /// the response header, POST /api/undo/{token}, and the card is
    /// back in the same column, same slot, with every field intact.
    /// A second POST of the same token 404s (one-shot).
    #[tokio::test]
    async fn undo_round_trip_restores_kanban_card_with_all_fields() {
        let (st, dir) = test_state();
        // Seed one column + one fully-loaded card through the store.
        st.kanban
            .update(|file| {
                // v0.0.37: columns live inside boards[0] now —
                // the test seeds its column there (same intent:
                // one extra column + one fully-loaded card).
                file.normalise_boards();
                file.boards[0].columns.push(crate::model::KanbanColumn {
                    id: "col1".into(),
                    title: "Todo".into(),
                    cards: vec![crate::model::KanbanCard {
                        id: "card1".into(),
                        title: "Undo me".into(),
                        contents: "<p><strong>bold</strong> contents</p>".into(),
                        color: "#e5484d".into(),
                        tags: vec!["#example".into()],
                        due: Some("2026-12-01".into()),
                        assignee: "alice".into(),
                        attachments: vec![crate::model::CardAttachment {
                            name: "pic.png".into(),
                            url: "/uploads/pic.png".into(),
                            kind: crate::model::AttachmentKind::Image,
                        }],
                        created_at: "2026-11-30T00:00:00Z".into(),
                        updated_at: "2026-11-30T00:00:00Z".into(),
                    }],
                    color: "#3e63dd".into(),
                    updated_at: "2026-11-30T00:00:00Z".into(),
                });
                Ok(())
            })
            .unwrap();
        let cookie = admin_cookie(&st);
        let del = Request::builder()
            .method("DELETE")
            .uri("/kanban/cards/card1")
            .header("cookie", cookie.clone())
            .body(Body::empty())
            .unwrap();
        let res = crate::router(st.clone()).oneshot(del).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK, "card delete succeeds");
        let token = res
            .headers()
            .get(UNDO_TOKEN_HEADER)
            .and_then(|v| v.to_str().ok())
            .expect("delete answers with an undo token header")
            .to_string();
        let label = res
            .headers()
            .get(UNDO_LABEL_HEADER)
            .and_then(|v| v.to_str().ok())
            .expect("delete answers with an undo label header")
            .to_string();
        assert_eq!(label, "Undo%20me", "label is percent-encoded, not raw: {label}");
        // The seed ships its own columns/cards, so scope every
        // assertion to the column/card this test seeded.
        let col0 = st
            .kanban
            .get()
            .effective_boards()
            .into_iter()
            .flat_map(|b| b.columns)
            .find(|c| c.id == "col1")
            .expect("seeded column still there")
            .clone();
        assert!(col0.cards.is_empty(), "card is gone after delete");

        // Undo, with NO login cookie at all: the token is the permission.
        let undo_req = Request::builder()
            .method("POST")
            .uri(format!("/api/undo/{token}"))
            .body(Body::empty())
            .unwrap();
        let res = crate::router(st.clone()).oneshot(undo_req).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK, "undo succeeds");
        let kanban = st.kanban.get();
        let boards = kanban.effective_boards();
        let back = &boards
            .iter()
            .flat_map(|b| &b.columns)
            .find(|c| c.id == "col1")
            .expect("seeded column still there")
            .cards;
        assert_eq!(back.len(), 1, "exactly one card is back");
        let c = &back[0];
        assert_eq!(c.id, "card1", "same id, not a re-created copy");
        assert_eq!(c.title, "Undo me");
        assert_eq!(c.contents, "<p><strong>bold</strong> contents</p>", "contents intact");
        assert_eq!(c.color, "#e5484d", "colour intact");
        assert_eq!(c.tags, vec!["#example"], "tags intact");
        assert_eq!(c.due.as_deref(), Some("2026-12-01"), "due date intact");
        assert_eq!(c.assignee, "alice", "assignee intact");
        assert_eq!(c.attachments.len(), 1, "attachment intact");
        assert_eq!(c.attachments[0].url, "/uploads/pic.png");

        // One-shot: the same token again is a 404.
        let again = Request::builder()
            .method("POST")
            .uri(format!("/api/undo/{token}"))
            .body(Body::empty())
            .unwrap();
        let res = crate::router(st.clone()).oneshot(again).await.unwrap();
        assert_eq!(res.status(), StatusCode::NOT_FOUND, "a spent token 404s");
        let _ = fs::remove_dir_all(&dir);
    }

    /// The same round trip for a board post delete:
    /// the token header is present, the undo restores the post with
    /// pin + protection + tags intact, and an unknown token 404s.
    #[tokio::test]
    async fn undo_round_trip_restores_board_post() {
        let (st, dir) = test_state();
        st.posts
            .update(|file| {
                file.posts.push(crate::model::Post {
                    id: "post1".into(),
                    title: "Undo post".into(),
                    html: "<p>hello</p>".into(),
                    author: "admin".into(),
                    pinned: true,
                    protected: true,
                    tags: vec!["#example".into()],
                    created: "2026-11-30T00:00:00Z".into(),
                    updated_at: "2026-11-30T00:00:00Z".into(),
                    is_new: false,
                    new_set_at: String::new(),
                    new_duration_hours: 0,
                    expanded: false,
                });
                Ok(())
            })
            .unwrap();
        let cookie = admin_cookie(&st);
        let del = Request::builder()
            .method("DELETE")
            .uri("/panels/board/posts/post1")
            .header("cookie", cookie.clone())
            .body(Body::empty())
            .unwrap();
        let res = crate::router(st.clone()).oneshot(del).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let token = res.headers().get(UNDO_TOKEN_HEADER).unwrap().to_str().unwrap().to_string();
        assert!(
            !st.posts.get().posts.iter().any(|p| p.id == "post1"),
            "seeded post is gone after delete (the seed's own posts stay)"
        );

        // Unknown token first: 404, and it does not consume anything.
        let bad = Request::builder()
            .method("POST")
            .uri("/api/undo/00000000000000000000000000000000")
            .body(Body::empty())
            .unwrap();
        let res = crate::router(st.clone()).oneshot(bad).await.unwrap();
        assert_eq!(res.status(), StatusCode::NOT_FOUND, "unknown token 404s");

        let undo_req = Request::builder()
            .method("POST")
            .uri(format!("/api/undo/{token}"))
            .body(Body::empty())
            .unwrap();
        let res = crate::router(st.clone()).oneshot(undo_req).await.unwrap();
        assert_eq!(res.status(), StatusCode::OK);
        let posts = st.posts.get();
        let back: Vec<_> = posts.posts.iter().filter(|p| p.id == "post1").collect();
        assert_eq!(back.len(), 1, "exactly one restored post");
        assert_eq!(back[0].id, "post1");
        assert!(back[0].pinned, "pin survives the undo");
        assert!(back[0].protected, "protection survives the undo");
        assert_eq!(back[0].tags, vec!["#example"], "tags survive the undo");
        let _ = fs::remove_dir_all(&dir);
    }

    /// Labels with spaces/quotes/Unicode round-trip through the
    /// header encoding without ever producing a non-ASCII header.
    #[test]
    fn undo_label_header_encoding_is_ascii_and_reversible() {
        let enc = encode_label("Dioxus “Framework” — ünïcode");
        assert!(enc.is_ascii(), "header value must be ASCII: {enc}");
        assert_eq!(
            enc,
            "Dioxus%20%E2%80%9CFramework%E2%80%9D%20%E2%80%94%20%C3%BCn%C3%AFcode"
        );
        assert_eq!(encode_label("plain-title_1.2"), "plain-title_1.2");
    }

    /// `?undo=` joins correctly onto plain, queried and
    /// fragment-carrying redirect targets.
    #[test]
    fn undo_redirect_joins_query_and_fragment() {
        let t = "abc123";
        assert_eq!(
            undo_redirect("/copypasta", t, "My note"),
            "/copypasta?undo=abc123&undo_label=My%20note"
        );
        assert_eq!(
            undo_redirect("/admin/tree#manage-help", t, "d → go-board"),
            "/admin/tree?undo=abc123&undo_label=d%20%E2%86%92%20go-board#manage-help"
        );
        assert_eq!(
            undo_redirect("/admin/tree?x=1#frag", t, "Tree"),
            "/admin/tree?x=1&undo=abc123&undo_label=Tree#frag"
        );
    }
}




