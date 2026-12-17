

//! # Schema versioning for the JSON data files
//!
//! Every data file looks like `{ "schema_version": N, ...payload... }`.
//!
//! When you change the shape of a file:
//!   1. Add a migration function below that edits the raw `serde_json::Value`
//!      from version N to N+1.
//!   2. Append it to that file's `*_STEPS` list.
//!   3. Update the Rust struct (new fields should usually be `#[serde(default)]`).
//!
//! On startup (and whenever a file is edited on disk) old files are upgraded in
//! memory and written back automatically; the previous copy is kept in
//! `data/history/` for stores that have history enabled.
//!
//! # The upgrade contract (v0.0.74 — read this before touching steps)
//!
//! Lock's workflow is: copy `./data` from an old version to a new
//! version and start it. These are the guarantees that make that
//! safe, and every future step must keep them (the operator-facing
//! version is `notes/SCHEMA-UPGRADES.md`):
//!
//! 1. **Every old version migrates.** `AD4_STEPS[i]` upgrades
//!    schema `i+1` to `i+2`; `current_version` is `1 + len`. A
//!    dataset at ANY version from 1 to current walks the steps in
//!    order — there is no "too old, start over". Steps are never
//!    removed or reordered, even when the thing they migrated is
//!    long gone: a data dir can sit on a shelf for years.
//! 2. **Steps are exact-shape and idempotent.** A step rewrites
//!    only the exact old shape it knows (the old default string,
//!    the old key name) and leaves anything an admin customised
//!    alone. Running a step twice changes nothing the second
//!    time, so a crash mid-upgrade can simply be retried.
//! 3. **Newer is refused, never mangled.** A dataset whose
//!    `schema_version` is higher than this build understands
//!    fails to load with a clear error and the file is left
//!    byte-for-byte untouched (downgrading the program does not
//!    downgrade the data). The same guard protects sync: an old
//!    copy refuses a newer copy's dataset instead of corrupting
//!    it, which is why syncing copies upgrade together.
//! 4. **Garbage fails loudly, untouched.** A `schema_version`
//!    that is present but not a positive integer, or a dataset
//!    that is not a JSON object, is an error — never a silent
//!    guess (before v0.0.74 a non-integer version was quietly
//!    treated as v1 and every step re-ran over live data, and
//!    version 0 underflowed the step index). A *missing*
//!    `schema_version` still means v1: the very first files
//!    predate the field.
//! 5. **Unknown fields survive.** Steps edit the raw `Value`,
//!    and the store merges the typed struct back over the raw
//!    value on write (`merge_preserving_unknowns`), so a field
//!    this build does not know — from a newer build, a hand
//!    edit, a plugin — rides through an upgrade instead of
//!    being silently dropped. Missing fields read as their
//!    `#[serde(default)]`.
//! 6. **The pre-upgrade bytes are kept.** When startup migrates
//!    a file it first snapshots the old file into
//!    `data/history/admindash4/` (and the first normal save
//!    takes a system backup), so the exact pre-upgrade dataset
//!    is recoverable. Writes are atomic (temp + fsync + rename;
//!    one transaction in SQLite mode), so a crash leaves the
//!    whole old dataset or the whole new one.
//! 7. **One dataset, both storage modes.** The schema versions
//!    the dataset *content*, not the container: JSON mode and
//!    SQLite mode hold the same `schema_version` (SQLite also
//!    records it in its `meta` table), and the same steps run
//!    whichever mode is live. The SQLite *table layout* has its
//!    own version (`PRAGMA user_version` in store.rs); a layout
//!    newer than this build understands is refused the same way.
//! 8. **Side files are not schema-versioned, on purpose.**
//!    `data/sync/` (config/state/candidates), `data/storage/`
//!    (mode), history, backups, uploads and CopyPasta files are
//!    per-instance state with their own tolerant readers
//!    (serde defaults everywhere; a corrupt sync config turns
//!    sync off, it does not break boot). Sessions are in memory
//!    only. Copying the whole `./data` therefore carries
//!    everything, and each piece degrades safely on its own.
//!
//! Example (not active): rename `comments` -> `notes` on every node.
//!
//! ```ignore
//! fn tree_v1_to_v2(v: &mut Value) {
//!     fn walk(nodes: &mut Value) {
//!         for n in nodes.as_array_mut().into_iter().flatten() {
//!             if let Some(o) = n.as_object_mut() {
//!                 if let Some(c) = o.remove("comments") { o.insert("notes".into(), c); }
//!                 if let Some(ch) = o.get_mut("children") { walk(ch); }
//!             }
//!         }
//!     }
//!     if let Some(nodes) = v.get_mut("nodes") { walk(nodes); }
//! }
//! pub const TREE_STEPS: &[Step] = &[tree_v1_to_v2];
//! ```
use anyhow::{Result, bail};
use serde_json::{Value, json};

/// A migration step: upgrades the raw JSON from version `i+1` to `i+2`.
pub type Step = fn(&mut Value);

/// v1 -> v2 (v3.7): the search placeholder changed from
/// "Search everything... just start typing" to "Search everything…
/// press / to search". A changed code default alone would only reach
/// fresh installs (the file already stores the old string), so
/// this step rewrites the old text in place — but ONLY the exact old
/// default: a user who wrote their own placeholder keeps it.
/// Kept in admindash4 for a hand-restored old config: the single
/// file's own steps are AD4_STEPS (v0.0.4, four steps, current
/// version 5).
#[allow(dead_code)]
fn site_v1_to_v2(v: &mut Value) {
    const OLD: &str = "Search everything... just start typing";
    const NEW: &str = "Search everything… press / to search";
    if let Some(o) = v.as_object_mut() {
        if o.get("search_placeholder").and_then(Value::as_str) == Some(OLD) {
            o.insert("search_placeholder".into(), Value::String(NEW.into()));
        }
    }
}

#[allow(dead_code)] // exercised by the test below; see site_v1_to_v2
pub const SITE_STEPS: &[Step] = &[site_v1_to_v2];

/// v1 -> v2 (admindash4 v0.0.3): rename the bookmarks section key
/// `user_bookmarks` -> `admin_bookmarks` (the section is now called
/// "Admin Bookmarks"; the Rust type `UserBookmark` is unchanged).
/// Rename in place, never duplicate: when the new key already
/// exists the old key is simply dropped, so a file that somehow has
/// both keeps the new one.
fn ad4_v1_to_v2(v: &mut Value) {
    if let Some(o) = v.as_object_mut() {
        if let Some(old) = o.remove("user_bookmarks") {
            o.entry("admin_bookmarks").or_insert(old);
        }
    }
}

/// The two admindash3 navbar links that move out of the system tree
/// into Admin Bookmarks (v0.0.3). Matched by exact (title, url): a
/// user who made their own node with the same title but a different
/// URL keeps it in the tree.
const ADMIN_BOOKMARK_TREE_MOVES: [(&str, &str); 2] =
    [("Admindash3", "/"), ("cp/", "http://cp/")];

/// One Admin Bookmark entry built from a tree node: the node's id
/// (stable across the move), title and URL, its comments/tags when
/// present, owned by `admin`, everything else the field default.
/// (The seeded entries in `backend/seed/admindash4.json` have
/// exactly this shape.)
fn admin_bookmark_from_tree_node(node: &Value) -> Value {
    let id = node
        .get("id")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| {
            format!(
                "migrated-{}",
                node.get("title").and_then(Value::as_str).unwrap_or("bookmark")
            )
        });
    json!({
        "id": id,
        "username": "admin",
        "title": node.get("title").cloned().unwrap_or(Value::String(String::new())),
        "url": node.get("url").cloned().unwrap_or(Value::String(String::new())),
        "desc": node.get("comments").cloned().unwrap_or(Value::String(String::new())),
        "tags": node.get("tags").cloned().unwrap_or(Value::Array(vec![])),
        "pinned": false,
        "updated_at": "",
        "icon": node.get("icon").cloned().unwrap_or(Value::Null),
        "custom_icon": Value::Null,
    })
}

/// v2 -> v3 (v0.0.3): the System Bookmarks tree is the eudashboard2
/// tree ONLY — the admindash3 navbar links `Admindash3` (`/`) and
/// `cp/` (`http://cp/`) move out of the tree into `admin_bookmarks`.
/// A node moves only when no Admin Bookmark with the same URL exists
/// yet (dedup by URL); the tree node is removed either way. The
/// moved entries belong to `admin` (the seeded entries do too).
/// The two phases are separate because the tree and the bookmarks
/// are both borrowed mutably from the same object.
fn ad4_v2_to_v3(v: &mut Value) {
    let Some(o) = v.as_object_mut() else { return };
    // The v1 -> v2 rename is done by now, so a `user_bookmarks` key
    // still present at v2 is stale (e.g. a hand-merged file): drop
    // it, never merge it — Admin Bookmarks is the only live key.
    o.remove("user_bookmarks");
    // Phase 1: pull the two admindash3 nodes out of the tree (they
    // were appended top-level by the v0.0.1 import, so top-level is
    // where they live).
    let mut moved: Vec<Value> = vec![];
    if let Some(nodes) = o
        .get_mut("tree")
        .and_then(|t| t.get_mut("nodes"))
        .and_then(Value::as_array_mut)
    {
        let mut i = 0;
        while i < nodes.len() {
            let n = &nodes[i];
            let title = n.get("title").and_then(Value::as_str).unwrap_or("");
            let url = n.get("url").and_then(Value::as_str).unwrap_or("");
            if ADMIN_BOOKMARK_TREE_MOVES.contains(&(title, url)) {
                moved.push(nodes.remove(i));
                // Do not advance i: remove() shifted the next node here.
            } else {
                i += 1;
            }
        }
    }
    if moved.is_empty() {
        return;
    }
    // Phase 2: append them to Admin Bookmarks, deduped by URL.
    let ab = o
        .entry("admin_bookmarks")
        .or_insert_with(|| json!({"bookmarks": []}));
    if !ab.get("bookmarks").map(Value::is_array).unwrap_or(false) {
        if let Some(ab_obj) = ab.as_object_mut() {
            ab_obj.insert("bookmarks".into(), Value::Array(vec![]));
        }
    }
    let Some(list) = ab.get_mut("bookmarks").and_then(Value::as_array_mut) else {
        return;
    };
    for node in moved {
        let url = node.get("url").and_then(Value::as_str).unwrap_or("");
        if !list
            .iter()
            .any(|b| b.get("url").and_then(Value::as_str) == Some(url))
        {
            list.push(admin_bookmark_from_tree_node(&node));
        }
    }
}

/// v3 -> v4 (v0.0.3): the seed user `alice` is replaced by `bob`
/// (role `user`, password `bob`). An existing file that still has
/// alice loses her; bob is added when absent. `domain_users` is
/// untouched — bob was already a domain user there.
fn ad4_v3_to_v4(v: &mut Value) {
    let Some(users) = v
        .get_mut("users")
        .and_then(|u| u.get_mut("users"))
        .and_then(Value::as_array_mut)
    else {
        return;
    };
    users.retain(|u| u.get("username").and_then(Value::as_str) != Some("alice"));
    if !users
        .iter()
        .any(|u| u.get("username").and_then(Value::as_str) == Some("bob"))
    {
        users.push(json!({"username": "bob", "password": "bob", "role": "user"}));
    }
}

/// v4 -> v5 (v0.0.4): the widget `alert001` ("Plain JavaScript
/// button") must log AND alert. The v0.0.3 seed already does, but a
/// live file carried over from v0.0.1/v0.0.2 still has an old shape
/// — and the v0.0.3 fix for it lived only in
/// `apps/widgets/mod.rs::migrate_alert001`, which rewrites a CLONE on
/// every read and never touches the stored file (the v0.0.3
/// CHANGELOG's "migrate_alert001" claim was that in-memory shim,
/// not a schema step — verified: `schema.rs` had no v4->v5 step).
/// This step rewrites the STORED file on load (store.rs writes the
/// migrated value back, with a history snapshot), so the fix is
/// real and permanent.
///
/// Match: widget id `alert001` only, and only the known old shapes
/// — deliberately NOT "any js without console.log", which would
/// clobber a widget Lock edited himself (the leave-custom-alone
/// rule from widgets.rs):
///   * v0.0.1: html has an inline `onclick` that alerts (any
///     message text / quoting — the check is `onclick` + `alert(`,
///     not the exact v0.0.1 string), and js is empty or alert-only;
///   * v0.0.2: html is the plain `<button>Say hello</button>` and
///     js is empty or alert-only (an alert call with no
///     console.log, trailing semicolon aside).
/// A widget already doing both calls is untouched, and so is any
/// other shape (custom html, custom js, another id). The new
/// html/js are the single source of truth in widgets.rs
/// (ALERT001_NEW_HTML / ALERT001_NEW_JS, now in model.rs) — reused here, not
/// copied, so the two can never drift apart. Idempotent: a second
/// run sees both calls present and changes nothing.
fn ad4_v4_to_v5(v: &mut Value) {
    // v0.0.13: this step lands on the V1 shape (its own era's
    // "new" — one button, log + alert); ad4_v7_to_v8 upgrades
    // v1 -> v2 (three buttons) for files that pass through it.
    use crate::model::{ALERT001_V1_HTML as ALERT001_NEW_HTML, ALERT001_V1_JS as ALERT001_NEW_JS};
    let Some(widgets) = v
        .get_mut("widgets")
        .and_then(|w| w.get_mut("widgets"))
        .and_then(Value::as_array_mut)
    else {
        return;
    };
    for w in widgets.iter_mut() {
        let Some(o) = w.as_object_mut() else { continue };
        if o.get("id").and_then(Value::as_str) != Some("alert001") {
            continue;
        }
        let js = o
            .get("js")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        // Already correct: logs AND alerts — leave it alone.
        if js.contains("console.log(\"hello world\")") && js.contains("alert(\"hello world\")") {
            continue;
        }
        let html = o
            .get("html")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_string();
        let js_empty = js.trim().is_empty();
        let js_alert_only = {
            let t = js.trim();
            let t = t.strip_suffix(';').unwrap_or(t).trim();
            t.starts_with("alert(") && t.ends_with(')') && !t.contains("console.log")
        };
        let html_is_old_onclick = html.contains("onclick") && html.contains("alert(");
        let html_is_plain_button = html.trim() == ALERT001_NEW_HTML;
        let is_old_shape =
            (html_is_old_onclick || html_is_plain_button) && (js_empty || js_alert_only);
        if is_old_shape {
            o.insert("html".into(), Value::String(ALERT001_NEW_HTML.to_string()));
            o.insert("js".into(), Value::String(ALERT001_NEW_JS.to_string()));
        }
    }
}

/// v5 -> v6 (v0.0.5): the three-visibility-columns model replaces
/// the old per-app `enabled` flag (apps registry) + the per-app
/// `*_hidden` flags (site section) with one `visibility` object per
/// app (`apps[].visibility`: homepage / navbar_anon /
/// navbar_logged_in — see model.rs `AppVisibility`). The old keys
/// are DELETED from the stored file (site `*_hidden`, apps
/// `enabled`); serde would ignore them on read, but leaving dead
/// flags in the file would let a hand-edit "work" on one flag and
/// silently do nothing.
///
/// Mapping, per app (old `enabled` missing = true, old `*_hidden`
/// missing = false — the serde defaults the old code had):
///   * enabled=false -> all three false (OFF: route 404s for
///     everyone, contributes nothing to search).
///   * enabled=true + hidden=false -> homepage true for
///     board/widgets/links/buttonboard (the home apps), false for
///     copypasta/remoteshell/kanban; navbar_anon true,
///     navbar_logged_in true — EXCEPT remoteshell, whose
///     navbar_anon is false in BOTH old branches: Lock asked that
///     the system default hide RemoteShell when logged out, so a
///     live v0.0.4 file that had `remoteshell_hidden: false`
///     migrates to navbar_anon=false too, not true.
///   * enabled=true + hidden=true -> homepage false, navbar_anon
///     false, navbar_logged_in true (hidden from visitors' nav and
///     from home, still reachable by URL for logged-in users —
///     the route rule in model.rs).
/// An app that already carries a `visibility` object (e.g. the v1
/// seed, which ships the new shape) keeps it untouched — only its
/// stale `enabled` key is removed. Idempotent: a second run finds
/// `visibility` on every app and no old keys left, and changes
/// nothing but the version stamp.
fn ad4_v5_to_v6(v: &mut Value) {
    const HIDDEN_KEYS: [&str; 7] = [
        "links_hidden", "board_hidden", "kanban_hidden", "widgets_hidden",
        "buttonboard_hidden", "copypasta_hidden", "remoteshell_hidden",
    ];
    let site = v.get("site").cloned().unwrap_or(Value::Null);
    let hidden = |id: &str| {
        site.get(format!("{id}_hidden")).and_then(Value::as_bool).unwrap_or(false)
    };
    if let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) {
        for a in apps.iter_mut() {
            let Some(o) = a.as_object_mut() else { continue };
            if o.contains_key("visibility") {
                o.remove("enabled");
                continue;
            }
            let id = o.get("id").and_then(Value::as_str).unwrap_or("").to_string();
            let enabled = o.get("enabled").and_then(Value::as_bool).unwrap_or(true);
            let vis = if !enabled {
                json!({"homepage": false, "navbar_anon": false, "navbar_logged_in": false})
            } else if hidden(&id) || id == "remoteshell" {
                // hidden=true: off home, off the anon nav, on for
                // logged-in users. RemoteShell lands here in BOTH
                // old branches (see the doc comment above).
                json!({"homepage": false, "navbar_anon": false, "navbar_logged_in": true})
            } else {
                let homepage = matches!(id.as_str(), "board" | "widgets" | "links" | "buttonboard");
                json!({"homepage": homepage, "navbar_anon": true, "navbar_logged_in": true})
            };
            o.insert("visibility".into(), vis);
            o.remove("enabled");
        }
    }
    if let Some(site) = v.get_mut("site").and_then(Value::as_object_mut) {
        for k in HIDDEN_KEYS {
            site.remove(k);
        }
    }
}

/// v6 -> v7 (v0.0.6): the search placeholder default is now just
/// "Search…". A changed code default alone would only reach fresh
/// installs (the single file already stores the old string), so
/// this step rewrites the old text in place — but ONLY the exact
/// old default, "Search everything… press / to search": a user who
/// wrote their own placeholder keeps it. A file whose site section
/// has no placeholder at all (an old hand-made file) gets the new
/// default written in, so the stored file can never re-acquire the
/// old code default on a later write. (The code default in
/// model.rs `default_placeholder` is changed to "Search…" too; the
/// two must agree.) Idempotent: a second run finds "Search…" and
/// changes nothing.
fn ad4_v6_to_v7(v: &mut Value) {
    const OLD: &str = "Search everything… press / to search";
    const NEW: &str = "Search…";
    let Some(site) = v.get_mut("site").and_then(Value::as_object_mut) else {
        return;
    };
    match site.get("search_placeholder").and_then(Value::as_str) {
        None => {
            site.insert("search_placeholder".into(), Value::String(NEW.into()));
        }
        Some(s) if s == OLD => {
            site.insert("search_placeholder".into(), Value::String(NEW.into()));
        }
        Some(_) => {} // a custom placeholder is never touched
    }
}

/// v7 -> v8 (v0.0.13): the widget examples refresh + two new
/// defaults, all one-time and all in the established style
/// (exact-shape matches only — a hand-edited widget or setting
/// the user changed away from these shapes is untouched, and
/// re-running the step changes nothing):
///   * `clock001` still carrying the exact shipped triple
///     (CLOCK001_OLD_*) gets the hardened script/CSS
///     (CLOCK001_NEW_*: addEventListener, r.ok check, console
///     logging, red-while-busy button, spinner that hides).
///   * `alert001` in the v1 shape (one "Say hello" button +
///     ALERT001_V1_JS) becomes the three-button hello1/2/3
///     shape (ALERT001_NEW_*).
///   * `async001` (the async POST + sleep example) is appended
///     when no widget with that id exists.
///   * `site.navbar_position` "top" (the old default) becomes
///     "left" — Lock's new default. A file with no key gets
///     "left" written in. (If you deliberately ran top, set it
///     back in Manage after this one upgrade; it will not flip
///     again.)
///   * the `buttonboard` app's `visibility.homepage` true (the
///     old default) becomes false — the home page shows the
///     Message Board and Widgets sections by default, not the
///     ButtonBoard. Same one-time deal.
fn ad4_v7_to_v8(v: &mut Value) {
    use crate::model::{
        ALERT001_NEW_HTML, ALERT001_NEW_JS, ALERT001_V1_HTML, ALERT001_V1_JS, ASYNC001_CSS,
        ASYNC001_HEIGHT, ASYNC001_HTML, ASYNC001_ID, ASYNC001_JS, ASYNC001_TITLE,
        CLOCK001_NEW_CSS, CLOCK001_NEW_HTML, CLOCK001_NEW_JS, CLOCK001_OLD_CSS, CLOCK001_OLD_HTML,
        CLOCK001_OLD_JS,
    };
    if let Some(widgets) = v
        .get_mut("widgets")
        .and_then(|w| w.get_mut("widgets"))
        .and_then(Value::as_array_mut)
    {
        let mut has_async = false;
        for w in widgets.iter_mut() {
            let Some(o) = w.as_object_mut() else { continue };
            match o.get("id").and_then(Value::as_str) {
                Some("clock001") => {
                    let is_old = o.get("html").and_then(Value::as_str) == Some(CLOCK001_OLD_HTML)
                        && o.get("css").and_then(Value::as_str) == Some(CLOCK001_OLD_CSS)
                        && o.get("js").and_then(Value::as_str) == Some(CLOCK001_OLD_JS);
                    if is_old {
                        o.insert("html".into(), Value::String(CLOCK001_NEW_HTML.to_string()));
                        o.insert("css".into(), Value::String(CLOCK001_NEW_CSS.to_string()));
                        o.insert("js".into(), Value::String(CLOCK001_NEW_JS.to_string()));
                    }
                }
                Some("alert001") => {
                    let is_v1 = o.get("html").and_then(Value::as_str) == Some(ALERT001_V1_HTML)
                        && o.get("js").and_then(Value::as_str) == Some(ALERT001_V1_JS);
                    if is_v1 {
                        o.insert("html".into(), Value::String(ALERT001_NEW_HTML.to_string()));
                        o.insert("js".into(), Value::String(ALERT001_NEW_JS.to_string()));
                    }
                }
                Some(id) if id == ASYNC001_ID => has_async = true,
                _ => {}
            }
        }
        if !has_async {
            widgets.push(json!({
                "id": ASYNC001_ID,
                "title": ASYNC001_TITLE,
                "owner": "admin",
                "height": ASYNC001_HEIGHT,
                "html": ASYNC001_HTML,
                "css": ASYNC001_CSS,
                "js": ASYNC001_JS,
                "commands": [],
            }));
        }
    }
    if let Some(site) = v.get_mut("site").and_then(Value::as_object_mut) {
        match site.get("navbar_position").and_then(Value::as_str) {
            None => {
                site.insert("navbar_position".into(), Value::String("left".into()));
            }
            Some("top") => {
                site.insert("navbar_position".into(), Value::String("left".into()));
            }
            Some(_) => {} // a deliberate "left" (or anything else) stays
        }
    }
    if let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) {
        for a in apps.iter_mut() {
            let Some(o) = a.as_object_mut() else { continue };
            if o.get("id").and_then(Value::as_str) != Some("buttonboard") {
                continue;
            }
            if let Some(vis) = o.get_mut("visibility").and_then(Value::as_object_mut) {
                if vis.get("homepage").and_then(Value::as_bool) == Some(true) {
                    vis.insert("homepage".into(), Value::Bool(false));
                }
            }
        }
    }
}

/// v0.0.14: the ButtonBoard becomes the Administrative tree.
///   * `buttonboard.groups` are converted to `admin_tree.nodes`
///     (only when `admin_tree` is absent or empty — a file that
///     already has an Administrative tree keeps it): each group
///     becomes a folder node whose children are its entries, with
///     title / url / tags / comments / secret carried over and
///     divider entries becoming divider nodes. Node ids are fresh
///     (the store's normalize pass guarantees uniqueness). The
///     `buttonboard` key is then REMOVED — the app, its home
///     section and its search block are gone from the code.
///   * the `buttonboard` row is removed from `apps`.
///   * the `links` app's `visibility.homepage` true becomes
///     false — the same one-time default flip v7 -> v8 did for
///     the ButtonBoard: a fresh home page shows the Message Board
///     and Widgets only. (Tick it back on Manage and it stays.)
fn ad4_v8_to_v9(v: &mut Value) {
    let has_admin_tree = v
        .get("admin_tree")
        .and_then(|t| t.get("nodes"))
        .and_then(Value::as_array)
        .map(|a| !a.is_empty())
        .unwrap_or(false);
    if let Some(bb) = v.get("buttonboard").cloned() {
        if !has_admin_tree {
            let mut nodes: Vec<Value> = vec![];
            if let Some(groups) = bb.get("groups").and_then(Value::as_array) {
                for g in groups {
                    let mut children: Vec<Value> = vec![];
                    if let Some(entries) = g.get("entries").and_then(Value::as_array) {
                        for e in entries {
                            let mut n = serde_json::Map::new();
                            n.insert("id".into(), json!(crate::model::new_id()));
                            n.insert(
                                "title".into(),
                                json!(e.get("title").and_then(Value::as_str).unwrap_or("")),
                            );
                            if e.get("kind").and_then(Value::as_str) == Some("divider") {
                                n.insert("kind".into(), json!("divider"));
                            } else {
                                if let Some(u) = e.get("url").and_then(Value::as_str).filter(|u| !u.is_empty()) {
                                    n.insert("url".into(), json!(u));
                                }
                                if let Some(t) = e.get("tags").and_then(Value::as_array).filter(|t| !t.is_empty()) {
                                    n.insert("tags".into(), Value::Array(t.clone()));
                                }
                                if let Some(c) = e.get("comments").and_then(Value::as_str).filter(|c| !c.is_empty()) {
                                    n.insert("comments".into(), json!(c));
                                }
                                if let Some(sec) = e.get("secret").and_then(Value::as_str).filter(|x| !x.is_empty()) {
                                    n.insert("secret".into(), json!(sec));
                                }
                            }
                            children.push(Value::Object(n));
                        }
                    }
                    let mut gnode = serde_json::Map::new();
                    gnode.insert("id".into(), json!(crate::model::new_id()));
                    gnode.insert(
                        "title".into(),
                        json!(g.get("title").and_then(Value::as_str).unwrap_or("")),
                    );
                    gnode.insert("children".into(), Value::Array(children));
                    nodes.push(Value::Object(gnode));
                }
            }
            v.as_object_mut()
                .map(|o| o.insert("admin_tree".into(), json!({ "nodes": nodes })));
        }
    }
    if let Some(o) = v.as_object_mut() {
        o.remove("buttonboard");
    }
    if let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) {
        apps.retain(|a| a.get("id").and_then(Value::as_str) != Some("buttonboard"));
        for a in apps.iter_mut() {
            let Some(o) = a.as_object_mut() else { continue };
            if o.get("id").and_then(Value::as_str) != Some("links") {
                continue;
            }
            if let Some(vis) = o.get_mut("visibility").and_then(Value::as_object_mut) {
                if vis.get("homepage").and_then(Value::as_bool) == Some(true) {
                    vis.insert("homepage".into(), Value::Bool(false));
                }
            }
        }
    }
}

/// v9 -> v10 (v0.0.16): the seed operator account is renamed
/// `bob` -> `sas` with password "operator" (Lock's call: the
/// board is login-gated from this version, and `sas` is the
/// account that posts/edits day to day). Three cases:
///   * no `sas` yet: `bob` is renamed; the password becomes
///     "operator" — unless bob's password was customised away
///     from the seed default "bob", which is kept.
///   * `sas` exists AND a `bob` with the DEFAULT password is
///     still around: that bob is the seed leftover (the v3->v4
///     step re-adds him to any old file, including a fresh seed
///     import that already carries sas) — he is removed.
///   * `sas` exists and bob's password was customised: a real
///     account — left completely alone.
fn ad4_v9_to_v10(v: &mut Value) {
    let Some(users) = v
        .get_mut("users")
        .and_then(|u| u.get_mut("users"))
        .and_then(Value::as_array_mut)
    else {
        return;
    };
    let is = |u: &Value, name: &str| u.get("username").and_then(Value::as_str) == Some(name);
    let bob_default_pw = users
        .iter()
        .find(|u| is(u, "bob"))
        .map(|u| u.get("password").and_then(Value::as_str) == Some("bob"))
        .unwrap_or(false);
    if users.iter().any(|u| is(u, "sas")) {
        if bob_default_pw {
            users.retain(|u| !is(u, "bob"));
        }
        return;
    }
    for u in users.iter_mut() {
        if is(u, "bob") {
            if let Some(o) = u.as_object_mut() {
                o.insert("username".into(), json!("sas"));
                if bob_default_pw {
                    o.insert("password".into(), json!("operator"));
                }
            }
        }
    }
}

/// admindash4: the single file's steps. v0.0.1 started at version 1
/// with no migrations; v0.0.3 adds three (current version 4):
/// v1->v2 renames `user_bookmarks` to `admin_bookmarks`, v2->v3
/// moves the Admindash3/cp/ nodes out of the tree into Admin
/// Bookmarks, v3->v4 replaces the seed user `alice` with `bob`.
/// v0.0.4 adds a fourth (current version 5): v4->v5 rewrites the
/// old alert-only `alert001` widget in place (see ad4_v4_to_v5).
/// v0.0.5 adds a fifth (current version 6): v5->v6 replaces the
/// per-app `enabled` + `*_hidden` flags with `apps[].visibility`
/// (see ad4_v5_to_v6).
/// v0.0.6 adds a sixth (current version 7): v6->v7 rewrites the
/// old search-placeholder default "Search everything… press / to
/// search" to "Search…" (see ad4_v6_to_v7).
/// v0.0.13 adds a seventh (current version 8): v7->v8 refreshes
/// the widget examples (clock001 hardened, alert001 three
/// buttons, async001 appended), flips the navbar default to
/// left and the ButtonBoard home default to off (see
/// ad4_v7_to_v8).
/// v0.0.14 adds an eighth (current version 9): v8->v9 converts
/// the ButtonBoard into the Administrative tree and removes the
/// ButtonBoard app/section, and flips the Links home default to
/// off (see ad4_v8_to_v9).
/// v0.0.16 adds a ninth (current version 10): v9->v10 renames the
/// seed operator account `bob` to `sas` and sets its password to
/// "operator" (see ad4_v9_to_v10).
/// v0.0.20 adds a tenth (current version 11): v10->v11 re-adds the
/// Button Board app row as a tree visualiser (see ad4_v10_to_v11).
/// v0.0.23 adds an eleventh (current version 12): v11->v12
/// normalises the apps registry (one row per id, canonical
/// `buttonboard` id) and turns the Button Board's "Navbar
/// (without logon)" OFF once — Lock's default: the board is not
/// shown in the navbar until you log in (see ad4_v11_to_v12).
/// v0.0.27 adds a twelfth (current version 13): v12->v13 creates
/// the trees registry (`tree.trees`: Bookmarks + Administrative)
/// and leaves every node untouched — the "New!" flag fields are
/// serde defaults, so old nodes load flag-free (see
/// ad4_v12_to_v13).
/// v0.0.27 also adds a thirteenth (current version 14): v13->v14
/// appends the dns-dhcp-cleaner apps row (the webapp-as-a-page
/// template example) for existing installs, the same pattern the
/// v10->v11 step used for the Button Board row (see
/// ad4_v13_to_v14). A file that already has the row — or an admin
/// who deleted it on purpose — is left alone.
/// v0.0.28 adds a fourteenth (current version 15): v14->v15 adds
/// the empty `widget_history` section (see ad4_v14_to_v15) — the
/// history itself is imported at open time, not here, because a
/// Value-level step cannot read `data/widget-history.json`.
/// v0.0.28 adds a fifteenth (current version 16): v15->v16 adds
/// the empty `backup_meta` section (see ad4_v15_to_v16).
/// v0.0.28 adds a sixteenth (current version 17): v16->v17 adds
/// the `dns_dhcp` section — the full DNS/DHCP Cleaner config
/// (placeholder values only, see ad4_v16_to_v17) — and turns the
/// AD page's `cleaner_enabled` switch on for existing installs
/// (a missing field defaults on in AdFile too; the step writes it
/// explicitly so the shipped file states it).
/// v0.0.29 adds a seventeenth (current version 18): v17->v18 sets
/// the AD/DNS master flag (`ad.ad_tools_enabled`) from the
/// cleaner's current enabled state for existing installs (see
/// ad4_v17_to_v18); a file that already carries the flag — the
/// fresh seed ships it OFF — is never rewritten.
/// v0.0.30 adds an eighteenth (current version 19): v18->v19
/// renames each kanban card's `desc` to `contents` (rich text)
/// and adds a `color` key to every card and column (see
/// ad4_v18_to_v19); a file that already carries `contents` is
/// never rewritten.
/// v0.0.32 adds a nineteenth (current version 20): v19->v20
/// stores the cleaner baseline RECORDS in `dns_dhcp.baseline`
/// (see ad4_v19_to_v20) — the per-zone counts and the Excel
/// backup need the rows, not just the totals, and a file that
/// only carries counts reads with empty record vecs (serde
/// defaults) but states nothing about which zones were found.
/// The step writes the empty keys in explicitly, so a migrated
/// file states "fetched, no records stored" instead of leaving
/// the reader to guess.
/// v0.0.33 adds a twentieth (current version 21): v20->v21
/// rewrites a stored `site.favicon_url` of exactly
/// "/static/icons/home.svg" (the old code default) to
/// "/static/favicon.ico" (see ad4_v20_to_v21) — changing the
/// code default alone cannot reach a live file, because the
/// store persists the whole struct (serde defaults included)
/// on first boot, so every existing install already stores
/// the old default explicitly. Any other value — a custom
/// upload, a deliberately picked built-in icon — is never
/// touched.
/// v0.0.34 adds a twenty-first (current version 22): v21->v22
/// rewrites a stored `site.favicon_url` of exactly
/// "/static/favicon.ico" (the v0.0.33 default) to
/// "/static/favicon.png" (see ad4_v21_to_v22) — same reason:
/// Lock's live file stores the ICO URL explicitly, and the
/// PNG at a new URL is the fix for Brave still showing a
/// globe (a new URL forces every browser to treat the icon
/// as brand-new, bypassing any stale favicon-DB mapping for
/// the old URL).
/// v0.0.37 adds a twenty-second (current version 23): v22->v23
/// wraps a single-board kanban (`kanban.columns`) into
/// `kanban.boards[0]` ("Main Board") for multiple boards (see
/// ad4_v22_to_v23).
/// v0.0.38 adds a twenty-third (current version 24): v23->v24
/// is tree/bookmark-list hygiene for the navbar tree headers —
/// the `tree.trees` registry is made whole at the JSON level
/// (both built-ins present, named, with their flags) and
/// `admin_bookmarks.lists` (the per-user cloned bookmark lists)
/// is created empty when absent (see ad4_v23_to_v24).
/// v0.0.39 adds a twenty-fourth (current version 25): v24->v25
/// converts My Bookmarks from flat per-user bookmark records
/// into real Node trees inside `admin_bookmarks.lists[].nodes`
/// (see ad4_v24_to_v25).
/// v0.0.42 adds a twenty-fifth (current version 26): v25->v26
/// gives the file a top-level `trash` section — the undo trash's
/// new home now that `data/trash.json` is retired into the
/// single file (see ad4_v25_to_v26 and store.rs
/// `import_legacy_trash`, which moves a legacy file's entries
/// into this section at open). The Rust
/// model already defaults both, so this step changes no live
/// behaviour; it makes old files self-describing for the
/// standalone migrator and for hand inspection.
/// (The old per-file `*_STEPS` lists are gone with the per-file
/// stores; `SITE_STEPS` stays because its one migration is still
/// exercised by the test below, and because a hand-restored old
/// an old file can still arrive through a backup restore.)

/// v0.0.20: re-introduce the Button Board app as a visualiser over
/// the Bookmarks + Administrative trees (the old ButtonBoard *data*
/// stays in admin_tree; this is only the app registry row + route).
fn ad4_v10_to_v11(v: &mut Value) {
    let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) else {
        return;
    };
    if apps.iter().any(|a| a.get("id").and_then(Value::as_str) == Some("buttonboard")) {
        return;
    }
    apps.push(json!({
        "id": "buttonboard",
        "name": "Button Board",
        "route": "/buttonboard",
        "visibility": {
            "homepage": false,
            // v0.0.23: hidden from the navbar until login, by
            // default (was `true` in v0.0.20; Lock's call).
            "navbar_anon": false,
            "navbar_logged_in": true
        },
        // v0.0.36 §6: order 0, not 7 — a row re-added here has
        // NO saved order to keep, and the shipped default is
        // ButtonBoard first, so it sorts strictly first without
        // touching (or tying with) any other row's order. An
        // existing row is never re-ordered by any step.
        "order": 0
    }));
}

/// v0.0.23: normalise the apps registry and set Lock's Button
/// Board default. Two jobs:
///
/// 1. ONE row per app id. A file that picked up a duplicate row
///    (or an id spelled with different case, e.g. `buttonBoard`)
///    along the way makes Manage render one row while
///    `AppEntry::visibility` reads the FIRST match — the two can
///    disagree, which is how "I ticked Shown on homepage and it
///    never showed" happens. Rows are deduplicated by lowercased
///    id (first row wins, its id canonicalised to the lowercase
///    spelling) and a missing `buttonboard` row is re-added with
///    the current defaults.
/// 2. The Button Board's `navbar_anon` is set false ONCE (this
///    step runs a single time per file): the board stays out of
///    the navbar until login, unless the admin turns it back on
///    in Manage afterwards — that later choice is never undone,
///    because the step never runs again.
fn ad4_v11_to_v12(v: &mut Value) {
    let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) else {
        return;
    };
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    apps.retain(|a| {
        let Some(id) = a.get("id").and_then(Value::as_str) else {
            return false;
        };
        seen.insert(id.to_lowercase())
    });
    for a in apps.iter_mut() {
        if let Some(id) = a.get("id").and_then(Value::as_str) {
            let lower = id.to_lowercase();
            if lower != id {
                a["id"] = json!(lower);
            }
        }
    }
    if !apps.iter().any(|a| a.get("id").and_then(Value::as_str) == Some("buttonboard")) {
        apps.push(json!({
            "id": "buttonboard",
            "name": "Button Board",
            "route": "/buttonboard",
            "visibility": { "homepage": false, "navbar_anon": false, "navbar_logged_in": true },
            // v0.0.36 §6: order 0 — see ad4_v10_to_v11 above: a
            // re-added row has no saved order, and the shipped
            // default is ButtonBoard first.
            "order": 0
        }));
    }
    for a in apps.iter_mut() {
        if a.get("id").and_then(Value::as_str) == Some("buttonboard") {
            if let Some(vis) = a.get_mut("visibility") {
                vis["navbar_anon"] = json!(false);
            }
        }
    }
}

/// v0.0.27 (v12 -> v13): the trees registry + the "New!" flag.
///   * `tree.trees` is created when missing: the two built-in
///     entries (Bookmarks -> `tree`, Administrative -> `admin_tree`).
///     An existing registry is kept as-is (names, clones) and only
///     repaired by `ensure_tree_registry`'s rules — the two
///     built-ins present, deduped by id. NO node is touched: the
///     New! fields (`is_new` / `new_set_at` /
///     `new_duration_hours`) are serde defaults (false / "" / 0),
///     so old nodes load with no flag and nothing is wiped — the
///     step does not need to visit a single node to prove that,
///     and the test below asserts a node's title/url/tags survive
///     the migration byte-for-byte.
///   * Idempotent: a second run finds the registry already there
///     and changes nothing but the version stamp.
fn ad4_v12_to_v13(v: &mut Value) {
    let Some(o) = v.as_object_mut() else { return };
    let tree = o
        .entry("tree")
        .or_insert_with(|| json!({"nodes": []}));
    let Some(t) = tree.as_object_mut() else { return };
    let trees = t
        .entry("trees")
        .or_insert_with(|| json!([]));
    let Some(list) = trees.as_array_mut() else { return };
    let mut have_bookmarks = false;
    let mut have_admin = false;
    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    list.retain(|e| {
        let Some(id) = e.get("id").and_then(Value::as_str) else {
            return false;
        };
        if id == crate::model::TREE_BOOKMARKS_ID {
            have_bookmarks = true;
        }
        if id == crate::model::TREE_ADMIN_ID {
            have_admin = true;
        }
        seen.insert(id.to_string())
    });
    // Repair a built-in entry that lost its nodes_key / name
    // (a hand edit), without touching its other fields.
    for e in list.iter_mut() {
        let Some(eo) = e.as_object_mut() else { continue };
        let id = eo.get("id").and_then(Value::as_str).unwrap_or("");
        let (name, key) = match id {
            crate::model::TREE_BOOKMARKS_ID => ("Bookmarks", "tree"),
            crate::model::TREE_ADMIN_ID => ("Administrative", "admin_tree"),
            _ => continue,
        };
        eo.insert("builtin".into(), Value::Bool(true));
        if eo.get("nodes_key").and_then(Value::as_str).unwrap_or("").is_empty() {
            eo.insert("nodes_key".into(), json!(key));
        }
        if eo.get("name").and_then(Value::as_str).unwrap_or("").trim().is_empty() {
            eo.insert("name".into(), json!(name));
        }
    }
    if !have_bookmarks {
        list.insert(
            0,
            json!({"id": crate::model::TREE_BOOKMARKS_ID, "name": "Bookmarks", "builtin": true, "nodes_key": "tree", "nodes": []}),
        );
    }
    if !have_admin {
        let at = if list.len() > 1 { 1 } else { list.len() };
        list.insert(
            at,
            json!({"id": crate::model::TREE_ADMIN_ID, "name": "Administrative", "builtin": true, "nodes_key": "admin_tree", "nodes": []}),
        );
    }
}

/// v0.0.73 (v35 -> v36): role ACL. Three things, once:
///   1. Every local account gains `group`, mapped from its old
///      role (admin->admin, editor->power, user->none) — the
///      mapping that preserves today's effective access (see
///      auth::access_default). An account that already carries a
///      valid group keeps it (and its role is re-synced to it).
///   2. The top-level `access` section is created with the
///      shipped matrix defaults when absent. An existing section
///      is kept as-is (missing rows read as defaults at runtime).
///   3. `admin2` (password `admin2`, admin group — the seed
///      convention, like admin/admin) is added when no account
///      of that name exists, Lock's fallback "just incase admin1
///      doesnt work". It runs once: deleting admin2 afterwards
///      sticks, because the step never runs again on a v36 file.
/// Older admindash4 copies refuse a v36 dataset (the schema guard
/// in `migrate`), so syncing copies must all move to v0.0.73.
fn ad4_v35_to_v36(v: &mut Value) {
    let Some(o) = v.as_object_mut() else { return };
    if !o.contains_key("access") {
        // v0.0.74: write the v36 (v0.0.73) defaults explicitly,
        // NOT AccessFile::default() — defaults move over time,
        // and a step must reproduce its own era. The v36->v37
        // step then sees an untouched column and moves it to
        // the new defaults (with a truthful log), instead of
        // mistaking this step's fresh matrix for a customised
        // one. Same end state, honest history.
        let col = |g: crate::model::Group| {
            let mut m = serde_json::Map::new();
            for (app, _) in crate::model::ACCESS_APPS {
                m.insert(
                    app.to_string(),
                    json!(crate::model::access_default_v36(g, app)),
                );
            }
            Value::Object(m)
        };
        o.insert(
            "access".into(),
            json!({
                "power": col(crate::model::Group::Power),
                "none": col(crate::model::Group::None),
            }),
        );
    }
    let users = o
        .entry("users".to_string())
        .or_insert_with(|| json!({"users": []}));
    let Some(list) = users.get_mut("users").and_then(Value::as_array_mut) else {
        return;
    };
    for u in list.iter_mut() {
        let Some(uo) = u.as_object_mut() else { continue };
        let existing = uo
            .get("group")
            .and_then(Value::as_str)
            .and_then(crate::model::Group::parse);
        let group = existing.unwrap_or_else(|| {
            crate::model::Group::from_role(
                uo.get("role")
                    .and_then(Value::as_str)
                    .and_then(crate::model::Role::parse)
                    .unwrap_or(crate::model::Role::User),
            )
        });
        uo.insert("group".into(), json!(group.label()));
        uo.insert("role".into(), json!(group.role().label()));
    }
    if !list
        .iter()
        .any(|u| u.get("username").and_then(Value::as_str) == Some("admin2"))
    {
        list.push(json!({
            "username": "admin2",
            "password": "admin2",
            "role": "admin",
            "group": "admin"
        }));
    }
}

/// v0.0.74 (v36 -> v37): Lock's tightened role defaults.
/// Three things, once:
///
/// 1. **Matrix columns that were never customised move to the
///    new defaults** (power = Message Board + Kanban only,
///    none = read-only everywhere; see
///    `model::access_default`). The rule per column (power,
///    none), deliberately conservative — the app never
///    silently overwrites an admin's matrix:
///      * column absent (or the whole `access` section
///        absent): write the new defaults. A missing key
///        already *reads* as the shipped default at runtime,
///        so this only makes the file say what it does.
///      * column present and its EFFECTIVE values (stored
///        value, or the v36 default where a key is missing)
///        equal the v0.0.73 defaults for every webapp: it was
///        never touched, so replace it wholesale with the
///        new defaults. This is how Lock's "power should be
///        read-only except board/kanban" reaches an existing
///        install that never opened the matrix.
///      * column differs from the v0.0.73 defaults anywhere:
///        an admin customised it — leave it byte-for-byte and
///        log that fact. Their matrix wins over the new
///        defaults, forever (the step runs once).
///    Unknown keys inside a column (a future webapp row, a
///    hand-added note) make the column "customised" only if
///    they are booleans for known apps that differ; unknown
///    keys themselves are preserved either way — the wholesale
///    replace above rebuilds the known rows and keeps any
///    extra keys it found.
/// 2. **`sas` becomes a power user** (Lock: "make sure the
///    sas user is power user"). Only from the none group —
///    if an admin already made sas power, nothing changes;
///    if they made sas an admin, this step does NOT silently
///    demote them (that would be a lockout-grade surprise).
///    Password untouched. If no `sas` account exists at all
///    it is added once with the seed password (`operator`,
///    power group) — the admin2 precedent; deleting it
///    afterwards sticks because the step never runs again.
/// 3. **A `none`/`none` account is added** (none group) when
///    no account of that name exists, so the read-only-
///    everywhere group has a login to try. An existing
///    `none` account is left completely alone (password and
///    group are the admin's business).
///
/// `editor` stays in the power group, so by the new defaults
/// editor can no longer edit trees/widgets — only board +
/// kanban. That is the stated consequence of Lock's model
/// (power = board/kanban); an admin who wants editor editing
/// trees again ticks power→Navbar in Manage, or moves editor
/// to the admin group. Datasets upgrading from v35 or older
/// pass through v35->v36 first, which creates `access` with
/// the v36 defaults of its era — so this step sees an
/// untouched column and moves it to the new defaults, the
/// same path a v36 dataset takes.
fn ad4_v36_to_v37(v: &mut Value) {
    use crate::model::{ACCESS_APPS, AccessFile, Group, access_default, access_default_v36};
    let Some(o) = v.as_object_mut() else { return };
    // 1. Matrix columns.
    if !o.contains_key("access") {
        if let Ok(val) = serde_json::to_value(AccessFile::default()) {
            o.insert("access".into(), val);
        }
    }
    if let Some(access) = o.get_mut("access").and_then(Value::as_object_mut) {
        for (key, group) in [("power", Group::Power), ("none", Group::None)] {
            let untouched = match access.get(key).and_then(Value::as_object) {
                None => true, // absent column reads as defaults
                Some(col) => ACCESS_APPS.iter().all(|(app, _)| {
                    let effective = col
                        .get(*app)
                        .and_then(Value::as_bool)
                        .unwrap_or_else(|| access_default_v36(group, app));
                    effective == access_default_v36(group, app)
                }),
            };
            if untouched {
                // Rebuild the known rows with the new defaults,
                // preserving any unknown keys already there.
                let mut col = access
                    .get(key)
                    .and_then(Value::as_object)
                    .cloned()
                    .unwrap_or_default();
                for (app, _) in ACCESS_APPS {
                    col.insert(app.to_string(), json!(access_default(group, app)));
                }
                access.insert(key.into(), Value::Object(col));
            } else {
                tracing::info!(
                    "[migrate] v36->v37: the {key} column of the role-access matrix was customized under v0.0.73 — leaving it exactly as the admin set it (new defaults NOT applied to {key})"
                );
            }
        }
    }
    // 2 + 3. sas -> power, none/none account.
    let users = o
        .entry("users".to_string())
        .or_insert_with(|| json!({"users": []}));
    let Some(list) = users.get_mut("users").and_then(Value::as_array_mut) else {
        return;
    };
    let mut have_sas = false;
    let mut have_none = false;
    for u in list.iter_mut() {
        let Some(uo) = u.as_object_mut() else { continue };
        match uo.get("username").and_then(Value::as_str) {
            Some("sas") => {
                have_sas = true;
                let group = uo
                    .get("group")
                    .and_then(Value::as_str)
                    .and_then(Group::parse)
                    .unwrap_or_else(|| {
                        Group::from_role(
                            uo.get("role")
                                .and_then(Value::as_str)
                                .and_then(crate::model::Role::parse)
                                .unwrap_or(crate::model::Role::User),
                        )
                    });
                if group == Group::None {
                    uo.insert("group".into(), json!("power"));
                    uo.insert("role".into(), json!("editor"));
                }
            }
            Some("none") => have_none = true,
            _ => {}
        }
    }
    if !have_sas {
        list.push(json!({
            "username": "sas",
            "password": "operator",
            "role": "editor",
            "group": "power"
        }));
    }
    if !have_none {
        list.push(json!({
            "username": "none",
            "password": "none",
            "role": "user",
            "group": "none"
        }));
    }
}

/// v0.0.76 (v37 -> v38): board posts gain `expanded` — the
/// per-post "show fully expanded" checkbox (item 1). The step
/// is deliberately tiny and conservative, like every step:
/// a post that lacks the key gains `"expanded": false` (the
/// one-line default every existing post already renders as),
/// a post that already carries a boolean keeps it exactly, and
/// a non-boolean value (hand-edited garbage) becomes `false`
/// instead of failing the typed
/// load. Nothing else in the dataset is touched; unknown
/// fields elsewhere survive as always.
fn ad4_v37_to_v38(v: &mut Value) {
    let Some(posts) = v
        .get_mut("posts")
        .and_then(|p| p.get_mut("posts"))
        .and_then(Value::as_array_mut)
    else {
        return;
    };
    for post in posts.iter_mut() {
        let Some(o) = post.as_object_mut() else { continue };
        match o.get("expanded") {
            None => {
                o.insert("expanded".into(), json!(false));
            }
            Some(Value::Bool(_)) => {}
            Some(_) => {
                o.insert("expanded".into(), json!(false));
            }
        }
    }
}

pub const AD4_STEPS: &[Step] = &[ad4_v1_to_v2, ad4_v2_to_v3, ad4_v3_to_v4, ad4_v4_to_v5, ad4_v5_to_v6, ad4_v6_to_v7, ad4_v7_to_v8, ad4_v8_to_v9, ad4_v9_to_v10, ad4_v10_to_v11, ad4_v11_to_v12, ad4_v12_to_v13, ad4_v13_to_v14, ad4_v14_to_v15, ad4_v15_to_v16, ad4_v16_to_v17, ad4_v17_to_v18, ad4_v18_to_v19, ad4_v19_to_v20, ad4_v20_to_v21, ad4_v21_to_v22, ad4_v22_to_v23, ad4_v23_to_v24, ad4_v24_to_v25, ad4_v25_to_v26, ad4_v26_to_v27, ad4_v27_to_v28, ad4_v28_to_v29, ad4_v29_to_v30, ad4_v30_to_v31, ad4_v31_to_v32, ad4_v32_to_v33, ad4_v33_to_v34, ad4_v34_to_v35, ad4_v35_to_v36, ad4_v36_to_v37, ad4_v37_to_v38];

/// v0.0.55 adds a thirty-first (current version 31): v30->v31
/// adds the "Mark as new!" triple to board posts and widgets and
/// the `expand_by_default` default to the trees registry (see
/// ad4_v30_to_v31). v0.0.56 adds a thirty-second (current
/// version 32): v31->v32 writes the per-tree sidebar `icon`
/// onto every registry entry (see ad4_v31_to_v32).
/// v0.0.63 adds a thirty-third (current version 33):
/// v32->v33 writes the per-tree "show in navbar" /
/// "show in buttonboard" switches (see ad4_v32_to_v33).
/// v0.0.67 adds a thirty-fourth (current version 34):
/// v33->v34 adds the Sync apps row (all visibility off),
/// renumbers webapp order to Lock's sequence, turns the
/// autosort masters + per-tree switches on, and cleans the
/// widget hide-JS-preview flag (see ad4_v33_to_v34).
/// v0.0.68 adds a thirty-fifth (current version 35):
/// v34->v35 renumbers webapp order so the DNS/DHCP Cleaner
/// sits before Sync (see ad4_v34_to_v35). No new fields —
/// the step exists so the new default order is applied
/// exactly once to existing files, like v33->v34 did.
/// v0.0.52 (v29 -> v30, item 6): URL nodes gain
/// `open_in_iframe` ("Open in iframe" — clicks load the URL
/// in the in-app frame view). The field is serde-defaulted
/// (absent = false) and skip-serialized when false, so a v29
/// file loads unchanged; this step exists to advance the
/// version and to keep stored files clean by the same rule
/// the save path enforces (`Node::apply_kind_icon_invariant`):
/// the key survives ONLY as `true` on a link-kind node that
/// carries a non-empty URL. A hand-edited `false`, a
/// non-boolean, or the flag on a folder/divider/JS node is
/// removed — the stored file then says exactly what the
/// renderer will do. Walks every node collection
/// (`tree.nodes`, cloned trees' `nodes`, `admin_tree.nodes`,
/// My Bookmarks lists' `nodes`), recursively. Idempotent: a
/// second run finds nothing to remove.
fn ad4_v29_to_v30(v: &mut Value) {
    fn walk(nodes: &mut Value) {
        let Some(arr) = nodes.as_array_mut() else { return };
        for n in arr.iter_mut() {
            let Some(o) = n.as_object_mut() else { continue };
            if o.contains_key("open_in_iframe") {
                let kind = o.get("kind").and_then(Value::as_str).unwrap_or("link");
                let url = o.get("url").and_then(Value::as_str).unwrap_or("");
                let keep = kind == "link"
                    && !url.trim().is_empty()
                    && o.get("open_in_iframe") == Some(&Value::Bool(true));
                if !keep {
                    o.remove("open_in_iframe");
                }
            }
            if let Some(ch) = o.get_mut("children") {
                walk(ch);
            }
        }
    }
    if let Some(tree) = v.get_mut("tree") {
        if let Some(nodes) = tree.get_mut("nodes") {
            walk(nodes);
        }
        if let Some(trees) = tree.get_mut("trees").and_then(Value::as_array_mut) {
            for t in trees.iter_mut() {
                if let Some(nodes) = t.get_mut("nodes") {
                    walk(nodes);
                }
            }
        }
    }
    if let Some(nodes) = v.get_mut("admin_tree").and_then(|t| t.get_mut("nodes")) {
        walk(nodes);
    }
    if let Some(lists) = v
        .get_mut("admin_bookmarks")
        .and_then(|ab| ab.get_mut("lists"))
        .and_then(Value::as_array_mut)
    {
        for l in lists.iter_mut() {
            if let Some(nodes) = l.get_mut("nodes") {
                walk(nodes);
            }
        }
    }
}

/// v0.0.55 (v30 -> v31, items 2, 3 and 5 — ONE migration for
/// all three, because they all add serde-defaulted fields to
/// the same file):
///
///   * Items 2–3: board posts (`posts[].*`) and widgets
///     (`widgets.widgets[].*`) gain the navbar "Mark as new!"
///     triple — `is_new` / `new_set_at` / `new_duration_hours`
///     (see model.rs `NEW_DURATIONS`). The fields are
///     serde-defaulted (absent = no flag), so a v30 file loads
///     unchanged and this step writes nothing for a well-formed
///     flag. It DOES clean a malformed one: a non-boolean
///     `is_new`, a non-string `new_set_at`, or a non-number
///     `new_duration_hours` would fail the whole file's
///     deserialisation, so the offending key is removed (the
///     flag reads as off afterwards — the safe default, and
///     the render path would have hidden such a flag anyway).
///     A `new_set_at` that does not parse as RFC 3339 is left
///     alone: it deserialises fine and the expiry check treats
///     it as inactive, so the badge never shows.
///   * Item 5: the trees registry (`tree.trees[]`) gains
///     `expand_by_default` per tree. The Bookmarks entry gets
///     `true` written in ONLY when the key is absent (the
///     v12 -> v13 step built the registry without it, and the
///     serde default is false) — an entry that already carries
///     the key, true or false, is a choice and is never
///     rewritten. Administrative, clones and My Bookmarks
///     lists keep the absent/false default (closed). A
///     non-boolean value is removed, so the file still loads.
///
/// Idempotent: a second run finds the Bookmarks key present
/// and no malformed flags, and changes nothing but the version
/// stamp. Unknown fields are never touched.
fn ad4_v30_to_v31(v: &mut Value) {
    fn clean_new_flag(o: &mut serde_json::Map<String, Value>) {
        if let Some(f) = o.get("is_new") {
            if !f.is_boolean() {
                o.remove("is_new");
            }
        }
        if let Some(f) = o.get("new_set_at") {
            if !f.is_string() {
                o.remove("new_set_at");
            }
        }
        if let Some(f) = o.get("new_duration_hours") {
            if !f.is_u64() {
                o.remove("new_duration_hours");
            }
        }
    }
    if let Some(posts) = v
        .get_mut("posts")
        .and_then(|p| p.get_mut("posts"))
        .and_then(Value::as_array_mut)
    {
        for p in posts.iter_mut() {
            if let Some(o) = p.as_object_mut() {
                clean_new_flag(o);
            }
        }
    }
    if let Some(widgets) = v
        .get_mut("widgets")
        .and_then(|w| w.get_mut("widgets"))
        .and_then(Value::as_array_mut)
    {
        for w in widgets.iter_mut() {
            if let Some(o) = w.as_object_mut() {
                clean_new_flag(o);
            }
        }
    }
    if let Some(trees) = v
        .get_mut("tree")
        .and_then(|t| t.get_mut("trees"))
        .and_then(Value::as_array_mut)
    {
        for t in trees.iter_mut() {
            let Some(o) = t.as_object_mut() else { continue };
            if let Some(f) = o.get("expand_by_default") {
                if !f.is_boolean() {
                    o.remove("expand_by_default");
                }
            }
            // Fill in the missing default for Bookmarks only —
            // and only when the key is absent (see above).
            if o.get("id").and_then(Value::as_str) == Some(crate::model::TREE_BOOKMARKS_ID)
                && !o.contains_key("expand_by_default")
            {
                o.insert("expand_by_default".into(), Value::Bool(true));
            }
        }
    }
}

/// v0.0.56 (v31 -> v32, items 2/5): per-tree sidebar icon.
/// `TreeEntry.icon` is the Lucide name the user picks when a
/// tree is created ("+ New Tree" requires one); before this
/// the sidebar hardcoded the icon (bookmark for Bookmarks and
/// its clones, shield for Administrative). This step writes
/// those same values onto every registry entry that lacks a
/// string `icon` — a non-string value is removed first, so the
/// file still loads. An entry that already carries an icon
/// (e.g. one created in v0.0.56 and then restored onto an older
/// file) is never rewritten. Clones keep "bookmark", the same
/// icon they rendered with before.
///
/// Idempotent: a second run finds every entry already carrying
/// a string icon and changes nothing but the version stamp.
/// Unknown fields are never touched.
fn ad4_v31_to_v32(v: &mut Value) {
    if let Some(trees) = v
        .get_mut("tree")
        .and_then(|t| t.get_mut("trees"))
        .and_then(Value::as_array_mut)
    {
        for t in trees.iter_mut() {
            let Some(o) = t.as_object_mut() else { continue };
            match o.get("icon") {
                Some(f) if f.is_string() => {}
                Some(_) => {
                    o.remove("icon");
                }
                None => {}
            }
            if !o.contains_key("icon") {
                let icon = if o.get("id").and_then(Value::as_str) == Some(crate::model::TREE_ADMIN_ID) {
                    "shield"
                } else {
                    "bookmark"
                };
                o.insert("icon".into(), Value::String(icon.to_string()));
            }
        }
    }
}

/// v0.0.63 (v32 -> v33, item 2): per-tree display switches.
/// Every registry entry (`tree.trees[]`) gains
/// `show_in_navbar` + `show_in_buttonboard`, and every
/// My Bookmarks DEFAULT list (`admin_bookmarks.lists[]` with
/// id "default") gains the same pair. The defaults Lock
/// asked for, written ONLY when a key is absent (an explicit
/// boolean — e.g. a v33 file restored onto v32 data — is a
/// choice and is never rewritten; a non-boolean is removed
/// first so the file still loads):
///
///   * Bookmarks: shown in both (true / true).
///   * Administrative: hidden in both (false / false) — it
///     stays one tick away in Manage > Trees, and search /
///     Manage editing are untouched (display, not access).
///   * A custom tree (cloned or newly created before this
///     version): shown in both. It was visible yesterday;
///     hiding a tree the admin built, without asking, would
///     look like data loss. (A clone made FROM NOW ON
///     inherits its source tree's switches instead — see
///     model.rs `clone_tree_entry`.)
///   * My Bookmarks (each user's default list): hidden in
///     both. Cloned lists are not written: the default
///     list's switches govern every list the owner has
///     (bookmarks.rs `default_list_show`).
///
/// Idempotent: a second run finds every key present and
/// changes nothing but the version stamp. Unknown fields
/// are never touched.
fn ad4_v32_to_v33(v: &mut Value) {
    fn fill(o: &mut serde_json::Map<String, Value>, shown: bool) {
        for key in ["show_in_navbar", "show_in_buttonboard"] {
            match o.get(key) {
                Some(f) if f.is_boolean() => {}
                Some(_) => {
                    o.remove(key);
                    o.insert(key.into(), Value::Bool(shown));
                }
                None => {
                    o.insert(key.into(), Value::Bool(shown));
                }
            }
        }
    }
    if let Some(trees) = v
        .get_mut("tree")
        .and_then(|t| t.get_mut("trees"))
        .and_then(Value::as_array_mut)
    {
        for t in trees.iter_mut() {
            let Some(o) = t.as_object_mut() else { continue };
            // Only the Administrative built-in starts hidden;
            // Bookmarks and every custom tree start shown.
            let shown = o.get("id").and_then(Value::as_str)
                != Some(crate::model::TREE_ADMIN_ID);
            fill(o, shown);
        }
    }
    if let Some(lists) = v
        .get_mut("admin_bookmarks")
        .and_then(|ab| ab.get_mut("lists"))
        .and_then(Value::as_array_mut)
    {
        for l in lists.iter_mut() {
            let Some(o) = l.as_object_mut() else { continue };
            if o.get("id").and_then(Value::as_str) == Some("default") {
                fill(o, false);
            }
        }
    }
}

/// v0.0.67 (v33 -> v34, items 1, 2, 3, 5, 6 — ONE migration,
/// because they all add serde-defaulted fields to the same
/// file):
///
///   * Item 2+6: the apps registry gains a "sync" row (route
///     /sync) with ALL FOUR visibility boxes off — Lock's
///     default, like the DNS/DHCP Cleaner. The boxes only
///     control the navbar entry; /sync stays admin-only
///     regardless (it shows the shared token). An existing
///     sync row (hand-added, or restored from a newer file)
///     keeps its visibility — only its place in the order is
///     renumbered. Every known webapp's `order` is renumbered
///     to Lock's sequence (model::NAV_APP_ORDER: Button Board,
///     CopyPasta, Message Board, Widgets, Kanban, RemoteShell,
///     Links, Sync — Manage renders after the apps); the
///     DNS/DHCP Cleaner and unknown apps keep their relative
///     order after Sync. The apps ARRAY is re-sorted to match,
///     so array order and `order` fields agree, as the drag
///     write path keeps them. Order stays user-configurable
///     afterwards — this is the new default, applied once.
///   * Item 3: autosort defaults ON, as Lock asked. The two
///     masters (`site.autosort` = ButtonBoard, new
///     `site.autosort_navbar` = navbar) are set true, every
///     registry tree gains `autosort: true` when absent, and
///     every My Bookmarks DEFAULT list likewise. A non-boolean
///     autosort value is removed first so the file loads. An
///     explicit per-tree false (a newer file restored onto
///     v33 data) is a choice and is kept; the masters are set
///     true even when `site.autosort` was explicitly false —
///     that is the requested new default, and one tick in
///     Manage (or on the ButtonBoard page) turns it back off,
///     restoring the manual order, which autosort never
///     rewrites.
///   * Item 5: widgets gain `hide_js_preview`. Absent = false
///     (existing cards keep showing their preview), so nothing
///     is written for a well-formed widget; a non-boolean is
///     removed so the file still loads.
///   * Item 1: `site.canonical_host` is serde-defaulted
///     (absent = unset); a non-string is removed.
///
/// Idempotent: a second run finds the sync row present, the
/// order already Lock's sequence, and every switch present.
/// Unknown fields are never touched.
fn ad4_v33_to_v34(v: &mut Value) {
    // --- items 2 + 6: sync row + webapp order ---
    if let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) {
        if !apps
            .iter()
            .any(|a| a.get("id").and_then(Value::as_str).is_some_and(|id| id.eq_ignore_ascii_case("sync")))
        {
            apps.push(json!({
                "id": "sync",
                "name": "Sync",
                "route": "/sync",
                "visibility": {
                    "homepage_anon": false,
                    "homepage_user": false,
                    "navbar_anon": false,
                    "navbar_logged_in": false
                },
                "order": 8
            }));
        }
        // Stable sort: known webapps in Lock's sequence first,
        // everything else (cleaner, unknown) after, keeping
        // its previous relative order.
        apps.sort_by_key(|a| {
            let id = a.get("id").and_then(Value::as_str).unwrap_or("");
            crate::model::NAV_APP_ORDER
                .iter()
                .position(|k| k.eq_ignore_ascii_case(id))
                .unwrap_or(usize::MAX)
        });
        for (i, a) in apps.iter_mut().enumerate() {
            if let Some(o) = a.as_object_mut() {
                o.insert("order".into(), json!(i + 1));
            }
        }
    }
    // --- items 1 + 3: site masters + canonical host ---
    if let Some(site) = v.get_mut("site").and_then(Value::as_object_mut) {
        site.insert("autosort".into(), Value::Bool(true));
        site.insert("autosort_navbar".into(), Value::Bool(true));
        if let Some(f) = site.get("canonical_host") {
            if !f.is_string() {
                site.remove("canonical_host");
            }
        }
    }
    // --- item 3: per-tree autosort, default on ---
    fn fill_autosort(o: &mut serde_json::Map<String, Value>) {
        match o.get("autosort") {
            Some(f) if f.is_boolean() => {}
            Some(_) => {
                o.remove("autosort");
                o.insert("autosort".into(), Value::Bool(true));
            }
            None => {
                o.insert("autosort".into(), Value::Bool(true));
            }
        }
    }
    if let Some(trees) = v
        .get_mut("tree")
        .and_then(|t| t.get_mut("trees"))
        .and_then(Value::as_array_mut)
    {
        for t in trees.iter_mut() {
            if let Some(o) = t.as_object_mut() {
                fill_autosort(o);
            }
        }
    }
    if let Some(lists) = v
        .get_mut("admin_bookmarks")
        .and_then(|ab| ab.get_mut("lists"))
        .and_then(Value::as_array_mut)
    {
        for l in lists.iter_mut() {
            if let Some(o) = l.as_object_mut() {
                if o.get("id").and_then(Value::as_str) == Some("default") {
                    fill_autosort(o);
                }
            }
        }
    }
    // --- item 5: widget hide-JS-preview flag cleanup ---
    if let Some(widgets) = v
        .get_mut("widgets")
        .and_then(|w| w.get_mut("widgets"))
        .and_then(Value::as_array_mut)
    {
        for w in widgets.iter_mut() {
            if let Some(o) = w.as_object_mut() {
                if let Some(f) = o.get("hide_js_preview") {
                    if !f.is_boolean() {
                        o.remove("hide_js_preview");
                    }
                }
            }
        }
    }
}

/// v0.0.68 (v34 -> v35, item 4): webapp order. Lock moved
/// the DNS/DHCP Cleaner ahead of Sync: Button Board,
/// CopyPasta, Message Board, Widgets, Kanban, RemoteShell,
/// Links, DNS/DHCP Cleaner, Sync, Manage (Manage renders
/// after the registry). This step renumbers the stored
/// `order` fields to model::NAV_APP_ORDER and re-sorts the
/// apps array to match, so array order and `order` fields
/// agree. Unknown apps keep their relative order after
/// Sync. Visibility, names, routes and unknown fields are
/// never touched, and the order stays user-configurable
/// afterwards — this is the new default, applied once.
/// Idempotent: a second run finds the order already right.
/// A file with no apps array (or a non-array) is left alone;
/// default_apps shapes it at load.
fn ad4_v34_to_v35(v: &mut Value) {
    if let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) {
        // If a hand-edited file lost the Sync row, put it back
        // (all-off, like v33->v34) so the order below is the
        // full sequence; an existing row keeps its visibility.
        if !apps
            .iter()
            .any(|a| a.get("id").and_then(Value::as_str).is_some_and(|id| id.eq_ignore_ascii_case("sync")))
        {
            apps.push(json!({
                "id": "sync",
                "name": "Sync",
                "route": "/sync",
                "visibility": {
                    "homepage_anon": false,
                    "homepage_user": false,
                    "navbar_anon": false,
                    "navbar_logged_in": false
                },
                "order": 9
            }));
        }
        apps.sort_by_key(|a| {
            let id = a.get("id").and_then(Value::as_str).unwrap_or("");
            crate::model::NAV_APP_ORDER
                .iter()
                .position(|k| k.eq_ignore_ascii_case(id))
                .unwrap_or(usize::MAX)
        });
        for (i, a) in apps.iter_mut().enumerate() {
            if let Some(o) = a.as_object_mut() {
                o.insert("order".into(), json!(i + 1));
            }
        }
    }
}

/// v0.0.49 (v28 -> v29, item 7 part B): folder kind integrity.
/// The node editor's kind defaults (folder ⟹ the "folder"
/// icon + no URL) were only ever enforced by parts of the
/// create path, so stored files can hold folder-shaped nodes
/// that break them. This step normalises FOLDERS ONLY, in
/// every node collection (`tree.nodes`, `admin_tree.nodes`,
/// cloned trees' `nodes` in the registry, and My Bookmarks
/// lists' `nodes`), recursively:
///
///   * A folder is a `kind: "link"` node (or a node with no
///     `kind` key — the serde default is link) that either has
///     no URL (empty / absent / null) or has children. A
///     folder carrying a `url` gets the key REMOVED (folders
///     never carry a URL — the save path enforces the same
///     invariant from v0.0.49 on).
///   * A folder whose `icon` is missing / null / empty gains
///     `"folder"` — unless it carries a `custom_icon`, which
///     already wins at render time.
///   * URL nodes (a link node WITH a url and NO children) are
///     NEVER touched: a URL node whose icon says "folder" may
///     be a deliberate manual pick, and intent is unknowable
///     from the file, so it stays exactly as stored. Divider
///     and JS nodes are likewise untouched.
///
/// Idempotent: a second run finds every folder already
/// carrying the folder icon and no URL, and changes nothing
/// but the version stamp. (v29 also carries the RemoteShell
/// saved-command `saved_at`/`tags` fields — those are
/// serde-defaulted at load and need no step here.)
fn ad4_v28_to_v29(v: &mut Value) {
    fn walk(nodes: &mut Value) {
        let Some(arr) = nodes.as_array_mut() else { return };
        for n in arr.iter_mut() {
            let Some(o) = n.as_object_mut() else { continue };
            let kind = o.get("kind").and_then(Value::as_str).unwrap_or("link");
            if kind == "link" {
                let has_children = o
                    .get("children")
                    .and_then(Value::as_array)
                    .is_some_and(|c| !c.is_empty());
                let url = o.get("url").and_then(Value::as_str).unwrap_or("");
                let is_folder = url.is_empty() || has_children;
                if is_folder {
                    if !url.is_empty() {
                        o.remove("url");
                    }
                    let icon_empty = o
                        .get("icon")
                        .and_then(Value::as_str)
                        .map(|s| s.is_empty())
                        .unwrap_or(true);
                    let custom_empty = o
                        .get("custom_icon")
                        .and_then(Value::as_str)
                        .map(|s| s.is_empty())
                        .unwrap_or(true);
                    if icon_empty && custom_empty {
                        o.insert("icon".into(), json!("folder"));
                    }
                }
            }
            if let Some(ch) = o.get_mut("children") {
                walk(ch);
            }
        }
    }
    if let Some(tree) = v.get_mut("tree") {
        if let Some(nodes) = tree.get_mut("nodes") {
            walk(nodes);
        }
        if let Some(trees) = tree.get_mut("trees").and_then(Value::as_array_mut) {
            for t in trees.iter_mut() {
                if let Some(nodes) = t.get_mut("nodes") {
                    walk(nodes);
                }
            }
        }
    }
    if let Some(nodes) = v.get_mut("admin_tree").and_then(|t| t.get_mut("nodes")) {
        walk(nodes);
    }
    if let Some(lists) = v
        .get_mut("admin_bookmarks")
        .and_then(|ab| ab.get_mut("lists"))
        .and_then(Value::as_array_mut)
    {
        for l in lists.iter_mut() {
            if let Some(nodes) = l.get_mut("nodes") {
                walk(nodes);
            }
        }
    }
}

/// v0.0.47 (v27 -> v28): the RemoteShell run timeout becomes
/// data. Until now the per-command kill time was a hard-coded
/// 15 s constant in remoteshell.rs (`TIMEOUT_SEC`), so a script
/// that legitimately sleeps longer (Figa's `sleep 600`) could
/// never finish. The value now lives in the file as
/// `remoteshell.timeout_sec` (seconds), editable from the
/// RemoteShell page's step 3. This step only guarantees the key
/// exists, with the historical default 15 — an existing value
/// (a hand-edited file, a newer backup restored onto this code)
/// is kept untouched, and readers clamp to 1..=3600, so no value
/// this step can meet is invalid. A file with no `remoteshell`
/// section at all is untouched (the serde default covers it).
/// Idempotent: a second run finds the key and changes nothing
/// but the version stamp.
fn ad4_v27_to_v28(v: &mut Value) {
    let Some(rs) = v.get_mut("remoteshell").and_then(Value::as_object_mut) else {
        return;
    };
    rs.entry("timeout_sec".to_string()).or_insert_with(|| json!(15));
}

/// v0.0.45 (v26 -> v27): app visibility becomes a clean 2x2 —
/// place (Homepage / Navbar) x audience (logged out / logged
/// in). The old single `visibility.homepage` box bundled both
/// audiences; this step splits it: `homepage_anon` and
/// `homepage_user` both take the old value, and the old key is
/// removed. A row that already carries the new keys (a
/// hand-edited file) keeps them; a row with no `homepage` key
/// at all is untouched (the serde wire shape defaults missing
/// flags to visible). Idempotent: a second run finds no
/// `homepage` key and changes nothing but the version stamp.
fn ad4_v26_to_v27(v: &mut Value) {
    let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) else {
        return;
    };
    for app in apps.iter_mut() {
        let Some(vis) = app.get_mut("visibility").and_then(Value::as_object_mut) else {
            continue;
        };
        if let Some(old) = vis.remove("homepage") {
            vis.entry("homepage_anon".to_string()).or_insert_with(|| old.clone());
            vis.entry("homepage_user".to_string()).or_insert(old);
        }
    }
}

/// v0.0.42 (v25 -> v26): the undo trash moves into the single
/// file. Until now the trash's entries lived in their own
/// `data/trash.json`, written by trash.rs outside the store —
/// the last JSON dataset outside admindash4.json, and the reason
/// a backup could silently miss pending undos (Figa's question:
/// "do we need trashcan.json really? I was hoping ALL JSON DATA
/// could be in admindash4.json"). This step only guarantees the
/// top-level `trash` key exists (an empty array); the ENTRIES
/// are moved by the store at open (`import_legacy_trash` reads
/// the retired file(s), merges by token, renames the file to
/// `.migrated`), because a schema step sees only this file's
/// JSON, never the directory. Idempotent: a file that already
/// has the key keeps it untouched.
fn ad4_v25_to_v26(v: &mut Value) {
    let Some(o) = v.as_object_mut() else {
        return;
    };
    o.entry("trash".to_string()).or_insert_with(|| json!([]));
}

/// v0.0.34 (v21 -> v22): the tab favicon stops being the ICO
/// and becomes a plain PNG at a NEW URL. The v0.0.33 ICO
/// ("/static/favicon.ico", PNG-compressed entries) was measured
/// working in the sandbox — stock Chromium 157 and real Brave
/// 158, fresh and upgrade profiles, default Shields: every run
/// fetched it, decoded it, and stored it in the profile's
/// Favicons DB — yet Lock's Brave still shows a globe while
/// Firefox shows the icon, so the cause lives in his
/// long-lived profile (or his Brave version), not in the file.
/// A PNG at a new URL fixes both halves without diagnosing his
/// profile: PNG is decoded identically by every browser's
/// favicon path (no ICO-container decoding at all), and the new
/// URL forces every browser to treat the icon as brand-new —
/// fresh fetch, fresh icon_id, fresh mapping — bypassing any
/// stale mapping the profile holds for the ICO URL. This step
/// rewrites ONLY that exact string (plus an empty string,
/// which `validate_favicon_url` in admin.rs already normalises
/// to the default on any save, so "" was never a deliberate
/// choice). Any other value is left alone: a custom upload
/// ("/uploads/favicons/…") and any other deliberately picked
/// built-in icon are the admin's choice — the step cannot tell
/// an ICO the admin picked on purpose from one the default
/// baked in, so it rewrites the exact old-default string and
/// the ICO stays pickable in Manage afterwards (validate
/// accepts it as an explicit value). A file with no `site`
/// section, or a `site` with no `favicon_url` key, is untouched
/// (the new serde default covers it). Idempotent: a second run
/// finds the PNG (or a custom value) and changes nothing but
/// the version stamp.
/// v0.0.37 (v22 -> v23): kanban gains multiple boards. A file
/// whose `kanban` still has the single-board shape
/// (`kanban.columns`) is wrapped: those columns become the first
/// board (`id: "main"`, `title: "Main Board"`) under
/// `kanban.boards`, and `columns` is removed. A file that already
/// has `boards`, or no kanban section, only gets the version
/// stamp. Idempotent.
/// v0.0.38 (v23 -> v24): tree-registry + bookmark-list hygiene.
/// 1. `tree.trees` (the registry the navbar tree headers read)
///    is made whole: both built-in entries present (inserted in
///    nav order when missing), each with a non-empty `name`
///    (defaulting to "Bookmarks" / "Administrative"), the
///    `builtin` flag set, and the Administrative entry's
///    `admin_only` set. Cloned entries are left exactly as they
///    are apart from a missing name (filled "Tree").
/// 2. `admin_bookmarks.lists` is created as [] when absent —
///    the per-user cloned bookmark lists (serde defaults it too;
///    this makes the key visible in the file). Idempotent.
fn ad4_v23_to_v24(v: &mut Value) {
    if let Some(tree) = v.get_mut("tree").and_then(Value::as_object_mut) {
        let reg = tree
            .entry("trees".to_string())
            .or_insert_with(|| json!([]));
        if let Some(reg) = reg.as_array_mut() {
            for (pos, id, name, key, admin_only) in [
                (0usize, "bookmarks", "Bookmarks", "tree", false),
                (1usize, "admin", "Administrative", "admin_tree", true),
            ] {
                if !reg.iter().any(|e| e.get("id").and_then(Value::as_str) == Some(id)) {
                    reg.insert(
                        pos.min(reg.len()),
                        json!({
                            "id": id, "name": name, "builtin": true,
                            "nodes_key": key, "admin_only": admin_only,
                        }),
                    );
                }
            }
            for e in reg.iter_mut() {
                let Some(obj) = e.as_object_mut() else { continue };
                let id = obj.get("id").and_then(Value::as_str).unwrap_or("").to_string();
                let name_missing = obj
                    .get("name")
                    .and_then(Value::as_str)
                    .map(|n| n.trim().is_empty())
                    .unwrap_or(true);
                if name_missing {
                    let fallback = match id.as_str() {
                        "bookmarks" => "Bookmarks",
                        "admin" => "Administrative",
                        _ => "Tree",
                    };
                    obj.insert("name".into(), json!(fallback));
                }
                if id == "bookmarks" || id == "admin" {
                    obj.insert("builtin".into(), json!(true));
                }
                if id == "admin" {
                    obj.insert("admin_only".into(), json!(true));
                }
            }
        }
    }
    if let Some(ab) = v.get_mut("admin_bookmarks").and_then(Value::as_object_mut) {
        ab.entry("lists".to_string()).or_insert_with(|| json!([]));
    }
}

/// v0.0.39 (v24 -> v25): My Bookmarks become real Node trees.
/// Until now each user's bookmarks were a FLAT list of
/// `{id, username, title, url, …}` records in
/// `admin_bookmarks.bookmarks`, grouped loosely by `list_id`.
/// This step converts every flat bookmark into a tree NODE
/// (kind "link") inside its list's new `nodes` array:
/// - Lists live in `admin_bookmarks.lists` as
///   `{id, username, name, nodes: [...]}`. The default list's id
///   is "default"; a name-override entry for it may already exist
///   (v0.0.38) — it gains `nodes`. Users who have bookmarks but
///   no list entry at all get a default entry created
///   (name "My Bookmarks").
/// - A bookmark with `list_id` "" joins its owner's default list;
///   any other `list_id` joins that list (created defensively if
///   the entry is missing, named "My Bookmarks").
/// - Field mapping: title/url/comments/tags/icon/custom_icon/
///   new_window/updated_at copy straight across; `pinned: true`
///   is preserved as `"pinned": true` in the node's flattened
///   extra map (Node has no pinned field; the My Bookmarks
///   renderer reads it back from there). Order is preserved:
///   bookmarks are appended in file order, so the pinned-first
///   display sort sees the same sequence as before.
/// - The flat `bookmarks` array is then emptied (the key stays,
///   as `[]`, so older tooling reading the file by hand still
///   finds the key; the Rust struct keeps the field for parsing
///   pre-v25 payloads, e.g. old trash entries).
/// Idempotent: a file whose bookmarks are already converted has
/// an empty `bookmarks` array and lists that already carry
/// `nodes`, so a second run changes nothing but the stamp.
fn ad4_v24_to_v25(v: &mut Value) {
    let Some(ab) = v.get_mut("admin_bookmarks").and_then(Value::as_object_mut) else {
        return;
    };
    let flat = ab
        .get("bookmarks")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let lists = ab
        .entry("lists".to_string())
        .or_insert_with(|| json!([]));
    let Some(lists) = lists.as_array_mut() else {
        return;
    };
    // Every list gains a nodes array (existing entries keep theirs).
    for l in lists.iter_mut() {
        if let Some(o) = l.as_object_mut() {
            o.entry("nodes".to_string()).or_insert_with(|| json!([]));
        }
    }
    for b in &flat {
        let Some(b) = b.as_object() else { continue };
        let username = b.get("username").and_then(Value::as_str).unwrap_or("").to_string();
        if username.is_empty() {
            continue;
        }
        let list_id_raw = b.get("list_id").and_then(Value::as_str).unwrap_or("");
        let list_id = if list_id_raw.is_empty() { "default" } else { list_id_raw };
        // Find (or create) the owner's list entry.
        let pos = lists.iter().position(|l| {
            l.get("id").and_then(Value::as_str) == Some(list_id)
                && l.get("username").and_then(Value::as_str).is_some_and(|u| u.eq_ignore_ascii_case(&username))
        });
        let pos = match pos {
            Some(p) => p,
            None => {
                lists.push(json!({
                    "id": list_id,
                    "username": username,
                    "name": if list_id == "default" { "My Bookmarks" } else { "My Bookmarks" },
                    "nodes": [],
                }));
                lists.len() - 1
            }
        };
        let mut node = json!({
            "id": b.get("id").cloned().unwrap_or_else(|| json!("")),
            "kind": "link",
            "title": b.get("title").cloned().unwrap_or_else(|| json!("")),
            "url": b.get("url").cloned().unwrap_or(Value::Null),
            "new_window": b.get("new_window").cloned().unwrap_or_else(|| json!(true)),
            "tags": b.get("tags").cloned().unwrap_or_else(|| json!([])),
            "comments": b.get("comments").or_else(|| b.get("desc")).cloned().unwrap_or_else(|| json!("")),
            "children": [],
        });
        if let Some(icon) = b.get("icon").filter(|x| !x.is_null()) {
            node["icon"] = icon.clone();
        }
        if let Some(ci) = b.get("custom_icon").filter(|x| !x.is_null()) {
            node["custom_icon"] = ci.clone();
        }
        if let Some(ua) = b.get("updated_at").and_then(Value::as_str).filter(|s| !s.is_empty()) {
            node["updated_at"] = json!(ua);
        }
        if b.get("pinned").and_then(Value::as_bool) == Some(true) {
            node["pinned"] = json!(true);
        }
        if let Some(nodes) = lists[pos].get_mut("nodes").and_then(Value::as_array_mut) {
            nodes.push(node);
        }
    }
    ab.insert("bookmarks".to_string(), json!([]));
}

fn ad4_v22_to_v23(v: &mut Value) {
    let Some(kb) = v.get_mut("kanban").and_then(Value::as_object_mut) else {
        return;
    };
    if kb.contains_key("boards") {
        return;
    }
    let columns = kb.remove("columns").unwrap_or_else(|| json!([]));
    kb.insert(
        "boards".into(),
        json!([{ "id": "main", "title": "Main Board", "columns": columns }]),
    );
}

fn ad4_v21_to_v22(v: &mut Value) {
    let Some(site) = v
        .get_mut("site")
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    if let Some(url) = site.get("favicon_url").and_then(Value::as_str) {
        if url == "/static/favicon.ico" || url.is_empty() {
            site.insert("favicon_url".into(), json!("/static/favicon.png"));
        }
    }
}

/// v0.0.33 (v20 -> v21): the tab favicon stops being the Lucide
/// "home" SVG. The old code default (`default_favicon_url` in
/// model.rs) was "/static/icons/home.svg" — a thin
/// stroke="currentColor" outline on a transparent background.
/// As a tab icon that is a faint outline, near-invisible on a
/// dark tab bar; the generated ICO ("/static/favicon.ico") is a
/// solid indigo square that reads on any tab colour. Changing
/// the code default alone would only reach fresh installs: the
/// store persists the whole `SiteConfig` (serde defaults
/// included) whenever it writes, so a live file that started
/// from the seed — which carries NO favicon_url key — already
/// stores "/static/icons/home.svg" explicitly after its first
/// boot. This step rewrites ONLY that exact string (plus an
/// empty string, which `validate_favicon_url` in admin.rs
/// already normalises to the ICO on any save, so "" was never
/// a deliberate choice — a hand-edited "" would render
/// `<link rel="icon" href="">`, i.e. no icon at all). Any other
/// value is left alone: a custom upload
/// ("/uploads/favicons/…") and any other deliberately picked
/// built-in icon are the admin's choice — the step cannot tell
/// a home.svg the admin picked on purpose from one the default
/// baked in, so it rewrites the exact old-default string and
/// the picker still offers home.svg for anyone who wants the
/// house outline back as their brand mark. A file with no
/// `site` section, or a `site` with no `favicon_url` key, is
/// untouched (the new serde default covers it). Idempotent: a
/// second run finds the ICO (or a custom value) and changes
/// nothing but the version stamp.
fn ad4_v20_to_v21(v: &mut Value) {
    let Some(site) = v
        .get_mut("site")
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    if let Some(url) = site.get("favicon_url").and_then(Value::as_str) {
        if url == "/static/icons/home.svg" || url.is_empty() {
            site.insert("favicon_url".into(), json!("/static/favicon.ico"));
        }
    }
}

/// v0.0.32 (v19 -> v20): the cleaner baseline stores its fetched
/// records. A v19 `dns_dhcp.baseline` carries only counts
/// (`dns_a`, `ptr`, `reservations`, `leases`) — the per-zone
/// breakdown and the Excel backup need the rows, so the baseline
/// gains `dns_a_records` / `ptr_records` / `reservation_records` /
/// `lease_records` (empty arrays here — the next fetch fills
/// them; a migration cannot invent records the server never
/// fetched) plus `dns_zones` / `reverse_zones` / `missing_zones`
/// (empty arrays). The counts are NEVER rewritten: a file that
/// says "8 A records" keeps saying 8, and the empty record vecs
/// are honest about "not stored yet" rather than a fabricated
/// zero. A file with no `dns_dhcp` section at all is left alone
/// (an earlier step creates it for a fresh install); a file with
/// a baseline that already carries the keys is untouched.
/// Idempotent: a second run finds the keys and changes nothing
/// but the version stamp.
fn ad4_v19_to_v20(v: &mut Value) {
    let Some(baseline) = v
        .get_mut("dns_dhcp")
        .and_then(|d| d.get_mut("baseline"))
        .and_then(Value::as_object_mut)
    else {
        return;
    };
    for key in ["dns_a_records", "ptr_records", "reservation_records", "lease_records", "dns_zones", "reverse_zones", "missing_zones"] {
        baseline.entry(key).or_insert_with(|| json!([]));
    }
}

/// v0.0.30 (v18 -> v19): kanban Contents + colour. The card
/// `desc` key (plain text) becomes `contents` (rich-text HTML
/// from the shared Tiptap editor), and every card and column gains
/// a `color` key (`#rrggbb`, "" = no accent). A card that already
/// carries `contents` keeps it and a stray `desc` is dropped, so
/// a file the new code already wrote is untouched; a file with
/// neither key gets an empty `contents`. The plain text itself is
/// kept verbatim — the editor parses it as one paragraph on first
/// edit. Idempotent: a second run finds `contents` + `color`
/// everywhere and changes nothing but the version stamp.
fn ad4_v18_to_v19(v: &mut Value) {
    let Some(cols) = v
        .get_mut("kanban")
        .and_then(|k| k.get_mut("columns"))
        .and_then(Value::as_array_mut)
    else {
        return;
    };
    for col in cols.iter_mut() {
        let Some(o) = col.as_object_mut() else { continue };
        o.entry("color")
            .or_insert_with(|| Value::String(String::new()));
        let Some(cards) = o.get_mut("cards").and_then(Value::as_array_mut) else {
            continue;
        };
        for card in cards.iter_mut() {
            let Some(c) = card.as_object_mut() else { continue };
            if c.contains_key("contents") {
                c.remove("desc");
            } else if let Some(desc) = c.remove("desc") {
                c.insert("contents".into(), desc);
            }
            c.entry("contents")
                .or_insert_with(|| Value::String(String::new()));
            c.entry("color")
                .or_insert_with(|| Value::String(String::new()));
        }
    }
}

/// v0.0.29 §1 (v17 -> v18): the AD/DNS master flag
/// (`ad.ad_tools_enabled`, default OFF — see AdFile in ad.rs).
/// An existing install that already uses the cleaner must NOT
/// lose access silently: when the `ad` section has no value for
/// the flag yet, set it from the cleaner's current enabled state
/// — master ON when BOTH the AD-side switch
/// (`ad.cleaner_enabled`) and the cleaner's own switch
/// (`dns_dhcp.enabled`) are EXPLICITLY on, OFF otherwise. The
/// explicitness matters: v16->v17 writes both switches on for
/// every file it touches, so a file that never configured the
/// cleaner carries both keys as true and keeps access — while a
/// file with no cleaner config at all (no keys) counts as "never
/// configured" and gets the flag OFF, fail closed. A file that
/// already carries the flag — including the fresh seed, which
/// ships it OFF — is never rewritten: the admin's (or the
/// seed's) explicit choice wins. Idempotent: a second run finds
/// the key and changes nothing but the version stamp.
fn ad4_v17_to_v18(v: &mut Value) {
    let Some(o) = v.as_object_mut() else { return };
    // Both switches EXPLICITLY true = the cleaner is enabled.
    // A missing key is "never configured" (off), not "default
    // on": the serde defaults only apply at read time, and this
    // step decides what the stored file says.
    let cleaner_on = o
        .get("ad")
        .and_then(|a| a.get("cleaner_enabled"))
        .and_then(Value::as_bool)
        == Some(true)
        && o.get("dns_dhcp")
            .and_then(|d| d.get("enabled"))
            .and_then(Value::as_bool)
            == Some(true);
    let ad = o
        .entry("ad")
        .or_insert_with(|| json!({}));
    if let Some(ad_obj) = ad.as_object_mut() {
        ad_obj
            .entry("ad_tools_enabled")
            .or_insert_with(|| Value::Bool(cleaner_on));
    }
}

/// v0.0.27 (v13 -> v14): append the dns-dhcp-cleaner apps row for
/// existing installs, so the webapp-as-a-page template example
/// (pages.rs `dns_dhcp_cleaner_page`) shows in the nav once logged
/// in without an admin having to add it by hand in Manage. The
/// pattern is the v10->v11 Button Board row: append once if no row
/// with that id exists, never touch an existing row (an admin who
/// deleted the row on purpose must not get it back on the next
/// boot), and never touch anything else. Idempotent: a second run
/// finds the row and changes nothing but the version stamp.
fn ad4_v13_to_v14(v: &mut Value) {
    let Some(apps) = v.get_mut("apps").and_then(Value::as_array_mut) else {
        return;
    };
    if apps.iter().any(|a| a.get("id").and_then(Value::as_str) == Some("dns-dhcp-cleaner")) {
        return;
    }
    // v0.0.30: the appended row is ALL OFF — hidden until an
    // admin checks a box in Manage (was navbar_logged_in: true,
    // which claimed "on" while the master-flag nav filter hid it
    // anyway whenever the master flag was off).
    apps.push(json!({
        "id": "dns-dhcp-cleaner",
        "name": "DNS/DHCP Cleaner",
        "route": "/dns-dhcp-cleaner",
        "visibility": { "homepage": false, "navbar_anon": false, "navbar_logged_in": false },
        "order": 8
    }));
}

/// v0.0.28 (v14 -> v15): add the `widget_history` section as an
/// empty array when it is missing. An existing section — entries
/// already imported, or put there by hand — is never touched.
/// The HISTORY IMPORT itself is deliberately NOT here: a
/// Value-level step only sees admindash4.json and cannot read
/// `data/widget-history.json`, so the import happens at open time
/// in store.rs (`import_legacy_widget_history`), after the store
/// has migrated. Idempotent: a second run finds the key and
/// changes nothing but the version stamp.
fn ad4_v14_to_v15(v: &mut Value) {
    if let Some(o) = v.as_object_mut() {
        o.entry("widget_history").or_insert_with(|| json!([]));
    }
}

/// v0.0.28 (v15 -> v16): add the `backup_meta` section with empty
/// defaults when it is missing. An existing section is never
/// touched — a recorded last-snapshot stamp must survive an
/// upgrade. Idempotent, like v14->v15.
fn ad4_v15_to_v16(v: &mut Value) {
    if let Some(o) = v.as_object_mut() {
        o.entry("backup_meta").or_insert_with(|| json!({
            "last_snapshot_at": "",
            "last_snapshot_stamp": "",
            "last_snapshot_file_count": 0,
            "last_snapshot_app_version": ""
        }));
    }
}

/// v0.0.28 (v16 -> v17): add the `dns_dhcp` section (the full
/// DNS/DHCP Cleaner config + run history) when it is missing, and
/// set the AD page's `cleaner_enabled` switch on when the `ad`
/// section has no value for it yet. An existing section is never
/// touched — a configured cleaner (real servers, real runs) must
/// survive an upgrade untouched.
///
/// SEED VALUES ARE PLACEHOLDERS ONLY (example.local,
/// dc01.example.local, dhcp01.example.local, 10.0.0.0/16): the
/// real hostnames/domains from the original PowerShell script are
/// never written here, in the seed, in docs, or in tests. The
/// admin replaces every placeholder on the cleaner page's Settings
/// section before running a step against real AD. Idempotent: a
/// second run finds the key and changes nothing but the version
/// stamp.
fn ad4_v16_to_v17(v: &mut Value) {
    if let Some(o) = v.as_object_mut() {
        o.entry("dns_dhcp").or_insert_with(|| json!({
            "enabled": true,
            "domain": "example.local",
            "sites": [{
                "key": "site-a",
                "label": "Site A (placeholder — replace)",
                "dns_server": "dc01.example.local",
                "dhcp_server": "dhcp01.example.local",
                "zone1": "example.local",
                "zone2": "example.local",
                "network": "10.0.0.0/16",
                "excluded_prefixes": ["192.168.", "172.24."]
            }],
            "active_site": "site-a",
            "dns_servers": [{ "name": "dc01.example.local", "failover_group": "" }],
            "dhcp_servers": [{ "name": "dhcp01.example.local", "failover_group": "dhcp-failover" }],
            // v0.0.30: the scan default is 192.168.0.0/24 (was
            // the 10.0.0.0/16 site network — a /16 sweeps 256
            // /24 chunks in step 2). Only new sections get this;
            // an existing section is never rewritten.
            "scan_ranges": ["192.168.0.0/24"],
            "scopes": ["10.0.1.0/24"],
            // v0.0.35: a fresh cleaner section uses the cleaner's
            // own typed credentials — the AD service account is
            // opt-in (use_ad_service_account: false). This literal
            // only ever fills a section that does not exist yet
            // (`or_insert_with` above); a stored value is never
            // rewritten, so no new migration step is needed.
            "creds": { "use_ad_service_account": false, "username": "", "password": "" },
            "ping_concurrency": 20,
            "ping_timeout_secs": 2,
            "runs": []
        }));
        if let Some(ad) = o.get_mut("ad").and_then(Value::as_object_mut) {
            ad.entry("cleaner_enabled").or_insert_with(|| json!(true));
        }
    }
}

pub fn current_version(steps: &[Step]) -> u32 {
    1 + steps.len() as u32
}

/// v0.0.29 item 4 — the step list a migration from `from` to the
/// latest version will apply, as (from, to) pairs (`(11, 12)`,
/// `(12, 13)`, …). This is what the `admindash4-migrate` binary
/// prints, and what `migrate` below walks: the two agree by
/// construction, so the binary can never report a step it did not
/// run. A file already at the current version plans nothing
/// (empty vec — a no-op migration). A version NEWER than the
/// steps understand plans nothing either — `migrate` refuses it
/// outright, and the binary reports that refusal instead.
///
/// HOW TO ADD A FUTURE STEP (one function, three touch points):
///   1. Write `fn ad4_vN_to_vNplus1(v: &mut Value)` next to the
///      other steps (same file, same exact-shape-match style).
///   2. Append it to `AD4_STEPS` below.
///   3. Nothing else: `current_version` is `1 + AD4_STEPS.len()`,
///      `migrate` walks the list, and this plan derives from it —
///      the binary picks the new step up with no code change.
#[allow(dead_code)] // used by the `admindash4-migrate` binary through
// the library crate (src/lib.rs) — this copy, compiled into the
// server binary, never calls it.
pub fn migration_plan(from: u32, steps: &[Step]) -> Vec<(u32, u32)> {
    let current = current_version(steps);
    if from >= current {
        return vec![];
    }
    (from..current).map(|v| (v, v + 1)).collect()
}

/// Upgrade `v` to the latest version. Returns true when something changed.
pub fn migrate(v: &mut Value, steps: &[Step]) -> Result<bool> {
    let current = current_version(steps);
    // v0.0.74 (upgrade contract point 4): a present-but-invalid
    // schema_version is an error, never a guess. Before this,
    // `"schema_version": "36"` (string), `36.0` (float) or `-1`
    // all silently read as v1 and re-ran every step over live
    // data, and `0` underflowed `steps[ver - 1]` below. A
    // MISSING field still means v1 (the first files predate
    // it), and a non-object dataset is refused here with a
    // clear message instead of a confusing struct error later.
    // Nothing has been mutated yet when these bail, so the
    // caller's file stays byte-for-byte untouched.
    if !v.is_object() {
        bail!("dataset is not a JSON object — refusing to touch it");
    }
    let found = match v.get("schema_version") {
        None => 1,
        Some(raw) => match raw.as_u64() {
            Some(n) if n >= 1 && n <= u32::MAX as u64 => n as u32,
            _ => bail!(
                "schema_version {raw} is not a positive integer — refusing to guess; fix it by hand (this program understands up to {current})"
            ),
        },
    };
    if found > current {
        bail!(
            "schema_version {found} is newer than this program understands ({current}); refusing to touch it"
        );
    }
    let mut ver = found;
    while ver < current {
        // v0.0.30: one log line per step, so a boot against an old
        // file shows exactly which steps ran (and a stuck / looping
        // migration is visible instead of silent). DEBUG, so a
        // normal boot at info level stays quiet; the summary below
        // is INFO. No subscriber installed (tests, the migrator
        // binary) = these macros are no-ops.
        tracing::debug!("[migrate] applying step v{ver} -> v{}", ver + 1);
        steps[(ver - 1) as usize](v);
        ver += 1;
    }
    let had_field = v.get("schema_version").is_some();
    if let Some(o) = v.as_object_mut() {
        o.insert("schema_version".into(), current.into());
    }
    let changed = ver != found || !had_field;
    if changed {
        tracing::info!("[migrate] schema v{found} -> v{current} ({} step(s) applied)", ver - found);
    }
    Ok(changed)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    /// v3.7: the placeholder migration rewrites ONLY the exact old
    /// default — a custom placeholder survives the upgrade untouched.
    #[test]
    fn site_v2_rewrites_old_placeholder_only() {
        let mut old = json!({"schema_version": 1, "search_placeholder": "Search everything... just start typing"});
        assert!(migrate(&mut old, SITE_STEPS).unwrap());
        assert_eq!(old["search_placeholder"], "Search everything… press / to search");
        assert_eq!(old["schema_version"], 2);

        let mut custom = json!({"schema_version": 1, "search_placeholder": "Find my stuff"});
        assert!(migrate(&mut custom, SITE_STEPS).unwrap());
        assert_eq!(custom["search_placeholder"], "Find my stuff");
    }

    /// v0.0.3: a v1 file migrates all the way to v7 — the bookmarks
    /// key is renamed in place, the two admindash3 tree nodes move
    /// into Admin Bookmarks, and alice becomes bob. (v0.0.5: the
    /// v5->v6 visibility step runs too, but this file has no apps
    /// section, so there is nothing for it to convert. v0.0.6: the
    /// v6->v7 placeholder step runs too, but this file has no site
    /// section, so there is nothing for it to rewrite.)
    #[test]
    fn ad4_v1_file_migrates_to_v8() {
        let mut old = json!({
            "schema_version": 1,
            "tree": {"nodes": [
                {"id": "eu-1", "title": "Docs", "url": "https://example.com/docs"},
                {"id": "ad3-001", "title": "Admindash3", "url": "/", "comments": "", "tags": []},
                {"id": "ad3-002", "title": "cp/", "url": "http://cp/", "comments": "", "tags": []}
            ]},
            "user_bookmarks": {"bookmarks": [
                {"id": "b1", "username": "admin", "title": "Mine", "url": "https://example.com",
                 "desc": "", "tags": [], "pinned": false, "updated_at": "", "icon": null, "custom_icon": null}
            ]},
            "users": {"users": [
                {"username": "admin", "password": "admin", "role": "admin"},
                {"username": "alice", "password": "alice", "role": "user"}
            ]}
        });
        assert!(migrate(&mut old, AD4_STEPS).unwrap());
        assert_eq!(old["schema_version"], current_version(AD4_STEPS));
        // The old key is gone (renamed, not duplicated) and the
        // existing bookmark survived the rename.
        assert!(old.get("user_bookmarks").is_none(), "old key must be gone");
        // v0.0.39 (schema v25): the flat bookmarks the chain built
        // up end as NODES in admin's default My Bookmarks list;
        // the flat array is left empty.
        assert!(old["admin_bookmarks"]["bookmarks"].as_array().unwrap().is_empty(), "v25 empties the flat array into node trees");
        let lists = old["admin_bookmarks"]["lists"].as_array().unwrap();
        let admin_list = lists.iter().find(|l| l["username"] == "admin").expect("admin has a list");
        let ab = admin_list["nodes"].as_array().unwrap();
        assert_eq!(ab.len(), 3, "kept bookmark + the two moved tree nodes");
        assert_eq!(ab[0]["title"], "Mine");
        let moved: Vec<&Value> = ab.iter().filter(|b| b["id"].as_str() == Some("ad3-001") || b["id"].as_str() == Some("ad3-002")).collect();
        assert_eq!(moved.len(), 2, "both tree nodes moved (ids preserved through v25)");
        assert!(ab.iter().any(|b| b["title"] == "Admindash3" && b["url"] == "/"));
        assert!(ab.iter().any(|b| b["title"] == "cp/" && b["url"] == "http://cp/"));
        // The tree kept only the eudashboard2 node.
        assert_eq!(old["tree"]["nodes"].as_array().unwrap().len(), 1);
        assert_eq!(old["tree"]["nodes"][0]["title"], "Docs");
        // alice is gone; bob arrived at v3->v4, was renamed to
        // sas by v9->v10 (v0.0.16), and v36->v37 (v0.0.74) made
        // sas a power user (role editor).
        let users = old["users"]["users"].as_array().unwrap();
        assert!(!users.iter().any(|u| u["username"] == "alice"));
        assert!(users.iter().any(|u| u["username"] == "sas" && u["role"] == "editor" && u["group"] == "power"));
    }

    /// v0.0.3: a file that already has the new key keeps its Admin
    /// Bookmarks untouched — a stale old key, if somehow present
    /// too, is dropped, never merged in.
    #[test]
    fn ad4_v2_new_key_untouched() {
        let kept = json!([{"id": "b1", "username": "admin", "title": "Mine",
            "url": "https://example.com", "desc": "", "tags": [], "pinned": false,
            "updated_at": "", "icon": null, "custom_icon": null}]);
        let mut v2 = json!({
            "schema_version": 2,
            "admin_bookmarks": {"bookmarks": kept},
            "user_bookmarks": {"bookmarks": [
                {"id": "stale", "username": "admin", "title": "Stale", "url": "https://stale.example"}
            ]},
            "tree": {"nodes": []},
            "users": {"users": [{"username": "bob", "password": "bob", "role": "user"}]}
        });
        assert!(migrate(&mut v2, AD4_STEPS).unwrap());
        assert_eq!(v2["schema_version"], current_version(AD4_STEPS));
        assert!(v2.get("user_bookmarks").is_none(), "stale old key must be dropped");
        // v0.0.39 (schema v25): the kept bookmark is a node in
        // admin's default list now.
        let lists = v2["admin_bookmarks"]["lists"].as_array().unwrap();
        let admin_list = lists.iter().find(|l| l["username"] == "admin").expect("admin has a list");
        assert_eq!(admin_list["nodes"].as_array().unwrap().len(), 1);
        assert_eq!(admin_list["nodes"][0]["title"], "Mine");
        assert_eq!(v2["users"]["users"].as_array().unwrap().len(), 3, "bob renamed sas, plus admin2 (v0.0.73) and none (v0.0.74) seeded once");
    }

    /// v0.0.3: the tree move dedupes by URL (an Admin Bookmark
    /// already there for that URL is not duplicated) and leaves a
    /// same-title/different-URL node in the tree.
    #[test]
    fn ad4_v3_tree_move_dedupes_by_url() {
        let mut v2 = json!({
            "schema_version": 2,
            "tree": {"nodes": [
                {"id": "ad3-002", "title": "cp/", "url": "http://cp/"},
                {"id": "mine", "title": "cp/", "url": "http://other/"},
                {"id": "other", "title": "Other", "url": "https://example.com"}
            ]},
            "admin_bookmarks": {"bookmarks": [
                {"id": "ad3-002", "username": "admin", "title": "cp/", "url": "http://cp/",
                 "desc": "", "tags": [], "pinned": false, "updated_at": "", "icon": null, "custom_icon": null}
            ]},
            "users": {"users": []}
        });
        assert!(migrate(&mut v2, AD4_STEPS).unwrap());
        assert_eq!(v2["schema_version"], current_version(AD4_STEPS));
        // The http://cp/ node left the tree but was NOT duplicated.
        let tree = v2["tree"]["nodes"].as_array().unwrap();
        assert_eq!(tree.len(), 2, "only the http://cp/ node left the tree");
        assert!(tree.iter().any(|n| n["url"] == "http://other/"), "same title, different URL: stays in the tree");
        // v0.0.39 (schema v25): counted in admin's node tree.
        let lists = v2["admin_bookmarks"]["lists"].as_array().unwrap();
        let admin_list = lists.iter().find(|l| l["username"] == "admin").expect("admin has a list");
        let ab = admin_list["nodes"].as_array().unwrap();
        assert_eq!(ab.len(), 1, "no duplicate Admin Bookmark for http://cp/");
    }

    /// v0.0.4: a v4 file carrying the v0.0.1 alert001 (alert in the
    /// html onclick, js empty) is rewritten in the STORED file —
    /// v4->v5 lands it on the one-button log+alert shape, and the
    /// chain's last step (v0.0.13, v7->v8) upgrades that to the
    /// three-button shape, which is what the assertions below
    /// check. The migration is idempotent.
    #[test]
    fn ad4_v4_to_v5_rewrites_v001_onclick_alert001() {
        let mut v4 = json!({
            "schema_version": 4,
            "widgets": {"widgets": [
                {"id": "alert001", "title": "Plain JavaScript button", "owner": "admin", "height": 80,
                 "html": "<button onclick=\"alert('Hello from a sandboxed widget!')\">Say hello</button>",
                 "css": "", "js": ""}
            ]}
        });
        assert!(migrate(&mut v4, AD4_STEPS).unwrap());
        assert_eq!(v4["schema_version"], current_version(AD4_STEPS));
        let w = &v4["widgets"]["widgets"][0];
        assert_eq!(w["html"], crate::model::ALERT001_NEW_HTML);
        assert!(w["js"].as_str().unwrap().contains("dataset.n"), "the chain ends at the v0.0.13 three-button shape");
        let migrated_js = w["js"].as_str().unwrap().to_string();
        // Idempotent: migrating the migrated file changes nothing.
        assert!(!migrate(&mut v4, AD4_STEPS).unwrap());
        assert_eq!(v4["widgets"]["widgets"][0]["js"], migrated_js);
    }

    /// v0.0.4: the v0.0.2 shape — plain button, alert-only js —
    /// migrates the same way. The match is tolerant, not
    /// exact-string: a differently-worded alert in the onclick
    /// still counts as the old widget.
    #[test]
    fn ad4_v4_to_v5_rewrites_v002_alert_only_alert001() {
        let mut v4 = json!({
            "schema_version": 4,
            "widgets": {"widgets": [
                {"id": "alert001", "title": "Plain JavaScript button", "owner": "admin", "height": 80,
                 "html": "<button>Say hello</button>", "css": "",
                 "js": "alert(\"hello world\");"}
            ]}
        });
        assert!(migrate(&mut v4, AD4_STEPS).unwrap());
        let w = &v4["widgets"]["widgets"][0];
        assert!(w["js"].as_str().unwrap().contains("dataset.n"), "ends at the three-button shape (via the v1 shape)");

        // Tolerant onclick match: a different alert message in the
        // onclick (a hand-edit of the old default) still migrates.
        let mut v4b = json!({
            "schema_version": 4,
            "widgets": {"widgets": [
                {"id": "alert001", "title": "Plain JavaScript button", "owner": "admin", "height": 80,
                 "html": "<button onclick=\"alert('hi there')\">Say hello</button>", "css": "", "js": ""}
            ]}
        });
        assert!(migrate(&mut v4b, AD4_STEPS).unwrap());
        assert!(v4b["widgets"]["widgets"][0]["js"]
            .as_str()
            .unwrap()
            .contains("dataset.n"));
    }

    /// v0.0.4: the v0.0.3 shape — already logging AND alerting —
    /// is untouched by the v4->v5 step (and so is a custom alert001
    /// and any other widget). v0.0.13 note: the chain's LAST step
    /// (v7->v8) does upgrade that exact v1 shape to the
    /// three-button shape — ws[0] below — while the custom
    /// widgets next to it stay untouched, which is the part of
    /// this test that still guards the "leave customs alone" rule.
    #[test]
    fn ad4_v4_to_v5_leaves_v003_and_custom_widgets_alone() {
        let mut v4 = json!({
            "schema_version": 4,
            "widgets": {"widgets": [
                {"id": "alert001", "title": "Plain JavaScript button", "owner": "admin", "height": 80,
                 "html": "<button>Say hello</button>", "css": "",
                 "js": "document.querySelector(\"button\").addEventListener(\"click\", function () { console.log(\"hello world\"); alert(\"hello world\"); });"},
                {"id": "alert001", "title": "My own button", "owner": "admin", "height": 80,
                 "html": "<button>Something else</button>", "css": "", "js": ""},
                {"id": "clock001", "title": "Server time", "owner": "admin", "height": 130,
                 "html": "<button>Ask</button>", "css": "", "js": "alert(\"tick\");"}
            ]}
        });
        // Nothing to migrate: the v4->v5 step changes no value, so
        // only the version stamp itself counts as a change.
        assert!(migrate(&mut v4, AD4_STEPS).unwrap());
        assert_eq!(v4["schema_version"], current_version(AD4_STEPS));
        let ws = v4["widgets"]["widgets"].as_array().unwrap();
        assert!(ws[0]["js"].as_str().unwrap().contains("dataset.n"), "the exact v1 shape is upgraded to three buttons by v7->v8");
        assert_eq!(ws[1]["html"], "<button>Something else</button>");
        assert_eq!(ws[1]["js"], "");
        assert_eq!(ws[2]["js"], "alert(\"tick\");");
        assert!(
            !migrate(&mut v4, AD4_STEPS).unwrap(),
            "second run: nothing left to change"
        );
    }

    /// v0.0.5: a live v0.0.4 file (enabled=true, hidden=false
    /// everywhere — the shipped v0.0.4 defaults) migrates to v7.
    /// The mapping PRESERVES what the old file showed: hidden=false
    /// meant visible to anonymous visitors, so navbar_anon comes out
    /// true (and homepage follows the home-apps list) — this is
    /// deliberately NOT the fresh-install defaults table for
    /// buttonboard / widgets / links, whose shipped defaults hide
    /// the anon nav link. The ONE exception is RemoteShell, whose
    /// navbar_anon is false in BOTH old branches (Lock's explicit
    /// default: hide RemoteShell when logged out). The old keys are
    /// gone from the stored file.
    #[test]
    fn ad4_v5_file_migrates_to_v9_with_new_visibility_defaults() {
        let mut v5 = json!({
            "schema_version": 5,
            "site": {"site_title": "admindash4", "links_hidden": false, "board_hidden": false,
                     "kanban_hidden": false, "widgets_hidden": false},
            "apps": [
                {"id": "buttonboard", "name": "ButtonBoard", "route": "/", "enabled": true, "order": 1},
                {"id": "copypasta", "name": "CopyPasta", "route": "/copypasta", "enabled": true, "order": 2},
                {"id": "remoteshell", "name": "RemoteShell", "route": "/remoteshell", "enabled": true, "order": 3},
                {"id": "board", "name": "Message Board", "route": "/board", "enabled": true, "order": 4},
                {"id": "widgets", "name": "Widgets", "route": "/widgets", "enabled": true, "order": 5},
                {"id": "kanban", "name": "Kanban", "route": "/kanban", "enabled": true, "order": 6},
                {"id": "links", "name": "Links", "route": "/links", "enabled": true, "order": 7}
            ]
        });
        assert!(migrate(&mut v5, AD4_STEPS).unwrap());
        assert_eq!(v5["schema_version"], current_version(AD4_STEPS));
        let vis = |id: &str| -> (bool, bool, bool) {
            let a = v5["apps"].as_array().unwrap().iter().find(|a| a["id"] == id).unwrap();
            let v = &a["visibility"];
            assert!(a.get("enabled").is_none(), "{id}: the old enabled flag must be gone");
            (
                // v0.0.45: at v27 the old
                // single `homepage` flag has been split into
                // homepage_anon + homepage_user (both copies of
                // it) — assert the split kept them equal and
                // report the shared value.
                {
                    let h = v["homepage_anon"].as_bool().unwrap();
                    assert_eq!(v["homepage_user"].as_bool().unwrap(), h, "{id}: v27 split keeps both audiences equal");
                    h
                },
                v["navbar_anon"].as_bool().unwrap(),
                v["navbar_logged_in"].as_bool().unwrap(),
            )
        };
        // v0.0.14 removed the buttonboard app (its data became the
        // Administrative tree); v0.0.20 then re-added ONE row as a
        // pure visualiser over the trees — so the chain ends with
        // exactly one buttonboard row and NO buttonboard data
        // section (the data assertions are in the v8->v9 test).
        assert_eq!(v5["apps"].as_array().unwrap().iter().filter(|a| a["id"] == "buttonboard").count(), 1, "one visualiser row at the end of the chain");
        assert!(v5.get("buttonboard").is_none(), "no buttonboard data section ever comes back");
        assert_eq!(vis("copypasta"), (false, true, true));
        assert_eq!(vis("remoteshell"), (false, false, true), "remoteshell_hidden=false still migrates to navbar_anon=false — the new default hides RemoteShell when logged out");
        assert_eq!(vis("board"), (true, true, true));
        assert_eq!(vis("widgets"), (true, true, true), "hidden=false preserves the old visible-to-anon state (fresh installs default anon=false)");
        assert_eq!(vis("kanban"), (false, true, true));
        assert_eq!(vis("links"), (false, true, true), "v5->v6 preserves visible-to-anon; v8->v9 then turns Links' homepage OFF (the v0.0.14 default)");
        // The site's old hidden flags are deleted, not just ignored.
        for k in ["links_hidden", "board_hidden", "kanban_hidden", "widgets_hidden",
                  "buttonboard_hidden", "copypasta_hidden", "remoteshell_hidden"] {
            assert!(v5["site"].get(k).is_none(), "site.{k} must be deleted by the migration");
        }
        assert_eq!(v5["site"]["site_title"], "admindash4", "the rest of site survives");
        assert!(!migrate(&mut v5, AD4_STEPS).unwrap(), "second run: nothing left to change");
    }

    /// v0.0.5: the other two old branches. enabled=false is OFF
    /// (all three false) whatever hidden said; enabled=true +
    /// hidden=true is off home, off the anon nav, on for logged-in
    /// users — and RemoteShell's hidden=true branch is the same
    /// row as its hidden=false branch (navbar_anon false either
    /// way, by the new default).
    #[test]
    fn ad4_v5_to_v6_disabled_and_hidden_branches_migrate_to_v9() {
        let mut v5 = json!({
            "schema_version": 5,
            "site": {"board_hidden": true, "remoteshell_hidden": true, "kanban_hidden": false},
            "apps": [
                {"id": "board", "name": "Message Board", "route": "/board", "enabled": true, "order": 4},
                {"id": "remoteshell", "name": "RemoteShell", "route": "/remoteshell", "enabled": true, "order": 3},
                {"id": "kanban", "name": "Kanban", "route": "/kanban", "enabled": false, "order": 6}
            ]
        });
        assert!(migrate(&mut v5, AD4_STEPS).unwrap());
        assert_eq!(v5["schema_version"], current_version(AD4_STEPS));
        let vis = |id: &str| -> serde_json::Value {
            v5["apps"].as_array().unwrap().iter().find(|a| a["id"] == id).unwrap()["visibility"].clone()
        };
        assert_eq!(vis("board"), json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": true}), "hidden=true: off home (both audiences after the v27 split), off anon nav, on for logged-in");
        assert_eq!(vis("remoteshell"), json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": true}), "remoteshell hidden=true: same row as hidden=false");
        assert_eq!(vis("kanban"), json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": false}), "enabled=false is OFF even with hidden=false");
        assert!(v5["site"].get("board_hidden").is_none() && v5["site"].get("remoteshell_hidden").is_none());
    }

    /// v0.0.5: a file that already ships the new shape (the v1
    /// seed: `visibility` present, no old keys) keeps its rows
    /// untouched through the whole v1->v7 migration.
    #[test]
    fn ad4_v1_file_with_visibility_keeps_it() {
        let mut v1 = json!({
            "schema_version": 1,
            "site": {"site_title": "admindash4"},
            "apps": [
                {"id": "remoteshell", "name": "RemoteShell", "route": "/remoteshell",
                 "visibility": {"homepage": false, "navbar_anon": false, "navbar_logged_in": true}, "order": 3}
            ],
            "users": {"users": [{"username": "bob", "password": "bob", "role": "user"}]}
        });
        assert!(migrate(&mut v1, AD4_STEPS).unwrap());
        assert_eq!(v1["schema_version"], current_version(AD4_STEPS));
        assert_eq!(
            v1["apps"][0]["visibility"],
            json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": true}),
            "a shipped visibility row survives the migration; the v27 step (v0.0.45) splits `homepage` into both audiences"
        );
    }

    /// v0.0.6: a v6 file carrying the old placeholder default
    /// migrates to v7 with "Search…"; a custom placeholder and the
    /// rest of the file survive untouched; a site section with no
    /// placeholder at all gets the new default written in; and the
    /// migration is idempotent.
    #[test]
    fn ad4_v6_to_v7_rewrites_old_placeholder_only() {
        let mut v6 = json!({
            "schema_version": 6,
            "site": {"site_title": "admindash4", "search_placeholder": "Search everything… press / to search"}
        });
        assert!(migrate(&mut v6, AD4_STEPS).unwrap());
        assert_eq!(v6["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v6["site"]["search_placeholder"], "Search…");
        assert_eq!(v6["site"]["site_title"], "admindash4", "the rest of site survives");
        assert!(!migrate(&mut v6, AD4_STEPS).unwrap(), "second run: nothing left to change");
        assert_eq!(v6["site"]["search_placeholder"], "Search…");

        // A custom placeholder is never touched.
        let mut custom = json!({
            "schema_version": 6,
            "site": {"site_title": "admindash4", "search_placeholder": "Find my stuff"}
        });
        assert!(migrate(&mut custom, AD4_STEPS).unwrap());
        assert_eq!(custom["schema_version"], current_version(AD4_STEPS));
        assert_eq!(custom["site"]["search_placeholder"], "Find my stuff");

        // No placeholder key at all: the new default is written in
        // (so the file can never re-acquire the old code default).
        let mut missing = json!({
            "schema_version": 6,
            "site": {"site_title": "admindash4"}
        });
        assert!(migrate(&mut missing, AD4_STEPS).unwrap());
        assert_eq!(missing["site"]["search_placeholder"], "Search…");

        // No site section at all: nothing to rewrite, version only.
        let mut nosite = json!({"schema_version": 6, "tree": {"nodes": []}});
        assert!(migrate(&mut nosite, AD4_STEPS).unwrap());
        assert_eq!(nosite["schema_version"], current_version(AD4_STEPS));
        assert!(nosite.get("site").is_none(), "no site section is invented");
    }

    /// v0.0.13: the v7->v8 step — clock001's exact old triple is
    /// hardened, alert001's v1 shape becomes three buttons,
    /// async001 is appended once, navbar "top" flips to "left",
    /// ButtonBoard's homepage flips off; customs survive and a
    /// second run changes nothing.
    #[test]
    fn ad4_v7_to_v8_examples_and_defaults() {
        use crate::model::*;
        let mut v7 = json!({
            "schema_version": 7,
            "site": {"site_title": "admindash4", "navbar_position": "top"},
            "apps": [
                {"id": "buttonboard", "visibility": {"homepage": true, "navbar_anon": false, "navbar_logged_in": false}},
                {"id": "board", "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": true}}
            ],
            "widgets": {"widgets": [
                {"id": "clock001", "title": "Server time (calls /api/widget/time)", "owner": "admin", "height": 130,
                 "html": CLOCK001_OLD_HTML, "css": CLOCK001_OLD_CSS, "js": CLOCK001_OLD_JS},
                {"id": "alert001", "title": "Plain JavaScript button", "owner": "admin", "height": 80,
                 "html": ALERT001_V1_HTML, "css": "", "js": ALERT001_V1_JS},
                {"id": "mine", "title": "Mine", "owner": "admin", "height": 80,
                 "html": "<button>x</button>", "css": "", "js": "console.log(1);"}
            ]}
        });
        assert!(migrate(&mut v7, AD4_STEPS).unwrap());
        assert_eq!(v7["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v7["site"]["navbar_position"], "left");
        // v0.0.14 removed the buttonboard app mid-chain and
        // v0.0.20 re-added it as a visualiser — assert the end
        // state: exactly one buttonboard row, board untouched.
        assert_eq!(v7["apps"].as_array().unwrap().iter().filter(|a| a["id"] == "buttonboard").count(), 1, "one visualiser row at the end of the chain");
        // v0.0.67 order: buttonboard first, board second.
        assert_eq!(v7["apps"][1]["id"], "board");
        assert_eq!(v7["apps"][1]["visibility"]["homepage_anon"], true, "board untouched");
        assert_eq!(v7["apps"][1]["visibility"]["homepage_user"], true, "v27 split: both audiences carry the old homepage flag");
        let ws = v7["widgets"]["widgets"].as_array().unwrap();
        assert_eq!(ws.len(), 4, "async001 appended");
        assert_eq!(ws[0]["js"], CLOCK001_NEW_JS);
        assert_eq!(ws[1]["html"], ALERT001_NEW_HTML);
        assert_eq!(ws[2]["js"], "console.log(1);", "custom widget untouched");
        assert_eq!(ws[3]["id"], ASYNC001_ID);
        assert!(!migrate(&mut v7, AD4_STEPS).unwrap(), "second run: nothing left to change");
        assert_eq!(v7["widgets"]["widgets"].as_array().unwrap().len(), 4, "async001 not duplicated");
    }

    /// v0.0.14 (v8 -> v9): the ButtonBoard becomes the
    /// Administrative tree (groups -> folder nodes, entries ->
    /// child nodes, dividers -> divider nodes, secrets carried),
    /// the buttonboard key + app row are removed, the Links home
    /// default flips off — and a file that already HAS an
    /// Administrative tree keeps it (no double conversion).
    #[test]
    fn ad4_v8_to_v9_buttonboard_becomes_admin_tree() {
        let mut v8 = json!({
            "schema_version": 8,
            "apps": [
                {"id": "buttonboard", "visibility": {"homepage": false, "navbar_anon": false, "navbar_logged_in": false}},
                {"id": "links", "visibility": {"homepage": true, "navbar_anon": false, "navbar_logged_in": true}},
                {"id": "board", "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": true}}
            ],
            "buttonboard": {"groups": [
                {"title": "Servers", "entries": [
                    {"title": "NAS", "url": "https://nas/", "kind": "link", "tags": ["storage"], "comments": "main box", "secret": "admin/hunter2"},
                    {"title": "", "kind": "divider"}
                ]},
                {"title": "Empty Group", "entries": []}
            ]}
        });
        assert!(migrate(&mut v8, AD4_STEPS).unwrap());
        assert_eq!(v8["schema_version"], current_version(AD4_STEPS));
        assert!(v8.get("buttonboard").is_none(), "buttonboard key removed");
        let nodes = v8["admin_tree"]["nodes"].as_array().unwrap();
        assert_eq!(nodes.len(), 2, "two group nodes");
        assert_eq!(nodes[0]["title"], "Servers");
        let kids = nodes[0]["children"].as_array().unwrap();
        assert_eq!(kids.len(), 2);
        assert_eq!(kids[0]["url"], "https://nas/");
        assert_eq!(kids[0]["secret"], "admin/hunter2");
        assert_eq!(kids[0]["comments"], "main box");
        assert_eq!(kids[1]["kind"], "divider");
        let ids: Vec<&str> = nodes.iter().chain(kids.iter()).filter_map(|n| n["id"].as_str()).collect();
        assert_eq!(ids.len(), 4, "every converted node got an id");
        // The v8->v9 step removes the app row; the chain then
        // re-adds it in v10->v11 as a tree visualiser (v0.0.20) —
        // what this test pins is the DATA conversion above plus
        // exactly one row and no data section at the end.
        assert_eq!(v8["apps"].as_array().unwrap().iter().filter(|a| a["id"] == "buttonboard").count(), 1, "one visualiser row at the end of the chain");
        assert!(v8.get("buttonboard").is_none(), "buttonboard data section converted away");
        assert_eq!(v8["apps"][0]["visibility"]["homepage_anon"], false, "links flipped off (now first)");
        assert_eq!(v8["apps"][0]["visibility"]["homepage_user"], false, "v27 split: both audiences carry the old homepage flag");
        assert!(!migrate(&mut v8, AD4_STEPS).unwrap(), "idempotent");

        // A file that already has an Administrative tree keeps it.
        let mut have = json!({
            "schema_version": 8,
            "admin_tree": {"nodes": [{"id": "x1", "title": "Mine", "children": []}]},
            "buttonboard": {"groups": [{"title": "Old", "entries": []}]}
        });
        assert!(migrate(&mut have, AD4_STEPS).unwrap());
        assert_eq!(have["admin_tree"]["nodes"].as_array().unwrap().len(), 1, "existing tree kept");
        assert_eq!(have["admin_tree"]["nodes"][0]["title"], "Mine");
        assert!(have.get("buttonboard").is_none(), "buttonboard still removed");
    }

    /// v9 -> v10 (v0.0.16): bob becomes sas/operator; an install
    /// that already has a sas is left completely alone.
    #[test]
    fn ad4_v9_to_v10_bob_becomes_sas() {
        let mut v9 = json!({
            "schema_version": 9,
            "users": {"users": [
                {"username": "admin", "password": "admin", "role": "admin"},
                {"username": "bob", "password": "bob", "role": "user"}
            ]}
        });
        assert!(migrate(&mut v9, AD4_STEPS).unwrap());
        assert_eq!(v9["schema_version"], current_version(AD4_STEPS));
        let users = v9["users"]["users"].as_array().unwrap();
        assert!(users.iter().all(|u| u["username"] != "bob"));
        let sas = users.iter().find(|u| u["username"] == "sas").unwrap();
        assert_eq!(sas["password"], "operator");
        assert_eq!(sas["role"], "editor", "v36->v37: sas is power (role editor)");

        // sas exists + a default-password bob: the bob is the
        // seed leftover (v3->v4 re-adds him) and is removed; the
        // existing sas is untouched.
        let mut have = json!({
            "schema_version": 9,
            "users": {"users": [
                {"username": "sas", "password": "mine", "role": "user"},
                {"username": "bob", "password": "bob", "role": "user"}
            ]}
        });
        assert!(migrate(&mut have, AD4_STEPS).unwrap());
        let users = have["users"]["users"].as_array().unwrap();
        assert_eq!(users.iter().find(|u| u["username"] == "sas").unwrap()["password"], "mine", "existing sas untouched");
        assert!(users.iter().all(|u| u["username"] != "bob"), "default bob removed when sas exists");

        // sas exists + a CUSTOMISED bob: a real account, kept.
        let mut custom = json!({
            "schema_version": 9,
            "users": {"users": [
                {"username": "sas", "password": "mine", "role": "user"},
                {"username": "bob", "password": "s3cret", "role": "user"}
            ]}
        });
        assert!(migrate(&mut custom, AD4_STEPS).unwrap());
        let users = custom["users"]["users"].as_array().unwrap();
        assert!(users.iter().any(|u| u["username"] == "bob" && u["password"] == "s3cret"), "customised bob kept");
    }

    /// v0.0.23 (v11->v12): duplicate / mis-cased app rows collapse
    /// to one canonical row, and the Button Board's navbar_anon
    /// default flips off exactly once.
    #[test]
    fn ad4_v11_to_v12_normalises_apps_and_hides_buttonboard_from_anon_nav() {
        let mut v11 = json!({
            "schema_version": 11,
            "apps": [
                {"id": "buttonBoard", "name": "Button Board", "route": "/buttonboard",
                 "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": true}, "order": 7},
                {"id": "buttonboard", "name": "Duplicate", "route": "/buttonboard",
                 "visibility": {"homepage": false, "navbar_anon": true, "navbar_logged_in": true}, "order": 8},
                {"id": "board", "name": "Message Board", "route": "/board",
                 "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": true}, "order": 1}
            ]
        });
        assert!(migrate(&mut v11, AD4_STEPS).unwrap());
        assert_eq!(v11["schema_version"], current_version(AD4_STEPS));
        let apps = v11["apps"].as_array().unwrap();
        let bb: Vec<_> = apps.iter().filter(|a| a["id"].as_str().unwrap().eq_ignore_ascii_case("buttonboard")).collect();
        assert_eq!(bb.len(), 1, "one buttonboard row after normalisation");
        assert_eq!(bb[0]["id"], "buttonboard", "id canonicalised");
        assert_eq!(bb[0]["visibility"]["homepage_anon"], true, "first row wins — the ticked homepage flag survives");
        assert_eq!(bb[0]["visibility"]["homepage_user"], true, "v27 split: both audiences carry the old homepage flag");
        assert_eq!(bb[0]["visibility"]["navbar_anon"], false, "navbar_anon flipped off once");
        assert_eq!(bb[0]["visibility"]["navbar_logged_in"], true);

        // A file with no buttonboard row at all gets one, with the
        // same defaults — and the v13->v14 step appends the
        // dns-dhcp-cleaner row too.
        let mut bare = json!({"schema_version": 11, "apps": []});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        let apps = bare["apps"].as_array().unwrap();
        // v0.0.67: + the sync row (v33->v34), renumbered.
        assert_eq!(apps.len(), 3, "buttonboard + sync + dns-dhcp-cleaner rows");
        assert_eq!(apps[0]["id"], "buttonboard");
        assert_eq!(apps[0]["visibility"]["navbar_anon"], false);
        // v0.0.36 §6: a re-added buttonboard row has no saved
        // order, so it ships first (order 0 sorts before every
        // shipped 1-based order) without touching any other row.
        assert_eq!(apps[0]["order"], 1, "v0.0.67 renumber: buttonboard first");
        assert_eq!(apps[1]["id"], "dns-dhcp-cleaner");
        assert_eq!(apps[2]["id"], "sync");
        // v0.0.30: the appended row is ALL OFF — hidden until an
        // admin checks a box in Manage.
        assert_eq!(apps[1]["visibility"]["homepage_anon"], false);
        assert_eq!(apps[1]["visibility"]["homepage_user"], false, "v27 split: both audiences carry the old homepage flag");
        assert_eq!(apps[1]["visibility"]["navbar_anon"], false);
        assert_eq!(apps[1]["visibility"]["navbar_logged_in"], false);
    }

    /// v0.0.27 (v12->v13): the trees registry is created from
    /// nothing, existing entries survive, and NO node is touched
    /// — a node keeps its title/url/tags exactly, and loads with
    /// no "New!" flag (the flag fields are serde defaults).
    #[test]
    fn ad4_v12_to_v13_creates_registry_and_wipes_nothing() {
        let mut v12 = json!({
            "schema_version": 12,
            "tree": {"nodes": [
                {"id": "n1", "title": "Docs", "url": "https://example.com/docs", "tags": ["docs", "rust"], "comments": "keep me", "secret": "s3cret"}
            ]},
            "admin_tree": {"nodes": [
                {"id": "a1", "title": "Admin item", "url": "https://example.com/admin"}
            ]}
        });
        assert!(migrate(&mut v12, AD4_STEPS).unwrap());
        assert_eq!(v12["schema_version"], current_version(AD4_STEPS));
        let reg = v12["tree"]["trees"].as_array().unwrap();
        assert_eq!(reg.len(), 2, "the two built-ins, nothing else");
        assert_eq!(reg[0]["id"], "bookmarks");
        assert_eq!(reg[0]["name"], "Bookmarks");
        assert_eq!(reg[0]["nodes_key"], "tree");
        assert_eq!(reg[1]["id"], "admin");
        assert_eq!(reg[1]["name"], "Administrative");
        assert_eq!(reg[1]["nodes_key"], "admin_tree");
        // The nodes are byte-identical apart from the version stamp:
        // title, url, tags, comments, secret all survive, and no
        // New! field was invented on them.
        let n = &v12["tree"]["nodes"][0];
        assert_eq!(n["title"], "Docs");
        assert_eq!(n["url"], "https://example.com/docs");
        assert_eq!(n["tags"], json!(["docs", "rust"]));
        assert_eq!(n["comments"], "keep me");
        assert_eq!(n["secret"], "s3cret");
        assert!(n.get("is_new").is_none(), "no flag field is written by the migration");
        assert!(n.get("new_set_at").is_none());
        assert_eq!(v12["admin_tree"]["nodes"][0]["title"], "Admin item");
        // …and a flagged node (hand-written new fields) round-trips
        // through the migration untouched.
        let mut flagged = json!({
            "schema_version": 12,
            "tree": {"nodes": [
                {"id": "n9", "title": "Fresh", "url": "https://example.com", "is_new": true, "new_set_at": "2026-11-28T00:00:00Z", "new_duration_hours": 72}
            ]}
        });
        assert!(migrate(&mut flagged, AD4_STEPS).unwrap());
        assert_eq!(flagged["tree"]["nodes"][0]["is_new"], true);
        assert_eq!(flagged["tree"]["nodes"][0]["new_duration_hours"], 72);
        assert!(!migrate(&mut v12, AD4_STEPS).unwrap(), "second run: nothing left to change");
        assert_eq!(v12["tree"]["trees"].as_array().unwrap().len(), 2, "no duplicate registry entries on re-run");
    }

    /// v0.0.27 (v12->v13): a registry that already exists — a
    /// renamed built-in and a hand-added clone — survives the
    /// migration with its names and nodes intact.
    #[test]
    fn ad4_v12_to_v13_keeps_existing_registry() {
        let mut v12 = json!({
            "schema_version": 12,
            "tree": {"nodes": [], "trees": [
                {"id": "bookmarks", "name": "Links", "builtin": true, "nodes_key": "tree", "nodes": []},
                {"id": "clone01", "name": "Bookmarks2", "builtin": false, "nodes_key": "", "nodes": [
                    {"id": "c1", "title": "Cloned item", "url": "https://example.com"}
                ]}
            ]},
            "admin_tree": {"nodes": []}
        });
        assert!(migrate(&mut v12, AD4_STEPS).unwrap());
        assert_eq!(v12["schema_version"], current_version(AD4_STEPS));
        let reg = v12["tree"]["trees"].as_array().unwrap();
        assert_eq!(reg.len(), 3, "renamed built-in + clone + the missing Administrative entry");
        assert_eq!(reg[0]["name"], "Links", "the rename survives");
        let clone = reg.iter().find(|e| e["id"] == "clone01").unwrap();
        assert_eq!(clone["name"], "Bookmarks2");
        assert_eq!(clone["nodes"][0]["title"], "Cloned item", "the clone's nodes survive");
        assert!(reg.iter().any(|e| e["id"] == "admin"), "the missing built-in is added back");
    }

    /// v13 -> v14 (v0.0.27): the dns-dhcp-cleaner apps row is
    /// appended once for existing installs; a file that already
    /// has it — or an admin who deleted it on purpose — keeps
    /// exactly the row it had. Nothing else is touched.
    #[test]
    fn ad4_v13_to_v14_appends_dns_dhcp_cleaner_row_once() {
        let mut v13 = json!({
            "schema_version": 13,
            "apps": [
                {"id": "board", "name": "Message Board", "route": "/board",
                 "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": true}, "order": 3}
            ]
        });
        assert!(migrate(&mut v13, AD4_STEPS).unwrap());
        assert_eq!(v13["schema_version"], current_version(AD4_STEPS));
        let apps = v13["apps"].as_array().unwrap();
        assert_eq!(apps.len(), 3, "the old row + cleaner + sync (v0.0.67)");
        let row = apps.iter().find(|a| a["id"] == "dns-dhcp-cleaner").unwrap();
        assert_eq!(row["name"], "DNS/DHCP Cleaner");
        assert_eq!(row["route"], "/dns-dhcp-cleaner");
        assert_eq!(row["visibility"]["navbar_anon"], false);
        // v0.0.30: the appended row is ALL OFF — hidden until an
        // admin checks a box in Manage.
        assert_eq!(row["visibility"]["homepage_anon"], false);
        assert_eq!(row["visibility"]["homepage_user"], false, "v27 split: both audiences carry the old homepage flag");
        assert_eq!(row["visibility"]["navbar_logged_in"], false);
        assert_eq!(row["order"], 2, "v0.0.68 renumber: board, cleaner, sync");
        assert!(!migrate(&mut v13, AD4_STEPS).unwrap(), "idempotent");

        // A file that already has the row keeps it untouched —
        // including a hand-edited name or order.
        let mut has = json!({
            "schema_version": 13,
            "apps": [
                {"id": "dns-dhcp-cleaner", "name": "My Cleaner", "route": "/dns-dhcp-cleaner",
                 "visibility": {"homepage": false, "navbar_anon": false, "navbar_logged_in": true}, "order": 99}
            ]
        });
        assert!(migrate(&mut has, AD4_STEPS).unwrap());
        let apps = has["apps"].as_array().unwrap();
        assert_eq!(apps.len(), 2, "no duplicate cleaner row (+ sync, v0.0.67)");
        let cleaner = apps.iter().find(|a| a["id"] == "dns-dhcp-cleaner").unwrap();
        assert_eq!(cleaner["name"], "My Cleaner", "the admin's row name is untouched");
        assert_eq!(cleaner["order"], 1, "v0.0.68 renumber puts it before Sync");
    }

    /// v0.0.28 (v14 -> v15 + v15 -> v16 + v16 -> v17): a v14 file gains an
    /// empty `widget_history`, a default `backup_meta` and the
    /// placeholder `dns_dhcp` section, and
    /// nothing else is touched; existing sections survive an
    /// upgrade untouched; a fresh v17 file migrates to nothing.
    #[test]
    fn ad4_v14_to_v17_adds_widget_history_backup_meta_and_dns_dhcp() {
        let mut v14 = json!({
            "schema_version": 14,
            "site": {"site_title": "admindash4"},
            "apps": [{"id": "board", "name": "Message Board", "route": "/board",
                "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": true}, "order": 3}]
        });
        assert!(migrate(&mut v14, AD4_STEPS).unwrap());
        assert_eq!(v14["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v14["widget_history"], json!([]), "v14->v15 adds the empty section");
        assert_eq!(v14["backup_meta"], json!({
            "last_snapshot_at": "", "last_snapshot_stamp": "",
            "last_snapshot_file_count": 0, "last_snapshot_app_version": ""
        }), "v15->v16 adds the default section");
        assert_eq!(v14["dns_dhcp"]["domain"], json!("example.local"), "v16->v17 adds the placeholder cleaner config");
        assert_eq!(v14["dns_dhcp"]["sites"][0]["dns_server"], json!("dc01.example.local"));
        assert_eq!(v14["dns_dhcp"]["runs"], json!([]), "no runs seeded");
        assert_eq!(v14["site"]["site_title"], "admindash4", "the rest survives");
        assert_eq!(v14["apps"].as_array().unwrap().len(), 2, "board + sync (v0.0.67); no cleaner row re-appended");
        assert!(!migrate(&mut v14, AD4_STEPS).unwrap(), "idempotent");

        // Existing sections are never overwritten by the upgrade.
        let mut has = json!({
            "schema_version": 14,
            "widget_history": [{"timestamp": "2026-11-28T00:00:00Z", "widget_id": "w1",
                "widget_title": "W", "username": "admin", "event": "launch",
                "command": "", "level": "", "message": "Opened widget workbench"}],
            "backup_meta": {"last_snapshot_at": "2026-11-28T00:00:00Z",
                "last_snapshot_stamp": "20261128-000000-000", "last_snapshot_file_count": 1,
                "last_snapshot_app_version": "0.0.27"}
        });
        assert!(migrate(&mut has, AD4_STEPS).unwrap());
        assert_eq!(has["schema_version"], current_version(AD4_STEPS));
        assert_eq!(has["widget_history"].as_array().unwrap().len(), 1, "imported history survives");
        assert_eq!(has["widget_history"][0]["widget_id"], "w1");
        assert_eq!(has["backup_meta"]["last_snapshot_stamp"], "20261128-000000-000", "recorded stamp survives");

        // Fresh install shape (already v17, no AD/cleaner config):
        // v17->v18 adds the master flag OFF — "never configured"
        // (see ad4_v17_to_v18), so a fresh v17 file is NOT a no-op
        // any more, but the flag it gains is false.
        let mut fresh = json!({"schema_version": 17, "widget_history": [], "backup_meta": {
            "last_snapshot_at": "", "last_snapshot_stamp": "",
            "last_snapshot_file_count": 0, "last_snapshot_app_version": ""}});
        assert!(migrate(&mut fresh, AD4_STEPS).unwrap());
        assert_eq!(fresh["schema_version"], current_version(AD4_STEPS));
        assert_eq!(fresh["ad"]["ad_tools_enabled"], json!(false), "never configured → master off");
    }

    /// v0.0.28: the v11 seed (the file fresh installs ship)
    /// migrates through ALL steps in order to v17 — the
    /// dns-dhcp-cleaner row, the empty widget_history and the
    /// default backup_meta all land, and the seed's own data
    /// (title, trees, widgets) survives the whole chain.
    #[test]
    fn ad4_v11_seed_migrates_through_all_steps_to_v17() {
        let mut v: Value = serde_json::from_str(include_str!("../seed/admindash4.json")).unwrap();
        assert_eq!(v["schema_version"], 11, "the seed ships v11");
        assert!(migrate(&mut v, AD4_STEPS).unwrap());
        assert_eq!(v["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v["widget_history"], json!([]));
        assert_eq!(v["backup_meta"]["last_snapshot_stamp"], "");
        assert_eq!(v["backup_meta"]["last_snapshot_file_count"], 0);
        assert_eq!(v["dns_dhcp"]["domain"], json!("example.local"), "seed gains the placeholder cleaner config");
        assert_eq!(v["dns_dhcp"]["creds"]["use_ad_service_account"], json!(false), "v0.0.35: a fresh install does NOT reuse the AD service account by default");
        assert_eq!(v["ad"]["cleaner_enabled"], json!(true), "v16->v17 turns the AD cleaner switch on");
        assert_eq!(v["ad"]["ad_tools_enabled"], json!(false), "the seed ships the v0.0.29 master flag OFF, and v17->v18 never rewrites an explicit flag");
        assert!(v["apps"].as_array().unwrap().iter().any(|a| a["id"] == "dns-dhcp-cleaner"));
        assert_eq!(v["site"]["site_title"], "admindash4");
        assert!(!v["tree"]["nodes"].as_array().unwrap().is_empty(), "seed tree survives");
        assert!(!migrate(&mut v, AD4_STEPS).unwrap(), "idempotent");
    }

    /// v0.0.28 (v16 -> v17): a fresh v16 file gains the placeholder
    /// `dns_dhcp` section and `ad.cleaner_enabled = true`; a file
    /// that already has a configured cleaner keeps it untouched
    /// (real servers, real runs, real passwords are never
    /// overwritten by the upgrade); a fresh v17 file is a no-op.
    #[test]
    fn ad4_v16_to_v17_adds_dns_dhcp_and_keeps_existing() {
        let mut v16 = json!({
            "schema_version": 16,
            "ad": {"domain": "example.local", "enabled": false, "username": "", "password": ""},
            "apps": []
        });
        assert!(migrate(&mut v16, AD4_STEPS).unwrap());
        assert_eq!(v16["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v16["dns_dhcp"]["domain"], json!("example.local"));
        assert_eq!(v16["dns_dhcp"]["sites"][0]["network"], json!("10.0.0.0/16"));
        // v0.0.30: the scan default is 192.168.0.0/24 (the site
        // network above stays 10.0.0.0/16).
        assert_eq!(v16["dns_dhcp"]["scan_ranges"], json!(["192.168.0.0/24"]));
        assert_eq!(v16["dns_dhcp"]["dhcp_servers"][0]["failover_group"], json!("dhcp-failover"));
        assert_eq!(v16["ad"]["cleaner_enabled"], json!(true));
        assert!(!migrate(&mut v16, AD4_STEPS).unwrap(), "idempotent");

        // Existing cleaner config survives: nothing is overwritten.
        let mut has = json!({
            "schema_version": 16,
            "ad": {"cleaner_enabled": false},
            "dns_dhcp": {"enabled": false, "domain": "corp.local", "runs": [{"id": "r1"}]}
        });
        assert!(migrate(&mut has, AD4_STEPS).unwrap());
        assert_eq!(has["schema_version"], current_version(AD4_STEPS));
        assert_eq!(has["dns_dhcp"]["domain"], json!("corp.local"), "real domain survives");
        assert_eq!(has["dns_dhcp"]["enabled"], json!(false));
        assert_eq!(has["dns_dhcp"]["runs"].as_array().unwrap().len(), 1, "run history survives");
        assert_eq!(has["ad"]["cleaner_enabled"], json!(false), "an admin's off switch survives");
    }

    /// v0.0.29 §1 (v17 -> v18): the AD/DNS master flag is set from
    /// the cleaner's current enabled state — but ONLY when the file
    /// does not already carry the flag. Both switches explicitly
    /// on -> master on (an existing install keeps access); either
    /// switch off -> master off; no cleaner config at all -> master
    /// off ("never configured"); an explicit flag is never
    /// rewritten (the fresh seed ships it OFF).
    #[test]
    fn ad4_v17_to_v18_sets_master_flag_from_cleaner_state() {
        // Cleaner enabled on both switches: master on.
        let mut on = json!({
            "schema_version": 17,
            "ad": {"cleaner_enabled": true},
            "dns_dhcp": {"enabled": true, "domain": "corp.local"}
        });
        assert!(migrate(&mut on, AD4_STEPS).unwrap());
        assert_eq!(on["schema_version"], current_version(AD4_STEPS));
        assert_eq!(on["ad"]["ad_tools_enabled"], json!(true), "cleaner enabled → master on");
        assert!(!migrate(&mut on, AD4_STEPS).unwrap(), "idempotent");

        // AD switch off: master off, even though the cleaner's own
        // switch is on.
        let mut ad_off = json!({
            "schema_version": 17,
            "ad": {"cleaner_enabled": false},
            "dns_dhcp": {"enabled": true}
        });
        assert!(migrate(&mut ad_off, AD4_STEPS).unwrap());
        assert_eq!(ad_off["ad"]["ad_tools_enabled"], json!(false));

        // Cleaner's own switch off: master off.
        let mut cfg_off = json!({
            "schema_version": 17,
            "ad": {"cleaner_enabled": true},
            "dns_dhcp": {"enabled": false}
        });
        assert!(migrate(&mut cfg_off, AD4_STEPS).unwrap());
        assert_eq!(cfg_off["ad"]["ad_tools_enabled"], json!(false));

        // No cleaner config at all: master off ("never configured").
        let mut never = json!({"schema_version": 17, "site": {"site_title": "admindash4"}});
        assert!(migrate(&mut never, AD4_STEPS).unwrap());
        assert_eq!(never["ad"]["ad_tools_enabled"], json!(false));

        // An explicit flag is never rewritten — off stays off even
        // with the cleaner on (the fresh seed's shape), and on
        // stays on even with the cleaner off.
        let mut explicit_off = json!({
            "schema_version": 17,
            "ad": {"cleaner_enabled": true, "ad_tools_enabled": false},
            "dns_dhcp": {"enabled": true}
        });
        assert!(migrate(&mut explicit_off, AD4_STEPS).unwrap());
        assert_eq!(explicit_off["ad"]["ad_tools_enabled"], json!(false), "explicit off wins");
        let mut explicit_on = json!({
            "schema_version": 17,
            "ad": {"cleaner_enabled": false, "ad_tools_enabled": true},
            "dns_dhcp": {"enabled": false}
        });
        assert!(migrate(&mut explicit_on, AD4_STEPS).unwrap());
        assert_eq!(explicit_on["ad"]["ad_tools_enabled"], json!(true), "explicit on wins");
    }

    /// v0.0.29 item 4: the migration plan is exactly the steps
    /// `migrate` walks — v11 plans every remaining step, a
    /// current file plans none, and a newer-than-known version
    /// plans none either (migrate refuses it; the binary reports
    /// the refusal, never a plan). The expectations derive from
    /// `current_version`, not a hardcoded number, so the NEXT
    /// step a worker adds does not break this test — the plan is
    /// the range, whatever its end is.
    #[test]
    fn migration_plan_lists_each_step_once() {
        let cur = current_version(AD4_STEPS);
        assert_eq!(
            migration_plan(11, AD4_STEPS),
            (11..cur).map(|v| (v, v + 1)).collect::<Vec<_>>()
        );
        assert_eq!(migration_plan(cur - 1, AD4_STEPS), vec![(cur - 1, cur)]);
        assert!(migration_plan(cur, AD4_STEPS).is_empty(), "current: no-op");
        assert!(migration_plan(99, AD4_STEPS).is_empty(), "newer: refused, not planned");
        assert!(migrate(
            &mut json!({"schema_version": 99}),
            AD4_STEPS
        )
        .is_err());
    }

    /// v0.0.30 (v18 -> v19): kanban `desc` becomes `contents`
    /// and every card and column gains a `color` key ("" = no
    /// accent). The plain text survives the rename verbatim; a
    /// file with no kanban section is a no-op for this step; a
    /// file that already carries `contents` keeps it.
    #[test]
    fn ad4_v18_to_v19_renames_desc_and_adds_colour() {
        let mut v18 = json!({
            "schema_version": 18,
            "kanban": {"columns": [
                {"id": "todo", "title": "To do", "cards": [
                    {"id": "c1", "title": "Plain", "desc": "just text", "tags": []},
                    {"id": "c2", "title": "Rich", "desc": "old", "contents": "<p><strong>new</strong></p>", "tags": []},
                    {"id": "c3", "title": "Bare", "tags": []}
                ]},
                {"id": "done", "title": "Done", "cards": []}
            ]}
        });
        assert!(migrate(&mut v18, AD4_STEPS).unwrap());
        assert_eq!(v18["schema_version"], current_version(AD4_STEPS));
        // v0.0.37: the chain now continues to v23, which wraps
        // the single board into kanban.boards[0] — the columns
        // this test checks live there now.
        let cols = v18["kanban"]["boards"][0]["columns"].as_array().unwrap();
        assert_eq!(cols[0]["color"], json!(""), "column gains an empty colour");
        assert_eq!(cols[1]["color"], json!(""));
        let cards = cols[0]["cards"].as_array().unwrap();
        assert_eq!(cards[0]["contents"], json!("just text"), "plain text survives the rename");
        assert!(cards[0].get("desc").is_none(), "old key is gone");
        assert_eq!(cards[0]["color"], json!(""), "card gains an empty colour");
        assert_eq!(cards[1]["contents"], json!("<p><strong>new</strong></p>"), "existing contents wins over desc");
        assert!(cards[1].get("desc").is_none());
        assert_eq!(cards[2]["contents"], json!(""), "a card with neither key gets empty contents");
        assert!(!migrate(&mut v18, AD4_STEPS).unwrap(), "idempotent");

        // No kanban section at all: the step is a no-op (only the
        // version stamp moves).
        let mut bare = json!({"schema_version": 18, "site": {"site_title": "admindash4"}});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert_eq!(bare["schema_version"], current_version(AD4_STEPS));
        assert!(bare.get("kanban").is_none());
    }

    /// v0.0.32 (v19 -> v20): the cleaner baseline stores its
    /// fetched records. A v19 baseline carries counts only — the
    /// step adds the seven empty record/zone keys and NEVER
    /// rewrites the counts (a file that says "8 A records" keeps
    /// saying 8; the empty vecs are honest about "not stored
    /// yet"). Unknown fields anywhere in the file survive the
    /// whole chain (see the test below this one).
    #[test]
    fn ad4_v19_to_v20_adds_baseline_record_vecs() {
        let mut v19 = json!({
            "schema_version": 19,
            "dns_dhcp": {
                "enabled": true,
                "baseline": {
                    "site": "site-a",
                    "dns_fetched_at": "2026-11-30T00:00:00Z",
                    "dns_a": 8, "ptr": 9,
                    "dhcp_fetched_at": "2026-11-30T00:00:00Z",
                    "reservations": 6, "leases": 6
                },
                "runs": []
            },
            "weird_unknown_key": {"kept": true}
        });
        assert!(migrate(&mut v19, AD4_STEPS).unwrap());
        assert_eq!(v19["schema_version"], current_version(AD4_STEPS));
        let b = &v19["dns_dhcp"]["baseline"];
        for key in ["dns_a_records", "ptr_records", "reservation_records", "lease_records", "dns_zones", "reverse_zones", "missing_zones"] {
            assert_eq!(b[key], json!([]), "baseline gains an empty {key}");
        }
        assert_eq!(b["dns_a"], json!(8), "the counts are never rewritten");
        assert_eq!(b["ptr"], json!(9));
        assert_eq!(b["reservations"], json!(6));
        assert_eq!(b["leases"], json!(6));
        assert_eq!(b["site"], json!("site-a"));
        assert_eq!(v19["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        assert!(!migrate(&mut v19, AD4_STEPS).unwrap(), "idempotent");

        // A baseline that already carries records (a v20 file
        // re-migrated, or a hand-edited one) is never wiped.
        let mut has = json!({
            "schema_version": 19,
            "dns_dhcp": {"baseline": {
                "site": "site-a", "dns_a": 1, "ptr": 0, "reservations": 0, "leases": 0,
                "dns_a_records": [{"hostname": "host-a", "ip": "10.0.1.10", "zone": "example.local"}],
                "ptr_records": [], "reservation_records": [], "lease_records": [],
                "dns_zones": ["example.local"], "reverse_zones": [], "missing_zones": ["ghost.local"]
            }}
        });
        assert!(migrate(&mut has, AD4_STEPS).unwrap());
        assert_eq!(has["dns_dhcp"]["baseline"]["dns_a_records"].as_array().unwrap().len(), 1, "stored records survive the migration");
        assert_eq!(has["dns_dhcp"]["baseline"]["missing_zones"], json!(["ghost.local"]));

        // No dns_dhcp section at all: the step is a no-op (only
        // the version stamp moves).
        let mut bare = json!({"schema_version": 19, "site": {"site_title": "admindash4"}});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert_eq!(bare["schema_version"], current_version(AD4_STEPS));
        assert!(bare.get("dns_dhcp").is_none());
    }

    /// v0.0.33 (v20 -> v21): the stored old-default favicon
    /// ("/static/icons/home.svg") becomes the generated ICO.
    /// Only the exact old-default string (and an empty string,
    /// which was never a deliberate choice) moves — a custom
    /// upload and any other picked icon survive, as do unknown
    /// fields. A file with no favicon_url key at all is a no-op
    /// for this step (the new serde default covers it).
    /// NOTE (v0.0.34): `migrate` runs EVERY step, so a v20 file
    /// ends at the current version (22) with the PNG — the ICO
    /// is only the intermediate value after v20->v21, rewritten
    /// again by v21->v22. The assertions below pin the END
    /// state; the v21->v22 test below pins the step itself.
    #[test]
    fn ad4_v20_to_v21_rewrites_old_default_favicon_only() {
        let mut v20 = json!({
            "schema_version": 20,
            "site": {"site_title": "admindash4", "favicon_url": "/static/icons/home.svg"},
            "weird_unknown_key": {"kept": true}
        });
        assert!(migrate(&mut v20, AD4_STEPS).unwrap());
        assert_eq!(v20["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v20["site"]["favicon_url"], json!("/static/favicon.png"), "old default becomes the PNG (via the ICO in v20->v21, then the PNG in v21->v22)");
        assert_eq!(v20["site"]["site_title"], json!("admindash4"), "nothing else in site is touched");
        assert_eq!(v20["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        assert!(!migrate(&mut v20, AD4_STEPS).unwrap(), "idempotent");

        // An empty favicon_url (a hand edit; the save path already
        // normalises "" to the default) is the same "no choice made".
        let mut empty = json!({
            "schema_version": 20,
            "site": {"site_title": "admindash4", "favicon_url": ""}
        });
        assert!(migrate(&mut empty, AD4_STEPS).unwrap());
        assert_eq!(empty["site"]["favicon_url"], json!("/static/favicon.png"));

        // A custom upload is the admin's choice — never rewritten.
        let mut custom = json!({
            "schema_version": 20,
            "site": {"site_title": "admindash4", "favicon_url": "/uploads/favicons/0123456789abcdef0123456789abcdef.png"}
        });
        assert!(migrate(&mut custom, AD4_STEPS).unwrap());
        assert_eq!(
            custom["site"]["favicon_url"],
            json!("/uploads/favicons/0123456789abcdef0123456789abcdef.png"),
            "custom upload survives"
        );

        // Any other deliberately picked built-in icon survives too
        // — the step rewrites the exact old-default string only.
        let mut picked = json!({
            "schema_version": 20,
            "site": {"site_title": "admindash4", "favicon_url": "/static/icons/star.svg"}
        });
        assert!(migrate(&mut picked, AD4_STEPS).unwrap());
        assert_eq!(picked["site"]["favicon_url"], json!("/static/icons/star.svg"));

        // No favicon_url key at all: the step is a no-op (only the
        // version stamp moves); the new serde default covers it.
        let mut bare = json!({"schema_version": 20, "site": {"site_title": "admindash4"}});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert_eq!(bare["schema_version"], current_version(AD4_STEPS));
        assert!(bare["site"].get("favicon_url").is_none());

        // No site section at all: same, a no-op.
        let mut nosite = json!({"schema_version": 20, "tree": {"nodes": []}});
        assert!(migrate(&mut nosite, AD4_STEPS).unwrap());
        assert!(nosite.get("site").is_none());
    }

    /// v0.0.37 (v22 -> v23): a single-board kanban file is wrapped
    /// into boards[0] ("Main Board") and `columns` is removed.
    #[test]
    fn ad4_v22_to_v23_wraps_single_kanban_board() {
        let mut v22 = json!({
            "schema_version": 22,
            "kanban": {"columns": [{"id": "todo", "title": "To do", "cards": [{"id": "c1", "title": "One"}]}]}
        });
        assert!(migrate(&mut v22, AD4_STEPS).unwrap());
        assert_eq!(v22["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v22["kanban"]["boards"][0]["id"], json!("main"));
        assert_eq!(v22["kanban"]["boards"][0]["title"], json!("Main Board"));
        assert_eq!(v22["kanban"]["boards"][0]["columns"][0]["cards"][0]["title"], json!("One"));
        assert!(v22["kanban"].get("columns").is_none(), "legacy columns key removed");
        assert!(!migrate(&mut v22, AD4_STEPS).unwrap(), "idempotent");
        // A file already carrying boards is untouched apart from the stamp.
        let mut has = json!({"schema_version": 22, "kanban": {"boards": [{"id": "b1", "title": "Work", "columns": []}]}});
        assert!(migrate(&mut has, AD4_STEPS).unwrap());
        assert_eq!(has["kanban"]["boards"][0]["title"], json!("Work"));
    }

    /// v0.0.38 (v23 -> v24): the tree registry is made whole
    /// (both built-ins present and named, admin flagged) and
    /// `admin_bookmarks.lists` appears as [] when absent. A
    /// renamed built-in KEEPS its name (the step only fills
    /// missing pieces — resets, not migrations, restore names).
    #[test]
    fn ad4_v23_to_v24_makes_registry_whole() {
        let mut v23 = json!({
            "schema_version": 23,
            "tree": {"nodes": [], "trees": [{"id": "clone1", "name": "Trips", "nodes": []}]},
            "admin_bookmarks": {"bookmarks": []}
        });
        assert!(migrate(&mut v23, AD4_STEPS).unwrap());
        // v0.0.39: the chain continues to v25 — the registry
        // assertions below are about what the v24 step did, so
        // only the final stamp moved (24 -> current).
        assert_eq!(v23["schema_version"], current_version(AD4_STEPS));
        let reg = v23["tree"]["trees"].as_array().unwrap();
        assert_eq!(reg[0]["id"], json!("bookmarks"));
        assert_eq!(reg[0]["name"], json!("Bookmarks"));
        assert_eq!(reg[1]["id"], json!("admin"));
        assert_eq!(reg[1]["name"], json!("Administrative"));
        assert_eq!(reg[1]["admin_only"], json!(true));
        assert_eq!(reg[2]["name"], json!("Trips"), "clones untouched");
        assert_eq!(v23["admin_bookmarks"]["lists"], json!([]));
        assert!(!migrate(&mut v23, AD4_STEPS).unwrap(), "idempotent");
        // A renamed built-in keeps its name through the step.
        let mut renamed = json!({
            "schema_version": 23,
            "tree": {"nodes": [], "trees": [
                {"id": "bookmarks", "name": "Links", "builtin": true, "nodes_key": "tree"},
                {"id": "admin", "name": "Ops", "builtin": true, "nodes_key": "admin_tree"}
            ]}
        });
        assert!(migrate(&mut renamed, AD4_STEPS).unwrap());
        assert_eq!(renamed["tree"]["trees"][0]["name"], json!("Links"));
        assert_eq!(renamed["tree"]["trees"][1]["name"], json!("Ops"));
        assert_eq!(renamed["tree"]["trees"][1]["admin_only"], json!(true));
    }

    /// v0.0.39 (v24 -> v25): flat My Bookmarks become Node trees
    /// inside their lists — title/url/tags/order/list membership
    /// preserved, pinned carried in the node's extra map, the
    /// flat array emptied, and a v24 backup shape (flat bookmarks,
    /// a name-override default entry, a cloned list) converts
    /// completely.
    #[test]
    fn ad4_v24_to_v25_bookmarks_become_node_trees() {
        let mut v24 = json!({
            "schema_version": 24,
            "admin_bookmarks": {
                "bookmarks": [
                    {"id": "b1", "username": "admin", "title": "NAS", "url": "https://nas/", "comments": "the box", "tags": ["infra"], "pinned": true, "new_window": false, "updated_at": "2026-11-01T00:00:00Z", "icon": "server", "custom_icon": null, "list_id": ""},
                    {"id": "b2", "username": "admin", "title": "Trip", "url": "https://trip.example", "comments": "", "tags": [], "pinned": false, "new_window": true, "updated_at": "", "icon": null, "custom_icon": null, "list_id": "l1"},
                    {"id": "b3", "username": "editor", "title": "Ed link", "url": "https://ed.example", "desc": "old desc field", "tags": [], "pinned": false}
                ],
                "lists": [
                    {"id": "default", "username": "admin", "name": "Mine!"},
                    {"id": "l1", "username": "admin", "name": "Trips"}
                ]
            }
        });
        assert!(migrate(&mut v24, AD4_STEPS).unwrap());
        // v0.0.42: the chain continues past v25 to v26 (the trash
        // section) — this test's subject is the v24 -> v25
        // conversion, so it asserts the CURRENT end of the chain.
        assert_eq!(v24["schema_version"], current_version(AD4_STEPS));
        let ab = &v24["admin_bookmarks"];
        assert_eq!(ab["bookmarks"], json!([]), "flat array emptied");
        let lists = ab["lists"].as_array().unwrap();
        let def = lists.iter().find(|l| l["id"] == json!("default") && l["username"] == json!("admin")).unwrap();
        assert_eq!(def["name"], json!("Mine!"), "the v0.0.38 name override survives");
        assert_eq!(def["nodes"].as_array().unwrap().len(), 1);
        let n = &def["nodes"][0];
        assert_eq!(n["id"], json!("b1"));
        assert_eq!(n["kind"], json!("link"));
        assert_eq!(n["title"], json!("NAS"));
        assert_eq!(n["url"], json!("https://nas/"));
        assert_eq!(n["new_window"], json!(false));
        assert_eq!(n["pinned"], json!(true), "pinned preserved in the extra map");
        assert_eq!(n["icon"], json!("server"));
        let trips = lists.iter().find(|l| l["id"] == json!("l1")).unwrap();
        assert_eq!(trips["nodes"][0]["title"], json!("Trip"));
        // The editor had NO list entries at all: a default entry is created.
        let ed = lists.iter().find(|l| l["username"] == json!("editor")).unwrap();
        assert_eq!(ed["id"], json!("default"));
        assert_eq!(ed["nodes"][0]["title"], json!("Ed link"));
        assert!(!migrate(&mut v24, AD4_STEPS).unwrap(), "idempotent");
        // A file with no admin_bookmarks section is untouched.
        let mut bare = json!({"schema_version": 24});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert!(bare.get("admin_bookmarks").is_none());
    }

    /// v0.0.42 (v25 -> v26): the file gains a top-level `trash`
    /// array (the undo trash's new home in the single file). An
    /// existing `trash` value is kept exactly; the step is
    /// idempotent.
    #[test]
    fn ad4_v25_to_v26_adds_trash_section() {
        let mut v25 = json!({"schema_version": 25, "site": {"site_title": "x"}});
        assert!(migrate(&mut v25, AD4_STEPS).unwrap());
        // v0.0.45: the chain continues past v26 to v27 (the
        // visibility split is a no-op here — the file has no apps).
        assert_eq!(v25["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v25["trash"], json!([]));
        assert!(!migrate(&mut v25, AD4_STEPS).unwrap(), "idempotent");
        let mut with_trash = json!({
            "schema_version": 25,
            "trash": [{"token": "abc", "kind": "node", "label": "L", "payload": {}, "created_unix": 1}]
        });
        assert!(migrate(&mut with_trash, AD4_STEPS).unwrap());
        assert_eq!(with_trash["trash"][0]["token"], json!("abc"), "existing entries survive the step untouched");
    }

    /// v0.0.45 (v26 -> v27): the single `visibility.homepage`
    /// box splits into `homepage_anon` + `homepage_user`, both
    /// taking the old value (true -> both true, false -> both
    /// false); the old key is gone. Rows already carrying the
    /// new keys, and rows with no homepage key, are untouched.
    #[test]
    fn ad4_v26_to_v27_splits_homepage_visibility() {
        let mut v26 = json!({
            "schema_version": 26,
            "apps": [
                {"id": "board", "visibility": {"homepage": true, "navbar_anon": true, "navbar_logged_in": false}},
                {"id": "links", "visibility": {"homepage": false, "navbar_anon": false, "navbar_logged_in": true}},
                {"id": "pre", "visibility": {"homepage_anon": false, "homepage_user": true, "navbar_anon": true, "navbar_logged_in": true}},
                {"id": "bare", "visibility": {"navbar_anon": true, "navbar_logged_in": true}},
                {"id": "novis"}
            ]
        });
        assert!(migrate(&mut v26, AD4_STEPS).unwrap());
        // v0.0.47: the chain continues past v27 to v28 (the
        // RemoteShell timeout step is a no-op here — the file
        // has no remoteshell section).
        assert_eq!(v26["schema_version"], current_version(AD4_STEPS));
        let vis = |i: usize| v26["apps"][i]["visibility"].clone();
        assert_eq!(vis(0), json!({"homepage_anon": true, "homepage_user": true, "navbar_anon": true, "navbar_logged_in": false}), "homepage=true splits to both audiences true");
        assert_eq!(vis(1), json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": true}), "homepage=false splits to both audiences false");
        // v0.0.67 order: board, links, sync, then unknowns.
        assert_eq!(vis(3), json!({"homepage_anon": false, "homepage_user": true, "navbar_anon": true, "navbar_logged_in": true}), "a row already in the new shape is untouched");
        assert_eq!(vis(4), json!({"navbar_anon": true, "navbar_logged_in": true}), "no homepage key: nothing invented");
        assert!(v26["apps"][5].get("visibility").is_none(), "a row with no visibility object is untouched");
        assert!(!migrate(&mut v26, AD4_STEPS).unwrap(), "idempotent");
    }

    /// v0.0.47 (v27 -> v28): `remoteshell.timeout_sec` appears
    /// with the historical default 15 when missing; a stored
    /// value (Figa's 600) survives untouched; a file with no
    /// remoteshell section is left alone; idempotent.
    #[test]
    fn ad4_v27_to_v28_adds_remoteshell_timeout() {
        let mut v27 = json!({
            "schema_version": 27,
            "remoteshell": {"hosts": [], "saved_commands": []}
        });
        assert!(migrate(&mut v27, AD4_STEPS).unwrap());
        assert_eq!(v27["schema_version"], current_version(AD4_STEPS), "migrates through v28 to the current version");
        assert_eq!(v27["remoteshell"]["timeout_sec"], json!(15), "missing field gains the historical default");
        assert!(!migrate(&mut v27, AD4_STEPS).unwrap(), "idempotent");

        let mut custom = json!({
            "schema_version": 27,
            "remoteshell": {"hosts": [], "timeout_sec": 600}
        });
        assert!(migrate(&mut custom, AD4_STEPS).unwrap());
        assert_eq!(custom["remoteshell"]["timeout_sec"], json!(600), "a stored value survives the step");

        let mut bare = json!({"schema_version": 27});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert_eq!(bare["schema_version"], current_version(AD4_STEPS));
        assert!(bare.get("remoteshell").is_none(), "no remoteshell section: nothing invented");
    }

    /// v0.0.49 (v28 -> v29, item 7 part B): folder kind integrity
    /// on a v28 fixture — a folder missing its icon gains
    /// "folder"; a folder carrying a URL loses it; a URL node
    /// whose icon says "folder" (possibly a deliberate manual
    /// pick — intent unknowable) is left EXACTLY as stored, in
    /// every collection the step walks. Idempotent: running the
    /// step function twice changes nothing the second time.
    #[test]
    fn ad4_v28_to_v29_normalises_folders_only() {
        let fixture = || json!({
            "schema_version": 28,
            "tree": { "nodes": [
                { "id": "fold-noicon", "kind": "link", "title": "Folder No Icon", "children": [
                    { "id": "child-url", "kind": "link", "title": "Child URL", "url": "https://example.com/", "icon": "folder", "children": [] }
                ] },
                { "id": "fold-with-url", "kind": "link", "title": "Folder With URL", "url": "https://stale.example/", "children": [
                    { "id": "kid", "kind": "link", "title": "Kid", "url": "https://kid.example/", "children": [] }
                ] },
                { "id": "plain-url", "kind": "link", "title": "Plain URL", "url": "https://plain.example/", "icon": "folder", "children": [] },
                { "id": "div1", "kind": "divider", "title": "", "children": [] }
            ], "trees": [
                { "id": "clone1", "name": "Clone", "nodes": [
                    { "id": "clone-fold", "kind": "link", "title": "Clone Folder", "icon": "", "children": [] }
                ] }
            ] },
            "admin_tree": { "nodes": [
                { "id": "adm-fold", "title": "Admin Folder", "children": [] }
            ] },
            "admin_bookmarks": { "lists": [
                { "id": "default", "username": "admin", "name": "My Bookmarks", "nodes": [
                    { "id": "my-fold", "kind": "link", "title": "My Folder", "children": [] }
                ] }
            ], "bookmarks": [] },
            "remoteshell": { "saved_commands": [ { "id": "sc1", "title": "keep me" } ] }
        });
        let mut v28 = fixture();
        assert!(migrate(&mut v28, AD4_STEPS).unwrap());
        // v0.0.52: the chain continues past v29 to v30 (the
        // open_in_iframe step is a no-op on this fixture — no
        // node carries the key).
        assert_eq!(v28["schema_version"], current_version(AD4_STEPS), "v28 migrates through v29 to the current version");
        let nodes = v28["tree"]["nodes"].as_array().unwrap();
        assert_eq!(nodes[0]["icon"], json!("folder"), "folder missing icon gains 'folder'");
        assert!(nodes[0].get("url").is_none(), "folder has no url key");
        assert_eq!(nodes[0]["children"][0]["icon"], json!("folder"), "URL child with folder icon is UNTOUCHED (intent unknowable)");
        assert_eq!(nodes[0]["children"][0]["url"], json!("https://example.com/"), "URL child keeps its url");
        assert!(nodes[1].get("url").is_none(), "folder carrying a url gets it cleared");
        assert_eq!(nodes[1]["icon"], json!("folder"), "folder carrying a url also gains the folder icon");
        assert_eq!(nodes[2]["icon"], json!("folder"), "plain URL node with folder icon is UNTOUCHED");
        assert_eq!(nodes[2]["url"], json!("https://plain.example/"), "plain URL node keeps its url");
        assert!(nodes[3].get("icon").is_none(), "divider untouched");
        assert_eq!(v28["tree"]["trees"][0]["nodes"][0]["icon"], json!("folder"), "cloned-tree folder normalised");
        assert_eq!(v28["admin_tree"]["nodes"][0]["icon"], json!("folder"), "admin-tree folder (no kind key) normalised");
        assert_eq!(v28["admin_bookmarks"]["lists"][0]["nodes"][0]["icon"], json!("folder"), "My Bookmarks folder normalised");
        assert_eq!(v28["remoteshell"]["saved_commands"][0]["title"], json!("keep me"), "remoteshell data untouched by the step");
        // Idempotent at the step level: a second direct run is a no-op.
        let before = v28.clone();
        ad4_v28_to_v29(&mut v28);
        assert_eq!(v28, before, "the v28->v29 step is idempotent");
        assert!(!migrate(&mut v28, AD4_STEPS).unwrap(), "already current: migrate is a no-op");
    }

    /// v0.0.52 (v29 -> v30, item 6): `open_in_iframe` survives
    /// ONLY as `true` on a link-kind node carrying a URL —
    /// the same rule the save path enforces. A stored `false`,
    /// a non-boolean, and the flag on a folder / divider / JS
    /// node are all removed; a genuine iframe URL node keeps
    /// it, in every collection. A plain v29 file (no key
    /// anywhere) only gains the version stamp. Idempotent.
    #[test]
    fn ad4_v29_to_v30_normalises_open_in_iframe() {
        let mut v29 = json!({
            "schema_version": 29,
            "tree": { "nodes": [
                { "id": "frame-url", "kind": "link", "title": "Framed", "url": "https://framed.example/", "open_in_iframe": true, "children": [] },
                { "id": "false-url", "kind": "link", "title": "False Flag", "url": "https://false.example/", "open_in_iframe": false, "children": [] },
                { "id": "junk-url", "kind": "link", "title": "Junk Flag", "url": "https://junk.example/", "open_in_iframe": "yes", "children": [] },
                { "id": "fold-frame", "kind": "link", "title": "Folder Framed", "open_in_iframe": true, "children": [
                    { "id": "kid-frame", "kind": "link", "title": "Kid Framed", "url": "https://kid.example/", "open_in_iframe": true, "children": [] }
                ] },
                { "id": "div-frame", "kind": "divider", "title": "", "open_in_iframe": true, "children": [] },
                { "id": "js-frame", "kind": "js", "title": "JS Framed", "open_in_iframe": true, "children": [] },
                { "id": "plain", "kind": "link", "title": "Plain", "url": "https://plain.example/", "children": [] }
            ], "trees": [
                { "id": "clone1", "name": "Clone", "nodes": [
                    { "id": "clone-frame", "kind": "link", "title": "Clone Framed", "url": "https://clone.example/", "open_in_iframe": true, "children": [] }
                ] }
            ] },
            "admin_tree": { "nodes": [
                { "id": "adm-frame", "kind": "link", "title": "Admin Framed", "url": "https://adm.example/", "open_in_iframe": true, "children": [] }
            ] },
            "admin_bookmarks": { "lists": [
                { "id": "default", "username": "admin", "name": "My Bookmarks", "nodes": [
                    { "id": "my-frame", "kind": "link", "title": "My Framed", "url": "https://my.example/", "open_in_iframe": true, "children": [] }
                ] }
            ], "bookmarks": [] }
        });
        assert!(migrate(&mut v29, AD4_STEPS).unwrap());
        assert_eq!(v29["schema_version"], 38, "v29 migrates to v38");
        let nodes = v29["tree"]["nodes"].as_array().unwrap();
        assert_eq!(nodes[0]["open_in_iframe"], json!(true), "a genuine iframe URL node keeps the flag");
        assert!(nodes[1].get("open_in_iframe").is_none(), "a stored false is removed (false is the default)");
        assert!(nodes[2].get("open_in_iframe").is_none(), "a non-boolean flag is removed");
        assert!(nodes[3].get("open_in_iframe").is_none(), "a folder never carries the flag");
        assert_eq!(nodes[3]["children"][0]["open_in_iframe"], json!(true), "a framed URL child of a folder keeps it");
        assert!(nodes[4].get("open_in_iframe").is_none(), "a divider never carries the flag");
        assert!(nodes[5].get("open_in_iframe").is_none(), "a JS item never carries the flag");
        assert!(nodes[6].get("open_in_iframe").is_none(), "a plain URL node gains nothing");
        assert_eq!(v29["tree"]["trees"][0]["nodes"][0]["open_in_iframe"], json!(true), "cloned-tree framed node keeps it");
        assert_eq!(v29["admin_tree"]["nodes"][0]["open_in_iframe"], json!(true), "admin-tree framed node keeps it");
        assert_eq!(v29["admin_bookmarks"]["lists"][0]["nodes"][0]["open_in_iframe"], json!(true), "My Bookmarks framed node keeps it");
        let before = v29.clone();
        ad4_v29_to_v30(&mut v29);
        assert_eq!(v29, before, "the v29->v30 step is idempotent");
        assert!(!migrate(&mut v29, AD4_STEPS).unwrap(), "already current: migrate is a no-op");

        // A plain v29 file with no flag anywhere: stamp only.
        let mut bare = json!({ "schema_version": 29, "tree": { "nodes": [
            { "id": "x", "kind": "link", "title": "X", "url": "https://x.example/", "children": [] }
        ] } });
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert_eq!(bare["schema_version"], 38);
        assert!(bare["tree"]["nodes"][0].get("open_in_iframe").is_none(), "nothing invented");
    }

    /// v0.0.55 (v30 -> v31, items 2, 3 and 5): the new-flag
    /// triple on posts/widgets is left alone when well-formed,
    /// malformed flag keys are removed so the file still loads,
    /// and the Bookmarks registry entry gains
    /// `expand_by_default: true` ONLY when the key is absent —
    /// an explicit value (either way) is never rewritten.
    #[test]
    fn ad4_v30_to_v31_new_flags_and_expand_default() {
        let mut v30 = json!({
            "schema_version": 30,
            "posts": { "posts": [
                { "id": "p1", "author": "a", "title": "Live", "html": "x", "created": "2026-12-01T00:00:00Z", "is_new": true, "new_set_at": "2026-12-07T00:00:00Z", "new_duration_hours": 168 },
                { "id": "p2", "author": "a", "title": "Junk", "html": "x", "created": "2026-12-01T00:00:00Z", "is_new": "yes", "new_set_at": 42, "new_duration_hours": "72" },
                { "id": "p3", "author": "a", "title": "Plain", "html": "x", "created": "2026-12-01T00:00:00Z" }
            ] },
            "widgets": { "widgets": [
                { "id": "w1", "title": "W", "is_new": true, "new_set_at": "not-a-date", "new_duration_hours": 72 },
                { "id": "w2", "title": "W2", "is_new": false, "new_set_at": "", "new_duration_hours": 999 }
            ] },
            "tree": { "nodes": [], "trees": [
                { "id": "bookmarks", "name": "Bookmarks", "builtin": true, "nodes_key": "tree", "nodes": [] },
                { "id": "admin", "name": "Administrative", "builtin": true, "nodes_key": "admin_tree", "nodes": [] },
                { "id": "clone1", "name": "Clone", "builtin": false, "nodes_key": "", "nodes": [], "expand_by_default": false }
            ] },
            "weird_unknown_key": { "kept": true }
        });
        assert!(migrate(&mut v30, AD4_STEPS).unwrap());
        assert_eq!(v30["schema_version"], 38, "v30 migrates to v38");
        // A well-formed flag survives byte-for-byte.
        assert_eq!(v30["posts"]["posts"][0]["is_new"], json!(true));
        assert_eq!(v30["posts"]["posts"][0]["new_set_at"], json!("2026-12-07T00:00:00Z"));
        assert_eq!(v30["posts"]["posts"][0]["new_duration_hours"], json!(168));
        // A malformed flag is cleaned to "no flag" instead of
        // failing the whole file's deserialisation.
        assert!(v30["posts"]["posts"][1].get("is_new").is_none(), "non-boolean is_new is removed");
        assert!(v30["posts"]["posts"][1].get("new_set_at").is_none(), "non-string new_set_at is removed");
        assert!(v30["posts"]["posts"][1].get("new_duration_hours").is_none(), "non-number duration is removed");
        assert!(v30["posts"]["posts"][2].get("is_new").is_none(), "a plain post gains nothing");
        // An unparsable timestamp is NOT the step's business:
        // it deserialises fine and reads as inactive.
        assert_eq!(v30["widgets"]["widgets"][0]["new_set_at"], json!("not-a-date"));
        // An out-of-range duration is likewise left: the reader
        // clamps it to 72 hours.
        assert_eq!(v30["widgets"]["widgets"][1]["new_duration_hours"], json!(999));
        // Bookmarks gains the default; the others do not.
        assert_eq!(v30["tree"]["trees"][0]["expand_by_default"], json!(true), "Bookmarks expands by default");
        assert!(v30["tree"]["trees"][1].get("expand_by_default").is_none(), "Administrative stays absent (= closed)");
        assert_eq!(v30["tree"]["trees"][2]["expand_by_default"], json!(false), "an explicit false on a clone is never rewritten");
        assert_eq!(v30["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        let before = v30.clone();
        ad4_v30_to_v31(&mut v30);
        assert_eq!(v30, before, "the v30->v31 step is idempotent");
        assert!(!migrate(&mut v30, AD4_STEPS).unwrap(), "already current: migrate is a no-op");

        // The seed (v11) still migrates all the way to v33, and
        // the Bookmarks entry it builds along the way carries
        // the default.
        let mut seed: Value = serde_json::from_str(include_str!("../seed/admindash4.json")).unwrap();
        assert!(migrate(&mut seed, AD4_STEPS).unwrap());
        assert_eq!(seed["schema_version"], 38);
        let trees = seed["tree"]["trees"].as_array().unwrap();
        let bm = trees.iter().find(|t| t["id"] == "bookmarks").unwrap();
        assert_eq!(bm["expand_by_default"], json!(true), "seed Bookmarks expands by default");
    }

    /// v0.0.56 (v31 -> v32, items 2/5): every registry entry
    /// gains the sidebar icon it used to get hardcoded —
    /// "shield" for Administrative, "bookmark" for everything
    /// else — unless it already carries a string icon.
    #[test]
    fn ad4_v31_to_v32_tree_icons() {
        let mut v31 = json!({
            "schema_version": 31,
            "tree": { "trees": [
                { "id": "bookmarks", "name": "Bookmarks", "builtin": true, "nodes_key": "tree", "nodes": [] },
                { "id": "admin", "name": "Administrative", "builtin": true, "nodes_key": "admin_tree", "nodes": [] },
                { "id": "clone1", "name": "Clone", "builtin": false, "nodes_key": "", "nodes": [] },
                { "id": "picked", "name": "Picked", "builtin": false, "nodes_key": "", "nodes": [], "icon": "star" },
                { "id": "broken", "name": "Broken", "builtin": false, "nodes_key": "", "nodes": [], "icon": 7 }
            ] },
            "weird_unknown_key": { "kept": true }
        });
        assert!(migrate(&mut v31, AD4_STEPS).unwrap());
        assert_eq!(v31["schema_version"], 38, "v31 migrates to v38");
        let trees = v31["tree"]["trees"].as_array().unwrap();
        assert_eq!(trees[0]["icon"], json!("bookmark"), "Bookmarks gets bookmark");
        assert_eq!(trees[1]["icon"], json!("shield"), "Administrative gets shield");
        assert_eq!(trees[2]["icon"], json!("bookmark"), "a clone gets bookmark");
        assert_eq!(trees[3]["icon"], json!("star"), "a picked icon is never rewritten");
        assert_eq!(trees[4]["icon"], json!("bookmark"), "a non-string icon is replaced");
        assert_eq!(v31["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        let before = v31.clone();
        ad4_v31_to_v32(&mut v31);
        assert_eq!(v31, before, "the v31->v32 step is idempotent");
        assert!(!migrate(&mut v31, AD4_STEPS).unwrap(), "already current: migrate is a no-op");
    }

    /// v0.0.63 (v32 -> v33, item 2): per-tree display
    /// switches — Bookmarks and custom trees shown in both
    /// places, Administrative and My Bookmarks hidden in
    /// both, explicit values never rewritten, malformed
    /// values replaced with the default, unknown fields kept.
    #[test]
    fn ad4_v32_to_v33_tree_visibility() {
        let mut v32 = json!({
            "schema_version": 32,
            "tree": { "trees": [
                { "id": "bookmarks", "name": "Bookmarks", "builtin": true, "nodes_key": "tree", "nodes": [], "icon": "bookmark" },
                { "id": "admin", "name": "Administrative", "builtin": true, "nodes_key": "admin_tree", "nodes": [], "icon": "shield" },
                { "id": "clone1", "name": "Clone", "builtin": false, "nodes_key": "", "nodes": [], "icon": "star" },
                { "id": "picked", "name": "Picked", "builtin": false, "nodes_key": "", "nodes": [], "show_in_navbar": false, "show_in_buttonboard": true },
                { "id": "broken", "name": "Broken", "builtin": false, "nodes_key": "", "nodes": [], "show_in_navbar": "yes" }
            ] },
            "admin_bookmarks": { "lists": [
                { "id": "default", "username": "admin", "name": "My Bookmarks", "nodes": [] },
                { "id": "default", "username": "editor", "name": "Mine", "nodes": [], "show_in_navbar": true },
                { "id": "l1", "username": "admin", "name": "Trips", "nodes": [] }
            ], "bookmarks": [] },
            "weird_unknown_key": { "kept": true }
        });
        assert!(migrate(&mut v32, AD4_STEPS).unwrap());
        assert_eq!(v32["schema_version"], 38, "v32 migrates through v34 to v38");
        let trees = v32["tree"]["trees"].as_array().unwrap();
        let pair = |t: &Value| (t["show_in_navbar"].clone(), t["show_in_buttonboard"].clone());
        assert_eq!(pair(&trees[0]), (json!(true), json!(true)), "Bookmarks shown in both");
        assert_eq!(pair(&trees[1]), (json!(false), json!(false)), "Administrative hidden in both");
        assert_eq!(pair(&trees[2]), (json!(true), json!(true)), "a custom tree stays shown in both");
        assert_eq!(pair(&trees[3]), (json!(false), json!(true)), "explicit switches are never rewritten");
        assert_eq!(pair(&trees[4]), (json!(true), json!(true)), "a non-boolean switch is replaced with the default");
        let lists = v32["admin_bookmarks"]["lists"].as_array().unwrap();
        assert_eq!(pair(&lists[0]), (json!(false), json!(false)), "My Bookmarks hidden in both");
        assert_eq!(lists[1]["show_in_navbar"], json!(true), "an explicit My switch survives");
        assert_eq!(lists[1]["show_in_buttonboard"], json!(false), "the missing half gets the hidden default");
        assert!(lists[2].get("show_in_navbar").is_none(), "cloned lists are not written (the default list governs)");
        assert_eq!(v32["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        let before = v32.clone();
        ad4_v32_to_v33(&mut v32);
        assert_eq!(v32, before, "the v32->v33 step is idempotent");
        assert!(!migrate(&mut v32, AD4_STEPS).unwrap(), "already current: migrate is a no-op");

        // The seed (v11) migrates all the way and lands on
        // the same defaults.
        let mut seed: Value = serde_json::from_str(include_str!("../seed/admindash4.json")).unwrap();
        assert!(migrate(&mut seed, AD4_STEPS).unwrap());
        assert_eq!(seed["schema_version"], 38);
        let trees = seed["tree"]["trees"].as_array().unwrap();
        let bm = trees.iter().find(|t| t["id"] == "bookmarks").unwrap();
        let ad = trees.iter().find(|t| t["id"] == "admin").unwrap();
        assert_eq!(pair(bm), (json!(true), json!(true)), "seed Bookmarks shown in both");
        assert_eq!(pair(ad), (json!(false), json!(false)), "seed Administrative hidden in both");
    }

    /// v0.0.34 (v21 -> v22): the stored v0.0.33 default favicon
    /// ("/static/favicon.ico") becomes the PNG at its new URL.
    /// Only the exact old-default string (and an empty string,
    /// which was never a deliberate choice) moves — a custom
    /// upload and any other picked icon survive, as do unknown
    /// fields. (The step cannot tell an ICO the admin picked on
    /// purpose from one the default baked in, so it rewrites
    /// the exact old-default string; the ICO stays pickable in
    /// Manage afterwards.) A file with no favicon_url key, or
    /// no site section, is a no-op for this step.
    #[test]
    fn ad4_v21_to_v22_rewrites_ico_default_favicon_only() {
        let mut v21 = json!({
            "schema_version": 21,
            "site": {"site_title": "admindash4", "favicon_url": "/static/favicon.ico"},
            "weird_unknown_key": {"kept": true}
        });
        assert!(migrate(&mut v21, AD4_STEPS).unwrap());
        assert_eq!(v21["schema_version"], current_version(AD4_STEPS));
        assert_eq!(v21["schema_version"], current_version(AD4_STEPS), "migrates to the current version (23 since v0.0.37)");
        assert_eq!(v21["site"]["favicon_url"], json!("/static/favicon.png"), "v0.0.33 default becomes the PNG");
        assert_eq!(v21["site"]["site_title"], json!("admindash4"), "nothing else in site is touched");
        assert_eq!(v21["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        assert!(!migrate(&mut v21, AD4_STEPS).unwrap(), "idempotent");

        // An empty favicon_url is the same "no choice made".
        let mut empty = json!({
            "schema_version": 21,
            "site": {"site_title": "admindash4", "favicon_url": ""}
        });
        assert!(migrate(&mut empty, AD4_STEPS).unwrap());
        assert_eq!(empty["site"]["favicon_url"], json!("/static/favicon.png"));

        // A custom upload is the admin's choice — never rewritten.
        let mut custom = json!({
            "schema_version": 21,
            "site": {"site_title": "admindash4", "favicon_url": "/uploads/favicons/0123456789abcdef0123456789abcdef.png"}
        });
        assert!(migrate(&mut custom, AD4_STEPS).unwrap());
        assert_eq!(
            custom["site"]["favicon_url"],
            json!("/uploads/favicons/0123456789abcdef0123456789abcdef.png"),
            "custom upload survives"
        );

        // Any other deliberately picked built-in icon survives too.
        let mut picked = json!({
            "schema_version": 21,
            "site": {"site_title": "admindash4", "favicon_url": "/static/icons/star.svg"}
        });
        assert!(migrate(&mut picked, AD4_STEPS).unwrap());
        assert_eq!(picked["site"]["favicon_url"], json!("/static/icons/star.svg"));

        // No favicon_url key at all: the step is a no-op (only the
        // version stamp moves); the new serde default covers it.
        let mut bare = json!({"schema_version": 21, "site": {"site_title": "admindash4"}});
        assert!(migrate(&mut bare, AD4_STEPS).unwrap());
        assert_eq!(bare["schema_version"], current_version(AD4_STEPS));
        assert!(bare["site"].get("favicon_url").is_none());

        // No site section at all: same, a no-op.
        let mut nosite = json!({"schema_version": 21, "tree": {"nodes": []}});
        assert!(migrate(&mut nosite, AD4_STEPS).unwrap());
        assert!(nosite.get("site").is_none());
    }

    /// v0.0.30 (migrator guarantee): `migrate` NEVER silently
    /// drops unknown fields. A file carrying an unknown top-level
    /// key AND an unknown field inside a section (here: `site`,
    /// and a field inside a tree node) round-trips through the
    /// WHOLE chain with both intact — the steps are surgical
    /// (they only touch keys they know: the known-obsolete ones
    /// like `user_bookmarks` / `enabled` / `*_hidden` /
    /// `buttonboard` are still removed, see the v1 test above),
    /// so anything a step does not know survives it. The
    /// expectations use `current_version`, not a hardcoded
    /// number, so the next step a worker adds does not break
    /// this test — the unknowns must survive whatever the chain
    /// becomes. The migrator binary pins the same guarantee at
    /// the file level (backend/tests/migrator_compat.rs), and
    /// the server's store pins it at the write level
    /// (store.rs `unknown_fields_survive_open_and_update`).
    #[test]
    fn migrate_preserves_unknown_top_level_and_section_fields() {
        let cur = current_version(AD4_STEPS);
        let mut v = json!({
            "schema_version": 11,
            "my_future_plugin": {"note": "added by a future version — must survive"},
            "site": {"site_title": "keep-me", "my_custom_field": "keep-me-too"},
            "tree": {"nodes": [
                {"id": "n1", "title": "Docs", "url": "https://example.com/docs", "my_node_note": "keep-me-three"}
            ]},
            "admin_tree": {"nodes": []},
            "apps": []
        });
        assert!(migrate(&mut v, AD4_STEPS).unwrap());
        assert_eq!(v["schema_version"], cur);
        assert_eq!(
            v["my_future_plugin"]["note"],
            "added by a future version — must survive",
            "unknown top-level key survives the whole chain"
        );
        assert_eq!(v["site"]["my_custom_field"], "keep-me-too", "unknown field inside a section survives");
        assert_eq!(v["site"]["site_title"], "keep-me", "the known fields around it survive too");
        assert_eq!(
            v["tree"]["nodes"][0]["my_node_note"], "keep-me-three",
            "unknown field inside a tree node survives"
        );

        // Same, from v1: the unknowns survive even the steps that
        // deliberately DELETE known-obsolete keys (v1->v2 renames
        // `user_bookmarks`, v5->v6 deletes `enabled` + `*_hidden`).
        // The obsolete keys are gone; the unknowns are not.
        let mut old = json!({
            "schema_version": 1,
            "my_future_plugin": {"note": "still here"},
            "site": {"site_title": "old", "board_hidden": true, "my_custom_field": 42},
            "apps": [
                {"id": "board", "name": "Message Board", "route": "/board", "enabled": true, "order": 4, "my_app_note": "keep"}
            ],
            "user_bookmarks": {"bookmarks": []}
        });
        assert!(migrate(&mut old, AD4_STEPS).unwrap());
        assert_eq!(old["schema_version"], cur);
        assert_eq!(old["my_future_plugin"]["note"], "still here");
        assert_eq!(old["site"]["my_custom_field"], 42);
        assert!(old.get("user_bookmarks").is_none(), "the known-obsolete key is still removed");
        assert!(old["site"].get("board_hidden").is_none(), "the known-obsolete flag is still removed");
        assert!(old["apps"][0].get("enabled").is_none(), "the known-obsolete flag is still removed");
        assert!(old["apps"].as_array().unwrap().iter().any(|a| a["my_app_note"] == "keep"), "unknown field inside an apps row survives");
    }

    /// v0.0.67 (v33 -> v34, items 1, 2, 3, 5, 6): Sync row
    /// all-off, Lock's webapp order, autosort masters + per-tree
    /// switches on, widget flag cleanup, unknown fields kept.
    #[test]
    fn ad4_v33_to_v34_sync_autosort_order() {
        let mut v33 = json!({
            "schema_version": 33,
            "site": { "site_title": "admindash4", "autosort": false, "canonical_host": 42 },
            "apps": [
                { "id": "remoteshell", "name": "RemoteShell", "route": "/remoteshell", "order": 3 },
                { "id": "buttonboard", "name": "Button Board", "route": "/buttonboard", "order": 1 },
                { "id": "dns-dhcp-cleaner", "name": "DNS/DHCP Cleaner", "route": "/dns-dhcp-cleaner", "order": 8 },
                { "id": "links", "name": "Links", "route": "/links", "order": 7 },
                { "id": "copypasta", "name": "CopyPasta", "route": "/copypasta", "order": 2 },
                { "id": "kanban", "name": "Kanban", "route": "/kanban", "order": 6 },
                { "id": "widgets", "name": "Widgets", "route": "/widgets", "order": 5 },
                { "id": "board", "name": "Message Board", "route": "/board", "order": 4 }
            ],
            "tree": { "trees": [
                { "id": "bookmarks", "name": "Bookmarks", "builtin": true, "nodes_key": "tree", "nodes": [] },
                { "id": "picked", "name": "Picked", "builtin": false, "nodes_key": "", "nodes": [], "autosort": false },
                { "id": "broken", "name": "Broken", "builtin": false, "nodes_key": "", "nodes": [], "autosort": "yes" }
            ] },
            "admin_bookmarks": { "lists": [
                { "id": "default", "username": "admin", "name": "My Bookmarks", "nodes": [] },
                { "id": "l1", "username": "admin", "name": "Trips", "nodes": [] }
            ] },
            "widgets": { "widgets": [
                { "id": "w1", "title": "Old", "js": "console.log(1)" },
                { "id": "w2", "title": "Broken flag", "hide_js_preview": "yes" },
                { "id": "w3", "title": "Hidden", "hide_js_preview": true }
            ] },
            "weird_unknown_key": { "kept": true }
        });
        assert!(migrate(&mut v33, AD4_STEPS).unwrap());
        assert_eq!(v33["schema_version"], 38);
        let ids: Vec<&str> = v33["apps"].as_array().unwrap().iter().map(|a| a["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["buttonboard", "copypasta", "board", "widgets", "kanban", "remoteshell", "links", "dns-dhcp-cleaner", "sync"], "Lock's webapp order (v0.0.68: cleaner before Sync)");
        let orders: Vec<u64> = v33["apps"].as_array().unwrap().iter().map(|a| a["order"].as_u64().unwrap()).collect();
        assert_eq!(orders, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
        let sync = &v33["apps"][8];
        assert_eq!(sync["route"], "/sync");
        assert_eq!(sync["visibility"], json!({"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": false}), "Sync starts all-off");
        assert_eq!(v33["site"]["autosort"], json!(true), "ButtonBoard master on");
        assert_eq!(v33["site"]["autosort_navbar"], json!(true), "navbar master on");
        assert!(v33["site"].get("canonical_host").is_none(), "non-string canonical_host removed");
        let trees = v33["tree"]["trees"].as_array().unwrap();
        assert_eq!(trees[0]["autosort"], json!(true));
        assert_eq!(trees[1]["autosort"], json!(false), "explicit per-tree off is kept");
        assert_eq!(trees[2]["autosort"], json!(true), "non-boolean replaced with on");
        let lists = v33["admin_bookmarks"]["lists"].as_array().unwrap();
        assert_eq!(lists[0]["autosort"], json!(true), "My Bookmarks default list on");
        assert!(lists[1].get("autosort").is_none(), "cloned lists not written");
        let widgets = v33["widgets"]["widgets"].as_array().unwrap();
        assert!(widgets[0].get("hide_js_preview").is_none(), "existing widget keeps its preview (absent = false)");
        assert!(widgets[1].get("hide_js_preview").is_none(), "non-boolean flag removed");
        assert_eq!(widgets[2]["hide_js_preview"], json!(true));
        assert_eq!(v33["weird_unknown_key"]["kept"], json!(true));
        let before = v33.clone();
        ad4_v33_to_v34(&mut v33);
        assert_eq!(v33, before, "the v33->v34 step is idempotent");
        assert!(!migrate(&mut v33, AD4_STEPS).unwrap());
        // A v34 file is refused by a v33 binary: the newer-schema
        // guard is migrate()'s, exercised by current_version.
        assert_eq!(current_version(AD4_STEPS), 38);
    }
    /// v0.0.68 (v34 -> v35, item 4): the Cleaner moves ahead
    /// of Sync; visibility + unknown apps/fields survive;
    /// idempotent.
    #[test]
    fn ad4_v34_to_v35_cleaner_before_sync() {
        let mut v34 = json!({
            "schema_version": 34,
            "apps": [
                { "id": "buttonboard", "name": "Button Board", "route": "/buttonboard", "order": 1 },
                { "id": "sync", "name": "Sync", "route": "/sync", "order": 8,
                  "visibility": {"homepage_anon": false, "homepage_user": false, "navbar_anon": false, "navbar_logged_in": true} },
                { "id": "dns-dhcp-cleaner", "name": "DNS/DHCP Cleaner", "route": "/dns-dhcp-cleaner", "order": 9 },
                { "id": "my-plugin", "name": "Plugin", "route": "/plugin", "order": 5, "my_note": "keep" },
                { "id": "links", "name": "Links", "route": "/links", "order": 7 }
            ],
            "weird_unknown_key": { "kept": true }
        });
        assert!(migrate(&mut v34, AD4_STEPS).unwrap());
        assert_eq!(v34["schema_version"], 38);
        let ids: Vec<&str> = v34["apps"].as_array().unwrap().iter().map(|a| a["id"].as_str().unwrap()).collect();
        assert_eq!(ids, ["buttonboard", "links", "dns-dhcp-cleaner", "sync", "my-plugin"], "known apps in Lock's order, unknown after Sync");
        let orders: Vec<u64> = v34["apps"].as_array().unwrap().iter().map(|a| a["order"].as_u64().unwrap()).collect();
        assert_eq!(orders, [1, 2, 3, 4, 5]);
        assert_eq!(v34["apps"][3]["visibility"]["navbar_logged_in"], json!(true), "Sync visibility kept");
        assert_eq!(v34["apps"][4]["my_note"], "keep", "unknown app field kept");
        assert_eq!(v34["weird_unknown_key"]["kept"], json!(true));
        let before = v34.clone();
        ad4_v34_to_v35(&mut v34);
        assert_eq!(v34, before, "the v34->v35 step is idempotent");
        assert!(!migrate(&mut v34, AD4_STEPS).unwrap());
    }

    /// v0.0.73 (v35 -> v36) + v0.0.74 (v36 -> v37) chain:
    /// groups mapped from roles, admin2 added once, then sas
    /// promoted to power, none/none added, and the matrix lands
    /// on the NEW defaults (a v35 dataset never had a matrix to
    /// customise, so v35->v36 writes current defaults).
    #[test]
    fn ad4_v35_to_v36_role_acl() {
        let mut v35 = json!({
            "schema_version": 35,
            "users": {"users": [
                {"username": "admin", "password": "admin", "role": "admin"},
                {"username": "editor", "password": "editor", "role": "editor"},
                {"username": "sas", "password": "operator", "role": "user"},
                {"username": "custom", "password": "x", "role": "user", "group": "power"}
            ]}
        });
        assert!(migrate(&mut v35, AD4_STEPS).unwrap());
        assert_eq!(v35["schema_version"], 38);
        let users = v35["users"]["users"].as_array().unwrap();
        let group_of = |name: &str| {
            users.iter().find(|u| u["username"] == name).unwrap()["group"].clone()
        };
        assert_eq!(group_of("admin"), json!("admin"));
        assert_eq!(group_of("editor"), json!("power"));
        assert_eq!(group_of("sas"), json!("power"), "v36->v37 promotes sas none->power");
        assert_eq!(group_of("none"), json!("none"), "v36->v37 adds none/none");
        assert_eq!(group_of("custom"), json!("power"), "an existing group is kept");
        let custom = users.iter().find(|u| u["username"] == "custom").unwrap();
        assert_eq!(custom["role"], json!("editor"), "role re-synced to the group");
        let admin2 = users.iter().find(|u| u["username"] == "admin2").unwrap();
        assert_eq!(admin2["password"], json!("admin2"));
        assert_eq!(admin2["group"], json!("admin"));
        // New defaults: power board+kanban only, none read-only.
        assert_eq!(v35["access"]["none"]["navbar"], json!(false));
        assert_eq!(v35["access"]["none"]["board"], json!(false));
        assert_eq!(v35["access"]["power"]["navbar"], json!(false));
        assert_eq!(v35["access"]["power"]["board"], json!(true));
        assert_eq!(v35["access"]["power"]["kanban"], json!(true));
        assert_eq!(v35["access"]["power"]["manage"], json!(false));
        assert!(!migrate(&mut v35, AD4_STEPS).unwrap(), "idempotent at v38");
        // A customised matrix survives the step.
        let mut custom_access = json!({
            "schema_version": 35,
            "users": {"users": []},
            "access": {"power": {"navbar": false}, "none": {"board": false}}
        });
        assert!(migrate(&mut custom_access, AD4_STEPS).unwrap());
        assert_eq!(custom_access["access"]["power"]["navbar"], json!(false));
        assert_eq!(custom_access["access"]["none"]["board"], json!(false));
    }

    /// v0.0.74 (v36 -> v37): an UNTOUCHED v0.0.73 matrix (exact
    /// v36 defaults) moves to the new defaults; sas none->power;
    /// none/none added; editor stays power.
    /// v0.0.76 (v37 -> v38, item 1): posts gain `expanded`.
    /// Absent -> false (the one-line default), a stored
    /// boolean is kept exactly, non-boolean garbage is
    /// removed (reads as default), unknown fields survive,
    /// and the step is idempotent.
    #[test]
    fn ad4_v37_to_v38_post_expanded() {
        let mut v37 = json!({
            "schema_version": 37,
            "posts": { "posts": [
                { "id": "p1", "title": "Plain" },
                { "id": "p2", "title": "Open", "expanded": true },
                { "id": "p3", "title": "Junk", "expanded": "yes" },
                { "id": "p4", "title": "Closed", "expanded": false, "future_key": 1 }
            ] },
            "weird_unknown_key": { "kept": true }
        });
        assert!(migrate(&mut v37, AD4_STEPS).unwrap());
        assert_eq!(v37["schema_version"], 38, "v37 migrates to v38");
        assert_eq!(v37["posts"]["posts"][0]["expanded"], json!(false), "absent gains the default");
        assert_eq!(v37["posts"]["posts"][1]["expanded"], json!(true), "stored true kept");
        assert_eq!(v37["posts"]["posts"][2]["expanded"], json!(false), "non-boolean becomes the default");
        assert_eq!(v37["posts"]["posts"][3]["expanded"], json!(false), "stored false kept");
        assert_eq!(v37["posts"]["posts"][3]["future_key"], json!(1), "unknown post fields survive");
        assert_eq!(v37["weird_unknown_key"]["kept"], json!(true), "unknown fields survive");
        let before = v37.clone();
        ad4_v37_to_v38(&mut v37);
        assert_eq!(v37, before, "the v37->v38 step is idempotent");
        assert!(!migrate(&mut v37, AD4_STEPS).unwrap(), "already current: migrate is a no-op");
    }

    #[test]
    fn ad4_v36_to_v37_untouched_matrix_moves_to_new_defaults() {
        // Build the exact v36 defaults from the frozen function,
        // the way v0.0.73's AccessFile::default wrote them.
        let col = |g: crate::model::Group| {
            let mut m = serde_json::Map::new();
            for (app, _) in crate::model::ACCESS_APPS {
                m.insert(app.to_string(), json!(crate::model::access_default_v36(g, app)));
            }
            Value::Object(m)
        };
        let mut v36 = json!({
            "schema_version": 36,
            "users": {"users": [
                {"username": "admin", "password": "admin", "role": "admin", "group": "admin"},
                {"username": "editor", "password": "editor", "role": "editor", "group": "power"},
                {"username": "sas", "password": "operator", "role": "user", "group": "none"}
            ]},
            "access": {
                "power": col(crate::model::Group::Power),
                "none": col(crate::model::Group::None)
            }
        });
        assert!(migrate(&mut v36, AD4_STEPS).unwrap());
        assert_eq!(v36["schema_version"], 38);
        for (app, _) in crate::model::ACCESS_APPS {
            assert_eq!(
                v36["access"]["power"][app],
                json!(crate::model::access_default(crate::model::Group::Power, app)),
                "power {app} on new default"
            );
            assert_eq!(v36["access"]["none"][app], json!(false), "none {app} read-only");
        }
        let users = v36["users"]["users"].as_array().unwrap();
        let find = |n: &str| users.iter().find(|u| u["username"] == n).unwrap();
        assert_eq!(find("sas")["group"], json!("power"));
        assert_eq!(find("sas")["role"], json!("editor"));
        assert_eq!(find("sas")["password"], json!("operator"), "password untouched");
        assert_eq!(find("editor")["group"], json!("power"), "editor stays power");
        assert_eq!(find("none")["password"], json!("none"));
        assert_eq!(find("none")["group"], json!("none"));
        assert!(!migrate(&mut v36, AD4_STEPS).unwrap(), "idempotent at v38");
    }

    /// v0.0.74 (v36 -> v37): a CUSTOMISED column is left exactly
    /// as the admin set it, while the untouched column still
    /// moves. sas-as-admin is never demoted; an existing `none`
    /// account is left alone; missing sas is re-added once.
    #[test]
    fn ad4_v36_to_v37_customised_matrix_is_kept() {
        let mut v36 = json!({
            "schema_version": 36,
            "users": {"users": [
                {"username": "sas", "password": "mine", "role": "admin", "group": "admin"},
                {"username": "none", "password": "secret", "role": "editor", "group": "power"}
            ]},
            "access": {
                // power customised: navbar read-only was NOT the
                // v36 default (it was read/write), widgets too.
                "power": {"navbar": false, "widgets": false, "board": true, "future_app": true},
                // none untouched-but-trimmed: only keys that
                // equal their v36 defaults are stored.
                "none": {"board": true, "kanban": true}
            }
        });
        assert!(migrate(&mut v36, AD4_STEPS).unwrap());
        // Customised power column: byte-for-byte the admin's.
        assert_eq!(v36["access"]["power"]["navbar"], json!(false));
        assert_eq!(v36["access"]["power"]["widgets"], json!(false));
        assert_eq!(v36["access"]["power"]["future_app"], json!(true), "unknown key kept");
        assert!(v36["access"]["power"].get("kanban").is_none(), "no rows invented in a customised column");
        // Untouched none column: new defaults written in full.
        assert_eq!(v36["access"]["none"]["board"], json!(false));
        assert_eq!(v36["access"]["none"]["navbar"], json!(false));
        let users = v36["users"]["users"].as_array().unwrap();
        let find = |n: &str| users.iter().find(|u| u["username"] == n).unwrap();
        assert_eq!(find("sas")["group"], json!("admin"), "sas the admin is not demoted");
        assert_eq!(find("none")["password"], json!("secret"), "existing none untouched");
        assert_eq!(find("none")["group"], json!("power"), "existing none group untouched");
        // No sas at all: re-added once, power, seed password.
        let mut no_sas = json!({"schema_version": 36, "users": {"users": []}});
        assert!(migrate(&mut no_sas, AD4_STEPS).unwrap());
        let users = no_sas["users"]["users"].as_array().unwrap();
        assert!(users.iter().any(|u| u["username"] == "sas" && u["group"] == "power"));
        assert!(users.iter().any(|u| u["username"] == "none" && u["group"] == "none"));
        assert_eq!(no_sas["access"]["power"]["board"], json!(true), "absent access gets new defaults");
    }

    /// v0.0.74 upgrade contract: garbage schema_version values
    /// and non-object datasets are refused with nothing
    /// mutated; a missing field still means v1; a newer
    /// version is refused (downgrade protection).
    #[test]
    fn migrate_refuses_garbage_versions_untouched() {
        for bad in [
            json!({"schema_version": 0}),
            json!({"schema_version": -1}),
            json!({"schema_version": "36"}),
            json!({"schema_version": 36.0}),
            json!({"schema_version": null}),
            json!({"schema_version": true}),
        ] {
            let mut v = bad.clone();
            assert!(migrate(&mut v, AD4_STEPS).is_err(), "{bad} refused");
            assert_eq!(v, bad, "nothing mutated for {bad}");
        }
        let mut arr = json!([1, 2, 3]);
        assert!(migrate(&mut arr, AD4_STEPS).is_err());
        assert_eq!(arr, json!([1, 2, 3]));
        let mut newer = json!({"schema_version": current_version(AD4_STEPS) + 1, "site": {}});
        let before = newer.clone();
        assert!(migrate(&mut newer, AD4_STEPS).is_err(), "newer schema refused");
        assert_eq!(newer, before, "newer dataset untouched");
        // Missing field = v1 (the first files predate it).
        let mut no_field = json!({"site": {"site_title": "x"}});
        assert!(migrate(&mut no_field, AD4_STEPS).unwrap());
        assert_eq!(no_field["schema_version"], current_version(AD4_STEPS));
    }

    /// v0.0.74 upgrade contract point 1: EVERY schema version
    /// from 1 to current has a working path to current. A
    /// minimal dataset stamped at each version in turn must
    /// migrate cleanly, land on current, keep unknown fields,
    /// and be a no-op the second time. (Content-rich old
    /// datasets are covered by the per-step tests above and
    /// the v074 harness booting real v33/v35/v36 data dirs.)
    #[test]
    fn every_schema_version_migrates_to_current() {
        let current = current_version(AD4_STEPS);
        for from in 1..=current {
            let mut v = json!({
                "schema_version": from,
                "site": {"site_title": "admindash4"},
                "future_unknown_section": {"kept": [1, 2, 3]}
            });
            let changed = migrate(&mut v, AD4_STEPS)
                .unwrap_or_else(|e| panic!("v{from} -> v{current} must migrate: {e}"));
            assert_eq!(changed, from < current, "v{from} changed flag");
            assert_eq!(v["schema_version"], current, "v{from} lands on current");
            assert_eq!(v["future_unknown_section"]["kept"], json!([1, 2, 3]),
                "unknown field survives v{from} upgrade");
            assert!(!migrate(&mut v, AD4_STEPS).unwrap(), "v{from} second run is a no-op");
            assert_eq!(migration_plan(from, AD4_STEPS).len() as u32, current - from,
                "plan length for v{from}");
        }
    }

}
