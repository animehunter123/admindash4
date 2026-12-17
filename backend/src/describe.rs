
//! v0.0.39 — plain-language change descriptions for History.
//!
//! Every store mutation knows its before/after data; this
//! module turns that pair into one beginner-friendly sentence
//! ("Dragged 'Rust Book' underneath 'Servers' in Bookmarks",
//! "Renamed tree 'Bookmarks' to 'Links'", "Deleted kanban board
//! 'Main Board'"), which the store records as METADATA next to
//! the history snapshot / system backup the mutation creates
//! (store.rs / backup.rs). The History page shows the sentence
//! above the minidiff so a basic sysadmin can see WHAT happened
//! without reading JSON. Descriptions are never part of the
//! restored payload — restoring a backup/snapshot behaves
//! exactly as before.
//!
//! The describer works on the serialised `AdmindashData` Value
//! (the store already serialises both sides for its no-op
//! check), section by section. It is deliberately heuristic:
//! ids identify items across the pair, titles name them, and
//! anything it cannot characterise falls back to a generic
//! "Changed …" line for that section rather than silence.

use serde_json::Value;
use std::collections::{HashMap, HashSet};

/// v0.0.77 — a stored history/backup description, in both
/// languages. Lock reported history lines showing English AND
/// Japanese on one line: the sync apply description was stored
/// as one bilingual string ("Sync: … / 同期: …") because the
/// sync poll loop has no acting request whose language it
/// could borrow, and ordinary mutation descriptions were
/// stored in the ACTING browser's language, so a Japanese
/// browser later read English history (and vice versa).
///
/// The fix is structured storage + render-time choice:
/// producers now store `{en, ja}` (this enum's Bilingual
/// variant, serialised as a JSON object in the backup
/// manifest / descriptions sidecar), and the History page
/// renders ONLY the viewing browser's language. Old entries
/// are a plain string (the Plain variant — serde untagged, so
/// every manifest/sidecar written before v0.0.77 still loads
/// unchanged); `render` splits the one bilingual shape the
/// old code produced (the sync "… / 同期: …" line) and shows
/// the half matching the browser, translating the three
/// English "what" phrases the old JA half embedded. Any other
/// old plain string renders as stored (its writer's language
/// is the only one it has). Descriptions are metadata only —
/// restores never read them — so this changes no restore,
/// undo, minidiff or sync behaviour.
#[derive(Clone, Debug, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(untagged)]
pub enum HistoryText {
    Bilingual { en: String, ja: String },
    Plain(String),
}

impl Default for HistoryText {
    fn default() -> Self {
        HistoryText::Plain(String::new())
    }
}

impl HistoryText {
    pub fn plain(s: impl Into<String>) -> Self {
        HistoryText::Plain(s.into())
    }

    pub fn bilingual(en: String, ja: String) -> Self {
        HistoryText::Bilingual { en, ja }
    }

    /// Both languages from one catalog key (manual backup,
    /// resets, cleaner safety snapshots, …).
    pub fn from_key(key: &str) -> Self {
        Self::from_keyf(key, &[])
    }

    /// As `from_key`, with {name}-style interpolation.
    pub fn from_keyf(key: &str, args: &[(&str, &str)]) -> Self {
        HistoryText::bilingual(
            crate::i18n::tf_in(crate::i18n::Lang::En, key, args),
            crate::i18n::tf_in(crate::i18n::Lang::Ja, key, args),
        )
    }

    pub fn is_empty(&self) -> bool {
        match self {
            HistoryText::Bilingual { en, ja } => en.trim().is_empty() && ja.trim().is_empty(),
            HistoryText::Plain(s) => s.trim().is_empty(),
        }
    }

    /// The English text (log lines stay English).
    pub fn en(&self) -> &str {
        match self {
            HistoryText::Bilingual { en, .. } => en,
            HistoryText::Plain(s) => s,
        }
    }

    /// The text for the viewing browser's language — ONLY
    /// that language, never both on one line.
    pub fn render(&self) -> String {
        self.render_in(crate::i18n::lang())
    }

    pub fn render_in(&self, lang: crate::i18n::Lang) -> String {
        match self {
            HistoryText::Bilingual { en, ja } => match lang {
                crate::i18n::Lang::En => en.clone(),
                crate::i18n::Lang::Ja => ja.clone(),
            },
            HistoryText::Plain(s) => legacy_render(s, lang),
        }
    }
}

impl std::fmt::Display for HistoryText {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.en())
    }
}

/// Render a pre-v0.0.77 plain-string description. Only one
/// producer ever stored two languages in one string: the
/// sync apply description, shaped
/// `Sync: <what> — … / 同期: <what> — …`. Split that shape at
/// the " / 同期:" seam and show the browser's half; the old
/// JA half embedded the English <what> phrase, so translate
/// the three phrases it could contain. Everything else is a
/// single-language string and renders as stored.
fn legacy_render(s: &str, lang: crate::i18n::Lang) -> String {
    const SEAM: &str = " / 同期:";
    if let Some(idx) = s.find(SEAM) {
        return match lang {
            crate::i18n::Lang::En => s[..idx].trim_end().to_string(),
            crate::i18n::Lang::Ja => {
                let ja = format!("同期:{}", &s[idx + SEAM.len()..]);
                ja.replace(
                    "identical copies merged automatically",
                    "同一のコピーを自動的にマージしました",
                )
                .replace("received by sync", "同期で受信しました")
                .replace("conflict resolved by an admin", "管理者が競合を解決しました")
            }
        };
    }
    s.to_string()
}

/// v0.0.77: `describe_change` in BOTH languages, for storage.
/// The describer reads the current language through i18n::t,
/// so run it twice under the synchronous override. None when
/// nothing changed (same rule as `describe_change`).
pub fn describe_change_bilingual(before: &Value, after: &Value) -> Option<HistoryText> {
    let en = crate::i18n::with_lang_sync(crate::i18n::Lang::En, || {
        describe_change(before, after)
    })?;
    let ja = crate::i18n::with_lang_sync(crate::i18n::Lang::Ja, || {
        describe_change(before, after)
    })
    .unwrap_or_else(|| en.clone());
    Some(HistoryText::bilingual(en, ja))
}

/// The description for one mutation, or None when nothing
/// changed (the store's no-op guard normally catches that
/// first). At most a handful of sentences, most-changed first.
pub fn describe_change(before: &Value, after: &Value) -> Option<String> {
    let mut out = describe_change_lines(before, after);
    if out.is_empty() {
        return None;
    }
    out.truncate(4);
    Some(out.join(" "))
}

/// v0.0.74: the same describer, but every sentence as its own
/// line and no 4-sentence cap — the Sync conflict panel's
/// minidiff, where an admin choosing between two diverged
/// copies needs ALL the changes each side made since the last
/// synced version, not a summary. (History keeps the capped
/// one-liner above.) A hard cap of 80 lines with an overflow
/// line keeps a wholesale dataset replacement from rendering
/// thousands of rows; the export zip is the escape hatch for
/// the full picture. Identical inputs give an empty vec; a
/// difference no pass can characterise gives the generic line,
/// never silence.
pub fn describe_change_lines(before: &Value, after: &Value) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    // v0.0.51 (item 2): node-tag changes get their own pass
    // first — it recognises bulk renames/deletes across trees
    // ("Renamed the tag #foo to #bar across all trees") and
    // tells the site-tag-list pass which list entries those
    // renames already explain, so the list diff does not
    // repeat them as a separate add + remove.
    let tag_info = analyze_node_tags(before, after);
    describe_node_tags(&tag_info, &mut out);
    describe_trees(before, after, &mut out);
    describe_my_bookmarks(before, after, &mut out);
    describe_posts(before, after, &mut out);
    describe_widgets(before, after, &mut out);
    describe_kanban(before, after, &mut out);
    describe_copypasta(before, after, &mut out);
    describe_remoteshell(before, after, &mut out);
    describe_users(before, after, &mut out);
    describe_domain_users(before, after, &mut out);
    describe_ad(before, after, &mut out);
    describe_apps(before, after, &mut out);
    describe_tags(before, after, &tag_info, &mut out);
    describe_site(before, after, &mut out);
    describe_prefs(before, after, &mut out);
    describe_dnsdhcp(before, after, &mut out);
    describe_access(before, after, &mut out);
    if out.is_empty() && before != after {
        out.push(crate::i18n::t("desc.generic_changed"));
    }
    const MAX_LINES: usize = 80;
    if out.len() > MAX_LINES {
        let extra = out.len() - MAX_LINES;
        out.truncate(MAX_LINES);
        out.push(crate::i18n::tf(
            "desc.more_changes",
            &[("n", &extra.to_string())],
        ));
    }
    out
}

/// v0.0.74: the role-access matrix (`access` section, v0.0.73)
/// had no describer, so a matrix-only change read as the
/// generic line in History and would have been invisible in a
/// sync conflict minidiff. One line per flipped cell, naming
/// group + webapp + new state. A missing section on either
/// side (pre-v36 ancestor) is one "matrix added/changed" line
/// rather than 22 invented cell flips.
fn describe_access(before: &Value, after: &Value, out: &mut Vec<String>) {
    let (b, a) = (before.get("access"), after.get("access"));
    if b == a {
        return;
    }
    let (Some(b), Some(a)) = (b, a) else {
        out.push(crate::i18n::t("desc.access_matrix_changed"));
        return;
    };
    let mut spoke = false;
    for (group_key, group_label_key) in
        [("power", "admin.access_group_power"), ("none", "admin.access_group_none")]
    {
        for (app, app_label_key) in crate::model::ACCESS_APPS {
            let bv = b.get(group_key).and_then(|c| c.get(app)).and_then(Value::as_bool);
            let av = a.get(group_key).and_then(|c| c.get(app)).and_then(Value::as_bool);
            if bv != av {
                if let Some(av) = av {
                    out.push(crate::i18n::tf(
                        "desc.access_cell_changed",
                        &[
                            ("group", &crate::i18n::t(group_label_key)),
                            ("app", &crate::i18n::t(app_label_key)),
                            (
                                "state",
                                &crate::i18n::t(if av {
                                    "admin.access_read_write"
                                } else {
                                    "admin.access_read_only"
                                }),
                            ),
                        ],
                    ));
                    spoke = true;
                }
            }
        }
    }
    if !spoke {
        out.push(crate::i18n::t("desc.access_matrix_changed"));
    }
}

// ---------------------------------------------------------------------------
// node-tree diffing (site trees, cloned trees, My Bookmarks trees)
// ---------------------------------------------------------------------------

struct NodeInfo {
    title: String,
    parent_title: Option<String>,
    /// The node object minus `children` — compared whole (minus
    /// `tags`, which the tag pass describes) so an edit to ANY
    /// field (comment, secret, icon, visibility flags, kind…)
    /// reads as "Edited …" instead of silence. Until v0.0.51
    /// only title/parent/url were compared, so a comment-only
    /// edit produced no sentence at all.
    raw: Value,
}

/// Flattened nodes plus, per parent id ("" = top level), the
/// child ids in order — the order is what a same-parent drag
/// changes, and the id-keyed map alone cannot see it.
struct FlatNodes {
    map: HashMap<String, NodeInfo>,
    siblings: HashMap<String, Vec<String>>,
}

fn flatten_nodes(nodes: &Value, parent: Option<(&str, &str)>, out: &mut FlatNodes) {
    let Some(arr) = nodes.as_array() else { return };
    let parent_key = parent.map(|(id, _)| id).unwrap_or("");
    for n in arr {
        let Some(id) = n.get("id").and_then(Value::as_str) else { continue };
        let title = n.get("title").and_then(Value::as_str).unwrap_or("").to_string();
        out.siblings.entry(parent_key.to_string()).or_default().push(id.to_string());
        let mut raw = n.clone();
        if let Some(o) = raw.as_object_mut() {
            o.remove("children");
        }
        out.map.insert(
            id.to_string(),
            NodeInfo {
                title: title.clone(),
                parent_title: parent.map(|(_, t)| t.to_string()),
                raw,
            },
        );
        if let Some(children) = n.get("children") {
            flatten_nodes(children, Some((id, &title)), out);
        }
    }
}

fn flatten(nodes: &Value) -> FlatNodes {
    let mut out = FlatNodes { map: HashMap::new(), siblings: HashMap::new() };
    flatten_nodes(nodes, None, &mut out);
    out
}

/// The node with its `tags` removed — the "everything except
/// tags" comparison for the Edited sentence (tag changes are
/// described by the tag pass, never twice).
fn raw_without_tags(raw: &Value) -> Value {
    let mut v = raw.clone();
    if let Some(o) = v.as_object_mut() {
        o.remove("tags");
    }
    v
}

/// v0.0.52 (item 6): a boolean field of a raw node record,
/// absent = false (the serde default every older file has).
fn raw_flag(raw: &Value, key: &str) -> bool {
    raw.get(key).and_then(Value::as_bool).unwrap_or(false)
}

/// `raw_without_tags`, also dropping `open_in_iframe` — the
/// "anything ELSE changed?" test beside the iframe-toggle
/// sentence in `diff_nodes`.
fn raw_without_tags_and_iframe(raw: &Value) -> Value {
    let mut v = raw_without_tags(raw);
    if let Some(o) = v.as_object_mut() {
        o.remove("open_in_iframe");
    }
    v
}

/// A node's tag keys: trimmed, `#`-stripped, lowercased — the
/// same normalisation the tag editor writes with, so a
/// spelling-only difference never reads as a rename.
fn tag_keys(raw: &Value) -> HashSet<String> {
    raw.get("tags")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|t| t.as_str())
                .map(|t| t.trim().trim_start_matches('#').to_lowercase())
                .filter(|t| !t.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

/// The stored spelling of one tag key on a node (for display).
fn tag_spelling(raw: &Value, key: &str) -> String {
    raw.get("tags")
        .and_then(Value::as_array)
        .and_then(|arr| {
            arr.iter()
                .filter_map(|t| t.as_str())
                .find(|t| t.trim().trim_start_matches('#').to_lowercase() == key)
                .map(|t| t.trim().trim_start_matches('#').to_string())
        })
        .unwrap_or_else(|| key.to_string())
}

fn count_nodes(nodes: &Value) -> usize {
    flatten(nodes).map.len()
}

/// Diff one node list (identified across the pair by node id)
/// and append sentences labelled with the tree's name.
fn diff_nodes(before: &Value, after: &Value, key: &str, label: &str, out: &mut Vec<String>) {
    let bf = match before.get(key) {
        Some(n) => flatten(n),
        None => FlatNodes { map: HashMap::new(), siblings: HashMap::new() },
    };
    let af = match after.get(key) {
        Some(n) => flatten(n),
        None => FlatNodes { map: HashMap::new(), siblings: HashMap::new() },
    };
    let (b, a) = (&bf.map, &af.map);
    for (id, info) in a {
        match b.get(id) {
            None => out.push(crate::i18n::tf("desc.node_added", &[("title", &info.title), ("label", label)])),
            Some(old) => {
                if old.title != info.title {
                    out.push(crate::i18n::tf("desc.node_renamed", &[("old", &old.title), ("new", &info.title), ("label", label)]));
                } else if old.parent_title != info.parent_title {
                    match &info.parent_title {
                        Some(p) => out.push(crate::i18n::tf("desc.node_dragged_under", &[("title", &info.title), ("parent", p), ("label", label)])),
                        None => out.push(crate::i18n::tf("desc.node_dragged_top", &[("title", &info.title), ("label", label)])),
                    }
                } else if raw_without_tags(&old.raw) != raw_without_tags(&info.raw) {
                    // v0.0.52 (item 6): the "Open in iframe"
                    // toggle names itself; when the same save
                    // also changed other fields, the generic
                    // Edited line joins it (the toggle line
                    // alone would under-report the save).
                    let was = raw_flag(&old.raw, "open_in_iframe");
                    let now = raw_flag(&info.raw, "open_in_iframe");
                    if was != now {
                        let key = if now { "desc.node_iframe_on" } else { "desc.node_iframe_off" };
                        out.push(crate::i18n::tf(key, &[("title", &info.title), ("label", label)]));
                        if raw_without_tags_and_iframe(&old.raw) != raw_without_tags_and_iframe(&info.raw) {
                            out.push(crate::i18n::tf("desc.node_edited", &[("title", &info.title), ("label", label)]));
                        }
                    } else {
                        out.push(crate::i18n::tf("desc.node_edited", &[("title", &info.title), ("label", label)]));
                    }
                }
            }
        }
    }
    for (id, info) in b {
        if !a.contains_key(id) {
            out.push(crate::i18n::tf("desc.node_deleted", &[("title", &info.title), ("label", label)]));
        }
    }
    // v0.0.51 (item 2): a same-parent drag changes no node
    // record — only the sibling order. Name the moved node
    // (the one whose removal makes both orders identical, as
    // with RemoteShell commands), or fall back to a plain
    // "reordered" line for a multi-item shuffle.
    for (parent, a_ids) in &af.siblings {
        let Some(b_ids) = bf.siblings.get(parent) else { continue };
        if b_ids == a_ids || b_ids.len() != a_ids.len() {
            continue;
        }
        let mut bs = b_ids.clone();
        let mut as_ = a_ids.clone();
        bs.sort();
        as_.sort();
        if bs != as_ {
            continue;
        }
        let without = |seq: &[String], id: &str| -> Vec<String> { seq.iter().filter(|x| x.as_str() != id).cloned().collect() };
        let mut moved: Vec<&String> = a_ids.iter().filter(|id| without(b_ids, id) == without(a_ids, id)).collect();
        // A two-item swap satisfies the removal test for BOTH
        // items; the dragged one is the one that moved UP (the
        // other only shifted down to make room).
        if moved.len() > 1 {
            let up: Vec<&String> = moved
                .iter()
                .filter(|id| {
                    let (bp, ap) = (b_ids.iter().position(|x| x.as_str() == id.as_str()).unwrap_or(0), a_ids.iter().position(|x| x.as_str() == id.as_str()).unwrap_or(0));
                    ap < bp
                })
                .cloned()
                .collect();
            if up.len() == 1 {
                moved = up;
            }
        }
        if moved.len() == 1 {
            let id = moved[0];
            let pos = a_ids.iter().position(|x| x == id).unwrap_or(0);
            let title = a.get(id).map(|i| i.title.clone()).unwrap_or_default();
            match a_ids.get(pos + 1) {
                Some(above) => {
                    let above_title = a.get(above).map(|i| i.title.clone()).unwrap_or_default();
                    out.push(crate::i18n::tf("desc.node_moved_above", &[("title", &title), ("above", &above_title), ("label", label)]));
                }
                None => out.push(crate::i18n::tf("desc.node_moved_bottom", &[("title", &title), ("label", label)])),
            }
        } else {
            out.push(crate::i18n::tf("desc.nodes_reordered", &[("label", label)]));
        }
    }
}

// ---------------------------------------------------------------------------
// Node-tag changes (v0.0.51 item 2 + item 5's renames)
// ---------------------------------------------------------------------------

/// One scope's tag diff: a site tree or one My Bookmarks list.
struct TagScopeDiff {
    label: String,
    is_site: bool,
    /// tag key -> node ids that lost it
    removed: HashMap<String, Vec<String>>,
    /// tag key -> node ids that gained it
    added: HashMap<String, Vec<String>>,
    titles: HashMap<String, String>,
    spell_from: HashMap<String, String>,
    spell_to: HashMap<String, String>,
    /// (from, to, node count) renames recognised in this scope
    renames: Vec<(String, String, usize)>,
}

struct TagAnalysis {
    scopes: Vec<TagScopeDiff>,
    /// Site-list entries a rename already explains (skip in
    /// the site-tag-list pass).
    skip_list_added: HashSet<String>,
    skip_list_removed: HashSet<String>,
}

fn tag_scope(label: String, is_site: bool, before_nodes: &Value, after_nodes: &Value) -> TagScopeDiff {
    let b = flatten(before_nodes).map;
    let a = flatten(after_nodes).map;
    let mut scope = TagScopeDiff {
        label,
        is_site,
        removed: HashMap::new(),
        added: HashMap::new(),
        titles: HashMap::new(),
        spell_from: HashMap::new(),
        spell_to: HashMap::new(),
        renames: vec![],
    };
    for (id, ai) in &a {
        let Some(bi) = b.get(id) else { continue };
        scope.titles.insert(id.clone(), ai.title.clone());
        let (bt, at) = (tag_keys(&bi.raw), tag_keys(&ai.raw));
        for k in bt.difference(&at) {
            scope.removed.entry(k.clone()).or_default().push(id.clone());
            scope.spell_from.entry(k.clone()).or_insert_with(|| tag_spelling(&bi.raw, k));
        }
        for k in at.difference(&bt) {
            scope.added.entry(k.clone()).or_default().push(id.clone());
            scope.spell_to.entry(k.clone()).or_insert_with(|| tag_spelling(&ai.raw, k));
        }
    }
    // Recognise renames: tag X left a set of nodes and every
    // one of those nodes carries Y afterwards (gained it, or
    // already had it — the merge case), X was gained nowhere,
    // and Y was lost nowhere in this scope.
    let mut candidates: Vec<(String, String, usize)> = vec![];
    for (x, lost) in &scope.removed {
        if scope.added.contains_key(x) {
            continue;
        }
        for (y, gained) in &scope.added {
            if x == y || scope.removed.contains_key(y) {
                continue;
            }
            if gained.iter().all(|id| lost.contains(id)) {
                candidates.push((x.clone(), y.clone(), lost.len()));
            }
        }
    }
    candidates.sort_by(|p, q| q.2.cmp(&p.2));
    let mut used_from: HashSet<String> = HashSet::new();
    let mut used_to: HashSet<String> = HashSet::new();
    for (x, y, n) in candidates {
        if used_from.contains(&x) || used_to.contains(&y) {
            continue;
        }
        used_from.insert(x.clone());
        used_to.insert(y.clone());
        scope.renames.push((x, y, n));
    }
    scope
}

fn analyze_node_tags(before: &Value, after: &Value) -> TagAnalysis {
    let mut scopes = vec![];
    let empty = Value::Array(vec![]);
    let nodes_of = |d: &Value, section: &str| -> Value {
        d.get(section).and_then(|s| s.get("nodes")).cloned().unwrap_or_else(|| empty.clone())
    };
    scopes.push(tag_scope(
        crate::i18n::tf("desc.tree_label", &[("name", &registry_name(after, "bookmarks"))]),
        true,
        &nodes_of(before, "tree"),
        &nodes_of(after, "tree"),
    ));
    scopes.push(tag_scope(
        crate::i18n::tf("desc.tree_label", &[("name", &registry_name(after, "admin"))]),
        true,
        &nodes_of(before, "admin_tree"),
        &nodes_of(after, "admin_tree"),
    ));
    // Cloned trees.
    let reg = |d: &Value| -> Vec<(String, String, Value)> {
        d.get("tree")
            .and_then(|t| t.get("trees"))
            .and_then(Value::as_array)
            .map(|trees| {
                trees
                    .iter()
                    .filter_map(|e| {
                        Some((
                            e.get("id")?.as_str()?.to_string(),
                            e.get("name")?.as_str()?.to_string(),
                            e.get("nodes").cloned().unwrap_or_else(|| empty.clone()),
                        ))
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    let (rb, ra) = (reg(before), reg(after));
    for (id, name, an) in &ra {
        if id == "bookmarks" || id == "admin" {
            continue;
        }
        let bn = rb.iter().find(|(i, _, _)| i == id).map(|(_, _, n)| n.clone()).unwrap_or_else(|| empty.clone());
        scopes.push(tag_scope(crate::i18n::tf("desc.tree_label", &[("name", name)]), true, &bn, an));
    }
    // My Bookmarks lists.
    let lists = |d: &Value| -> Vec<(String, String, String, Value)> {
        d.get("admin_bookmarks")
            .and_then(|ab| ab.get("lists"))
            .and_then(Value::as_array)
            .map(|ls| {
                ls.iter()
                    .filter_map(|l| {
                        Some((
                            l.get("id")?.as_str()?.to_string(),
                            l.get("username")?.as_str()?.to_string(),
                            l.get("name")?.as_str()?.to_string(),
                            l.get("nodes").cloned().unwrap_or_else(|| empty.clone()),
                        ))
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    let (lb, la) = (lists(before), lists(after));
    for (id, user, name, an) in &la {
        let bn = lb.iter().find(|(i, u, _, _)| i == id && u == user).map(|(_, _, _, n)| n.clone()).unwrap_or_else(|| empty.clone());
        scopes.push(tag_scope(crate::i18n::tf("desc.my_list_label", &[("user", user), ("name", name)]), false, &bn, an));
    }
    let mut skip_list_added = HashSet::new();
    let mut skip_list_removed = HashSet::new();
    for s in &scopes {
        if !s.is_site {
            continue;
        }
        for (x, y, _) in &s.renames {
            skip_list_removed.insert(x.clone());
            skip_list_added.insert(y.clone());
        }
        // A bulk tag delete that also drops the site-list entry
        // is one change, not two sentences.
        for k in s.removed.keys() {
            skip_list_removed.insert(k.clone());
        }
    }
    TagAnalysis { scopes, skip_list_added, skip_list_removed }
}

fn describe_node_tags(info: &TagAnalysis, out: &mut Vec<String>) {
    // Renames: the same (from, to) in two or more SITE trees
    // is one site-wide rename; otherwise it is scoped.
    let mut site_renames: HashMap<(String, String), (usize, usize)> = HashMap::new();
    for s in &info.scopes {
        if !s.is_site {
            continue;
        }
        for (x, y, n) in &s.renames {
            let e = site_renames.entry((x.clone(), y.clone())).or_insert((0, 0));
            e.0 += 1;
            e.1 += n;
        }
    }
    let mut consumed_rename: HashSet<(usize, String, String)> = HashSet::new();
    for ((x, y), (trees, total)) in &site_renames {
        if *trees >= 2 {
            let from = info.scopes.iter().find_map(|s| s.spell_from.get(x)).cloned().unwrap_or_else(|| x.clone());
            let to = info.scopes.iter().find_map(|s| s.spell_to.get(y)).cloned().unwrap_or_else(|| y.clone());
            out.push(crate::i18n::tf("desc.tag_renamed_all", &[("from", &from), ("to", &to), ("n", &total.to_string())]));
            for (i, s) in info.scopes.iter().enumerate() {
                if s.renames.iter().any(|(a, b, _)| a == x && b == y) {
                    consumed_rename.insert((i, x.clone(), y.clone()));
                }
            }
        }
    }
    for (i, s) in info.scopes.iter().enumerate() {
        let mut renamed_from: HashSet<String> = HashSet::new();
        let mut renamed_to: HashSet<String> = HashSet::new();
        for (x, y, n) in &s.renames {
            renamed_from.insert(x.clone());
            renamed_to.insert(y.clone());
            if consumed_rename.contains(&(i, x.clone(), y.clone())) {
                continue;
            }
            let from = s.spell_from.get(x).cloned().unwrap_or_else(|| x.clone());
            let to = s.spell_to.get(y).cloned().unwrap_or_else(|| y.clone());
            out.push(crate::i18n::tf("desc.tag_renamed_in", &[("from", &from), ("to", &to), ("label", &s.label), ("n", &n.to_string())]));
        }
        // Remaining removals / additions, grouped by tag.
        for (k, ids) in &s.removed {
            if renamed_from.contains(k) {
                continue;
            }
            let spell = s.spell_from.get(k).cloned().unwrap_or_else(|| k.clone());
            if ids.len() == 1 {
                let title = s.titles.get(&ids[0]).cloned().unwrap_or_default();
                out.push(crate::i18n::tf("desc.node_tag_removed", &[("tag", &spell), ("title", &title), ("label", &s.label)]));
            } else if s.is_site && info.scopes.iter().filter(|o| o.is_site && o.removed.contains_key(k) && !o.renames.iter().any(|(a, _, _)| a == k)).count() >= 2 {
                // Site-wide delete: one sentence, emitted once
                // (from the first scope that has it).
                let first = info.scopes.iter().position(|o| o.is_site && o.removed.contains_key(k)).unwrap_or(usize::MAX);
                if first == i {
                    let total: usize = info.scopes.iter().filter(|o| o.is_site).map(|o| o.removed.get(k).map(|v| v.len()).unwrap_or(0)).sum();
                    out.push(crate::i18n::tf("desc.tag_removed_items_all", &[("tag", &spell), ("n", &total.to_string())]));
                }
            } else {
                out.push(crate::i18n::tf("desc.tag_removed_items", &[("tag", &spell), ("label", &s.label), ("n", &ids.len().to_string())]));
            }
        }
        for (k, ids) in &s.added {
            if renamed_to.contains(k) {
                continue;
            }
            let spell = s.spell_to.get(k).cloned().unwrap_or_else(|| k.clone());
            if ids.len() == 1 {
                let title = s.titles.get(&ids[0]).cloned().unwrap_or_default();
                out.push(crate::i18n::tf("desc.node_tag_added", &[("tag", &spell), ("title", &title), ("label", &s.label)]));
            } else {
                out.push(crate::i18n::tf("desc.tag_added_items", &[("tag", &spell), ("label", &s.label), ("n", &ids.len().to_string())]));
            }
        }
    }
}

fn registry_name(data: &Value, id: &str) -> String {
    data.get("tree")
        .and_then(|t| t.get("trees"))
        .and_then(Value::as_array)
        .and_then(|trees| trees.iter().find(|e| e.get("id").and_then(Value::as_str) == Some(id)))
        .and_then(|e| e.get("name").and_then(Value::as_str))
        .map(str::to_string)
        .unwrap_or_else(|| match id {
            "admin" => "Administrative".to_string(),
            _ => "Bookmarks".to_string(),
        })
}

fn describe_trees(before: &Value, after: &Value, out: &mut Vec<String>) {
    // Registry-level changes first: tree added / deleted / renamed.
    let reg = |d: &Value| -> Vec<(String, String, bool)> {
        d.get("tree")
            .and_then(|t| t.get("trees"))
            .and_then(Value::as_array)
            .map(|trees| {
                trees
                    .iter()
                    .filter_map(|e| {
                        Some((
                            e.get("id")?.as_str()?.to_string(),
                            e.get("name")?.as_str()?.to_string(),
                            e.get("builtin")?.as_bool().unwrap_or(false),
                        ))
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    let (rb, ra) = (reg(before), reg(after));
    // v0.0.51 (item 2): a registry drag-reorder changes no
    // entry record — name it.
    {
        let b_ids: Vec<&str> = rb.iter().map(|(i, _, _)| i.as_str()).collect();
        let a_ids: Vec<&str> = ra.iter().map(|(i, _, _)| i.as_str()).collect();
        if b_ids != a_ids && b_ids.len() == a_ids.len() {
            let mut bs = b_ids.clone();
            let mut as_ = a_ids.clone();
            bs.sort();
            as_.sort();
            if bs == as_ {
                out.push(crate::i18n::t("desc.trees_reordered"));
            }
        }
    }
    for (id, name, _builtin) in &ra {
        match rb.iter().find(|(i, _, _)| i == id) {
            None => {
                let n = entry_node_count(after, id);
                out.push(crate::i18n::tf("desc.tree_created", &[("name", name), ("n", &n.to_string())]));
            }
            Some((_, old_name, _)) => {
                if old_name != name {
                    out.push(crate::i18n::tf("desc.tree_renamed", &[("old", old_name), ("name", name)]));
                }
                // v0.0.51 (item 2): the logged-in-only flag.
                let flag = |d: &Value| -> bool {
                    d.get("tree")
                        .and_then(|t| t.get("trees"))
                        .and_then(Value::as_array)
                        .and_then(|trees| trees.iter().find(|e| e.get("id").and_then(Value::as_str) == Some(id.as_str())))
                        .and_then(|e| e.get("admin_only"))
                        .and_then(Value::as_bool)
                        .unwrap_or(false)
                };
                if flag(before) != flag(after) {
                    out.push(crate::i18n::tf(if flag(after) { "desc.tree_admin_only_on" } else { "desc.tree_admin_only_off" }, &[("name", name)]));
                }
                // v0.0.56 (item 10): the expand-by-default flag —
                // before this, ticking it read as the generic
                // "Changed the data (see the diff below)".
                let expand = |d: &Value| -> bool {
                    d.get("tree")
                        .and_then(|t| t.get("trees"))
                        .and_then(Value::as_array)
                        .and_then(|trees| trees.iter().find(|e| e.get("id").and_then(Value::as_str) == Some(id.as_str())))
                        .and_then(|e| e.get("expand_by_default"))
                        .and_then(Value::as_bool)
                        .unwrap_or(false)
                };
                if expand(before) != expand(after) {
                    out.push(crate::i18n::tf(if expand(after) { "desc.tree_expand_on" } else { "desc.tree_expand_off" }, &[("name", name)]));
                }
                // v0.0.63 (item 2): the two display switches.
                // Absent reads as SHOWN (the serde default for
                // registry trees), so a pre-v33 snapshot
                // diffing against a v33 one names the
                // Administrative tree going hidden — which is
                // exactly what the migration did.
                for (key, on, off) in [
                    ("show_in_navbar", "desc.tree_navbar_on", "desc.tree_navbar_off"),
                    ("show_in_buttonboard", "desc.tree_buttonboard_on", "desc.tree_buttonboard_off"),
                    // v0.0.67 (item 3): per-tree autosort
                    // (absent reads as ON, like the show switches).
                    ("autosort", "desc.tree_autosort_on", "desc.tree_autosort_off"),
                ] {
                    let shown = |d: &Value| -> bool {
                        d.get("tree")
                            .and_then(|t| t.get("trees"))
                            .and_then(Value::as_array)
                            .and_then(|trees| trees.iter().find(|e| e.get("id").and_then(Value::as_str) == Some(id.as_str())))
                            .and_then(|e| e.get(key))
                            .and_then(Value::as_bool)
                            .unwrap_or(true)
                    };
                    if shown(before) != shown(after) {
                        out.push(crate::i18n::tf(if shown(after) { on } else { off }, &[("name", name)]));
                    }
                }
            }
        }
    }
    for (id, name, _) in &rb {
        if !ra.iter().any(|(i, _, _)| i == id) {
            let n = entry_node_count(before, id);
            out.push(crate::i18n::tf("desc.tree_deleted", &[("name", name), ("n", &n.to_string())]));
        }
    }
    // The two built-in trees' nodes.
    let bookmarks = registry_name(after, "bookmarks");
    let admin = registry_name(after, "admin");
    if let (Some(b), Some(a)) = (before.get("tree"), after.get("tree")) {
        diff_nodes(b, a, "nodes", &crate::i18n::tf("desc.tree_label", &[("name", &bookmarks)]), out);
    }
    if let (Some(b), Some(a)) = (before.get("admin_tree"), after.get("admin_tree")) {
        diff_nodes(b, a, "nodes", &crate::i18n::tf("desc.tree_label", &[("name", &admin)]), out);
    }
    // Cloned trees' nodes, per registry entry present on both sides.
    for (id, name, _) in &ra {
        if id == "bookmarks" || id == "admin" {
            continue;
        }
        let get_nodes = |d: &Value| -> Value {
            d.get("tree")
                .and_then(|t| t.get("trees"))
                .and_then(Value::as_array)
                .and_then(|trees| trees.iter().find(|e| e.get("id").and_then(Value::as_str) == Some(id.as_str())))
                .and_then(|e| e.get("nodes"))
                .cloned()
                .unwrap_or(Value::Null)
        };
        let (bn, an) = (get_nodes(before), get_nodes(after));
        let wrap_b = serde_json::json!({ "nodes": bn });
        let wrap_a = serde_json::json!({ "nodes": an });
        diff_nodes(&wrap_b, &wrap_a, "nodes", &crate::i18n::tf("desc.tree_label", &[("name", name)]), out);
    }
}

fn entry_node_count(data: &Value, id: &str) -> usize {
    data.get("tree")
        .and_then(|t| t.get("trees"))
        .and_then(Value::as_array)
        .and_then(|trees| trees.iter().find(|e| e.get("id").and_then(Value::as_str) == Some(id)))
        .and_then(|e| e.get("nodes"))
        .map(count_nodes)
        .unwrap_or(0)
}

// ---------------------------------------------------------------------------
// My Bookmarks (per-user lists of Node trees)
// ---------------------------------------------------------------------------

fn describe_my_bookmarks(before: &Value, after: &Value, out: &mut Vec<String>) {
    let lists = |d: &Value| -> Vec<(String, String, String, Value, bool, bool, bool)> {
        d.get("admin_bookmarks")
            .and_then(|ab| ab.get("lists"))
            .and_then(Value::as_array)
            .map(|ls| {
                ls.iter()
                    .filter_map(|l| {
                        Some((
                            l.get("id")?.as_str()?.to_string(),
                            l.get("username")?.as_str()?.to_string(),
                            l.get("name")?.as_str()?.to_string(),
                            l.get("nodes").cloned().unwrap_or(Value::Null),
                            l.get("expand_by_default").and_then(Value::as_bool).unwrap_or(false),
                            // v0.0.63 (item 2): absent reads
                            // as HIDDEN for My lists.
                            l.get("show_in_navbar").and_then(Value::as_bool).unwrap_or(false),
                            l.get("show_in_buttonboard").and_then(Value::as_bool).unwrap_or(false),
                        ))
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    let (lb, la) = (lists(before), lists(after));
    for (id, user, name, nodes, expand, show_nav, show_bb) in &la {
        match lb.iter().find(|(i, u, _, _, _, _, _)| i == id && u == user) {
            None => out.push(crate::i18n::tf("desc.my_list_created", &[("name", name), ("user", user), ("n", &count_nodes(nodes).to_string())])),
            Some((_, _, old_name, old_nodes, old_expand, old_nav, old_bb)) => {
                if old_name != name {
                    out.push(crate::i18n::tf("desc.my_list_renamed", &[("user", user), ("old", old_name), ("name", name)]));
                }
                // v0.0.56 (item 10): the My Bookmarks expand
                // flag, like the registry trees above.
                if old_expand != expand {
                    out.push(crate::i18n::t(if *expand { "desc.my_expand_on" } else { "desc.my_expand_off" }));
                }
                // v0.0.63 (item 2): the My display switches
                // (only the default list's pair is the switch;
                // cloned lists copy it, so naming it once per
                // changed list would repeat — default only).
                if id == "default" {
                    if old_nav != show_nav {
                        out.push(crate::i18n::t(if *show_nav { "desc.my_navbar_on" } else { "desc.my_navbar_off" }));
                    }
                    if old_bb != show_bb {
                        out.push(crate::i18n::t(if *show_bb { "desc.my_buttonboard_on" } else { "desc.my_buttonboard_off" }));
                    }
                }
                let wrap_b = serde_json::json!({ "nodes": old_nodes });
                let wrap_a = serde_json::json!({ "nodes": nodes });
                diff_nodes(&wrap_b, &wrap_a, "nodes", &crate::i18n::tf("desc.my_list_label", &[("user", user), ("name", name)]), out);
            }
        }
    }
    for (id, user, name, nodes, _, _, _) in &lb {
        if !la.iter().any(|(i, u, _, _, _, _, _)| i == id && u == user) {
            out.push(crate::i18n::tf("desc.my_list_deleted", &[("name", name), ("user", user), ("n", &count_nodes(nodes).to_string())]))
        }
    }
}

// ---------------------------------------------------------------------------
// Simple id-keyed sections
// ---------------------------------------------------------------------------

fn by_id(section: &Value, key: &str) -> HashMap<String, Value> {
    section
        .get(key)
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|it| Some((it.get("id")?.as_str()?.to_string(), it.clone())))
                .collect()
        })
        .unwrap_or_default()
}

fn title_of(v: &Value) -> String {
    // v0.0.42: `label` added — RemoteShell saved commands carry
    // their name in `label`, so their History descriptions read
    // 'Saved the RemoteShell command "".' (the undo-matrix suite
    // caught it: the description is the only place the name
    // shows, the minidiff truncates before the label line).
    v.get("title")
        .or_else(|| v.get("name"))
        .or_else(|| v.get("label"))
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_string()
}

/// Generic add / delete / edit sentences for an id-keyed list.
///
/// v0.0.51 (item 2): boolean toggles (pin / protect /
/// favorite / enabled / login-only) name themselves — a pin
/// used to read as a bare "Edited …", which is what sent Figa
/// to the raw diff. `toggles` maps field -> (on sentence, off
/// sentence). `tag_keys` optionally names tag add/remove
/// sentences for sections whose items carry tags (posts,
/// widgets). Timestamp fields (`updated_at`) never count as
/// an edit on their own: every toggle stamps them.
fn diff_simple(
    before: &Value,
    after: &Value,
    section: &str,
    key: &str,
    added: &str,
    deleted: &str,
    edited: &str,
    toggles: &[(&str, &str, &str)],
    tag_keys: Option<(&str, &str)>,
    out: &mut Vec<String>,
) {
    let (Some(b), Some(a)) = (before.get(section), after.get(section)) else { return };
    let (bm, am) = (by_id(b, key), by_id(a, key));
    for (id, item) in &am {
        match bm.get(id) {
            None => out.push(crate::i18n::tf(added, &[("title", &title_of(item))])),
            Some(old) if old != item => {
                let old_title = title_of(old);
                let new_title = title_of(item);
                let mut spoke = false;
                for (field, on_key, off_key) in toggles {
                    let (ov, nv) = (
                        old.get(field).and_then(Value::as_bool).unwrap_or(false),
                        item.get(field).and_then(Value::as_bool).unwrap_or(false),
                    );
                    if ov != nv {
                        out.push(crate::i18n::tf(if nv { on_key } else { off_key }, &[("title", &new_title)]));
                        spoke = true;
                    }
                }
                if let Some((tag_added_key, tag_removed_key)) = tag_keys {
                    let (bt, at) = (tag_keys_of(old), tag_keys_of(item));
                    for k in at.difference(&bt) {
                        out.push(crate::i18n::tf(tag_added_key, &[("tag", &tag_spelling(item, k)), ("title", &new_title)]));
                        spoke = true;
                    }
                    for k in bt.difference(&at) {
                        out.push(crate::i18n::tf(tag_removed_key, &[("tag", &tag_spelling(old, k)), ("title", &new_title)]));
                        spoke = true;
                    }
                }
                // Anything else changed (content, title, …)?
                let strip = |v: &Value| -> Value {
                    let mut v = v.clone();
                    if let Some(o) = v.as_object_mut() {
                        o.remove("updated_at");
                        o.remove("tags");
                        for (field, _, _) in toggles {
                            o.remove(*field);
                        }
                    }
                    v
                };
                if strip(old) != strip(item) {
                    if !old_title.is_empty() && old_title != new_title {
                        out.push(crate::i18n::tf("desc.renamed", &[("old", &old_title), ("new", &new_title)]));
                    } else {
                        out.push(crate::i18n::tf(edited, &[("title", &new_title)]));
                    }
                    spoke = true;
                }
                if !spoke {
                    out.push(crate::i18n::tf(edited, &[("title", &new_title)]));
                }
            }
            _ => {}
        }
    }
    for (id, item) in &bm {
        if !am.contains_key(id) {
            out.push(crate::i18n::tf(deleted, &[("title", &title_of(item))]));
        }
    }
}

/// Tag keys of any item carrying a `tags` array.
fn tag_keys_of(item: &Value) -> HashSet<String> {
    tag_keys(item)
}

fn describe_posts(before: &Value, after: &Value, out: &mut Vec<String>) {
    diff_simple(
        before, after, "posts", "posts", "desc.post_added", "desc.post_deleted", "desc.post_edited",
        &[("pinned", "desc.post_pinned", "desc.post_unpinned"), ("protected", "desc.post_protected", "desc.post_unprotected"), ("expanded", "desc.post_expanded", "desc.post_unexpanded")],
        Some(("desc.post_tag_added", "desc.post_tag_removed")),
        out,
    );
}

fn describe_widgets(before: &Value, after: &Value, out: &mut Vec<String>) {
    diff_simple(
        before, after, "widgets", "widgets", "desc.widget_added", "desc.widget_deleted", "desc.widget_edited",
        &[
            ("pinned", "desc.widget_pinned", "desc.widget_unpinned"),
            ("protected", "desc.widget_protected", "desc.widget_unprotected"),
            ("enabled", "desc.widget_enabled", "desc.widget_disabled"),
            ("login_only", "desc.widget_login_only_on", "desc.widget_login_only_off"),
        ],
        Some(("desc.widget_tag_added", "desc.widget_tag_removed")),
        out,
    );
    // A widget drag-reorder changes the list order (and each
    // moved widget's `order` field reads as an edit above);
    // when ONLY the order moved, say so plainly instead.
    describe_list_order(before, after, "widgets", "widgets", "desc.widgets_reordered", out);
}

fn describe_copypasta(before: &Value, after: &Value, out: &mut Vec<String>) {
    diff_simple(
        before, after, "copypasta", "items", "desc.copypasta_added", "desc.copypasta_deleted", "desc.copypasta_edited",
        &[("favorite", "desc.copypasta_favorite", "desc.copypasta_unfavorite"), ("protected", "desc.copypasta_protected", "desc.copypasta_unprotected")],
        None,
        out,
    );
}

/// "Reordered …" for an id-keyed list whose id SEQUENCE
/// changed while the id set stayed the same.
fn describe_list_order(before: &Value, after: &Value, section: &str, key: &str, sentence_key: &str, out: &mut Vec<String>) {
    let ids = |d: &Value| -> Vec<String> {
        d.get(section)
            .and_then(|s| s.get(key))
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(|c| c.get("id")?.as_str().map(str::to_string)).collect())
            .unwrap_or_default()
    };
    let (b, a) = (ids(before), ids(after));
    if b == a || b.len() != a.len() {
        return;
    }
    let mut bs = b.clone();
    let mut as_ = a.clone();
    bs.sort();
    as_.sort();
    if bs == as_ {
        out.push(crate::i18n::t(sentence_key));
    }
}

fn describe_remoteshell(before: &Value, after: &Value, out: &mut Vec<String>) {
    diff_simple(before, after, "remoteshell", "hosts", "desc.rs_host_added", "desc.rs_host_deleted", "desc.rs_host_edited", &[], None, out);
    diff_simple(before, after, "remoteshell", "host_groups", "desc.rs_group_added", "desc.rs_group_deleted", "desc.rs_group_edited", &[], None, out);
    diff_simple(before, after, "remoteshell", "saved_commands", "desc.rs_command_added", "desc.rs_command_deleted", "desc.rs_command_edited", &[], None, out);
    // v0.0.50 (item 1): a drag-reorder changes no record, so the
    // id-keyed diff above is blind to it — name the move
    // explicitly ("Moved the RemoteShell command 'X' above
    // 'Y'"), the way tree drags are described.
    describe_command_order(before, after, out);
    // v0.0.47: the run timeout is a scalar, not a list item, so
    // diff_simple cannot see it — name the change (and both
    // values) explicitly. A missing key reads as the historical
    // default 15 (the v28 migration's value), so a pre-v28
    // snapshot diffed against a v28 one stays silent unless the
    // user actually changed the setting.
    let b = before.get("remoteshell").and_then(|r| r.get("timeout_sec")).and_then(Value::as_u64).unwrap_or(15);
    let a = after.get("remoteshell").and_then(|r| r.get("timeout_sec")).and_then(Value::as_u64).unwrap_or(15);
    if b != a {
        out.push(crate::i18n::tf("desc.rs_timeout_changed", &[("from", &b.to_string()), ("to", &a.to_string())]));
    }
}

/// v0.0.50 (item 1): name a saved-command drag-reorder. The
/// moved command is the one whose removal makes the before and
/// after id sequences identical (a single drag moves exactly
/// one item); it lands "above" whatever now follows it, or at
/// the bottom. Anything more complex (several items shuffled —
/// only a hand-edited file or a restore can do that) falls back
/// to a plain "reordered" line. Silent when the id SET changed:
/// adds/deletes are diff_simple's story, and a create inserting
/// at the top must not also read as a move.
fn describe_command_order(before: &Value, after: &Value, out: &mut Vec<String>) {
    let ids = |d: &Value| -> Vec<String> {
        d.get("remoteshell")
            .and_then(|r| r.get("saved_commands"))
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(|c| c.get("id")?.as_str().map(str::to_string)).collect())
            .unwrap_or_default()
    };
    let (b, a) = (ids(before), ids(after));
    if b == a || b.len() != a.len() {
        return;
    }
    let mut bs = b.clone();
    let mut as_ = a.clone();
    bs.sort();
    as_.sort();
    if bs != as_ {
        return;
    }
    let without = |seq: &[String], id: &str| -> Vec<String> { seq.iter().filter(|x| x.as_str() != id).cloned().collect() };
    let mut moved: Vec<&String> = a.iter().filter(|id| without(&b, id) == without(&a, id)).collect();
    // v0.0.51: a two-item swap matches both items; the
    // dragged one moved up.
    if moved.len() > 1 {
        let up: Vec<&String> = moved
            .iter()
            .filter(|id| {
                let (bp, ap) = (b.iter().position(|x| x.as_str() == id.as_str()).unwrap_or(0), a.iter().position(|x| x.as_str() == id.as_str()).unwrap_or(0));
                ap < bp
            })
            .cloned()
            .collect();
        if up.len() == 1 {
            moved = up;
        }
    }
    let label_of = |id: &str| -> String {
        after
            .get("remoteshell")
            .and_then(|r| r.get("saved_commands"))
            .and_then(Value::as_array)
            .and_then(|arr| arr.iter().find(|c| c.get("id").and_then(Value::as_str) == Some(id)))
            .map(title_of)
            .unwrap_or_default()
    };
    if moved.len() == 1 {
        let id = moved[0];
        let pos = a.iter().position(|x| x == id).unwrap_or(0);
        match a.get(pos + 1) {
            Some(above_id) => out.push(crate::i18n::tf("desc.rs_command_moved_above", &[("title", &label_of(id)), ("above", &label_of(above_id))])),
            None => out.push(crate::i18n::tf("desc.rs_command_moved_bottom", &[("title", &label_of(id))])),
        }
    } else {
        out.push(crate::i18n::t("desc.rs_commands_reordered"));
    }
}

fn describe_users(before: &Value, after: &Value, out: &mut Vec<String>) {
    let names = |d: &Value| -> HashMap<String, Value> {
        d.get("users")
            .and_then(|u| u.get("users"))
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|u| Some((u.get("username")?.as_str()?.to_string(), u.clone())))
                    .collect()
            })
            .unwrap_or_default()
    };
    let (b, a) = (names(before), names(after));
    for (name, u) in &a {
        match b.get(name) {
            None => out.push(crate::i18n::tf("desc.user_added", &[("name", name)])),
            Some(old) if old != u => {
                // v0.0.51 (item 2): name WHICH user field
                // changed — a password change must never read
                // as a vague edit (and the password itself is
                // never printed).
                let mut spoke = false;
                let (orole, nrole) = (
                    old.get("role").and_then(Value::as_str).unwrap_or(""),
                    u.get("role").and_then(Value::as_str).unwrap_or(""),
                );
                if orole != nrole {
                    out.push(crate::i18n::tf("desc.user_role_changed", &[("name", name), ("from", orole), ("to", nrole)]));
                    spoke = true;
                }
                // v0.0.74: group is the live ACL field (role is
                // kept in sync with it), so name it directly —
                // in a sync conflict "sas: none -> power" is
                // the change an admin is choosing between.
                let (ogroup, ngroup) = (
                    old.get("group").and_then(Value::as_str).unwrap_or(""),
                    u.get("group").and_then(Value::as_str).unwrap_or(""),
                );
                if ogroup != ngroup && !ngroup.is_empty() {
                    out.push(crate::i18n::tf("desc.user_group_changed", &[("name", name), ("from", ogroup), ("to", ngroup)]));
                    spoke = true;
                }
                if old.get("password") != u.get("password") {
                    out.push(crate::i18n::tf("desc.user_password_changed", &[("name", name)]));
                    spoke = true;
                }
                if !spoke {
                    out.push(crate::i18n::tf("desc.user_edited", &[("name", name)]));
                }
            }
            _ => {}
        }
    }
    for name in b.keys() {
        if !a.contains_key(name) {
            out.push(crate::i18n::tf("desc.user_deleted", &[("name", name)]));
        }
    }
}

/// v0.0.51 (item 2): domain (Windows auto-login) users — this
/// section had no describer at all, so every domain-user edit
/// fell back to the generic line.
fn describe_domain_users(before: &Value, after: &Value, out: &mut Vec<String>) {
    let names = |d: &Value| -> HashMap<String, Value> {
        d.get("domain_users")
            .and_then(|u| u.get("domain_users"))
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|u| Some((u.get("username")?.as_str()?.to_string(), u.clone())))
                    .collect()
            })
            .unwrap_or_default()
    };
    let (b, a) = (names(before), names(after));
    for (name, u) in &a {
        match b.get(name) {
            None => out.push(crate::i18n::tf("desc.domain_user_added", &[("name", name)])),
            Some(old) if old != u => {
                let (od, nd) = (
                    old.get("disabled").and_then(Value::as_bool).unwrap_or(false),
                    u.get("disabled").and_then(Value::as_bool).unwrap_or(false),
                );
                if od != nd {
                    out.push(crate::i18n::tf(if nd { "desc.domain_user_disabled" } else { "desc.domain_user_enabled" }, &[("name", name)]));
                } else {
                    out.push(crate::i18n::tf("desc.domain_user_edited", &[("name", name)]));
                }
            }
            _ => {}
        }
    }
    for name in b.keys() {
        if !a.contains_key(name) {
            out.push(crate::i18n::tf("desc.domain_user_deleted", &[("name", name)]));
        }
    }
}

/// v0.0.51 (item 2): the Active Directory settings section —
/// also previously undescribed. The service password is never
/// printed; only the fact that the connection settings changed.
fn describe_ad(before: &Value, after: &Value, out: &mut Vec<String>) {
    let (Some(b), Some(a)) = (before.get("ad"), after.get("ad")) else { return };
    if b == a {
        return;
    }
    let flag = |d: &Value, k: &str| d.get(k).and_then(Value::as_bool).unwrap_or(false);
    if flag(b, "ad_tools_enabled") != flag(a, "ad_tools_enabled") {
        out.push(crate::i18n::t(if flag(a, "ad_tools_enabled") { "desc.ad_tools_on" } else { "desc.ad_tools_off" }));
    }
    if flag(b, "cleaner_enabled") != flag(a, "cleaner_enabled") {
        out.push(crate::i18n::t(if flag(a, "cleaner_enabled") { "desc.ad_cleaner_on" } else { "desc.ad_cleaner_off" }));
    }
    let strip = |d: &Value| -> Value {
        let mut v = d.clone();
        if let Some(o) = v.as_object_mut() {
            o.remove("ad_tools_enabled");
            o.remove("cleaner_enabled");
            o.remove("schema_version");
        }
        v
    };
    if strip(b) != strip(a) {
        out.push(crate::i18n::t("desc.ad_settings_changed"));
    }
}

/// v0.0.51 (item 2): Pages & sections used to produce one
/// generic line for every change. Now each app names its own
/// change: which visibility boxes flipped, a rename, or the
/// order.
fn describe_apps(before: &Value, after: &Value, out: &mut Vec<String>) {
    let (Some(b), Some(a)) = (before.get("apps"), after.get("apps")) else { return };
    if b == a {
        return;
    }
    let by_app_id = |v: &Value| -> HashMap<String, Value> {
        v.as_array()
            .map(|arr| arr.iter().filter_map(|it| Some((it.get("id")?.as_str()?.to_string(), it.clone()))).collect())
            .unwrap_or_default()
    };
    let (bm, am) = (by_app_id(b), by_app_id(a));
    let mut spoke = false;
    let mut order_changed = false;
    for (id, app) in &am {
        let name = app.get("name").and_then(Value::as_str).unwrap_or(id);
        match bm.get(id) {
            None => {
                out.push(crate::i18n::tf("desc.app_added", &[("name", name)]));
                spoke = true;
            }
            Some(old) => {
                let old_name = old.get("name").and_then(Value::as_str).unwrap_or(id);
                if old_name != name {
                    out.push(crate::i18n::tf("desc.app_renamed", &[("old", old_name), ("new", name)]));
                    spoke = true;
                }
                let slots: [(&str, &str); 4] = [
                    ("homepage_anon", "desc.app_slot_homepage_anon"),
                    ("homepage_user", "desc.app_slot_homepage_user"),
                    ("navbar_anon", "desc.app_slot_navbar_anon"),
                    ("navbar_logged_in", "desc.app_slot_navbar_user"),
                ];
                let mut items: Vec<String> = vec![];
                for (slot, label_key) in slots {
                    let (ov, nv) = (
                        old.get("visibility").and_then(|v| v.get(slot)).and_then(Value::as_bool).unwrap_or(true),
                        app.get("visibility").and_then(|v| v.get(slot)).and_then(Value::as_bool).unwrap_or(true),
                    );
                    if ov != nv {
                        items.push(crate::i18n::tf(
                            "desc.app_vis_item",
                            &[("slot", &crate::i18n::t(label_key)), ("state", &crate::i18n::t(if nv { "desc.value_on" } else { "desc.value_off" }))],
                        ));
                    }
                }
                if !items.is_empty() {
                    out.push(crate::i18n::tf("desc.app_visibility", &[("name", name), ("items", &items.join(&crate::i18n::t("desc.list_separator")))]));
                    spoke = true;
                }
                if old.get("order") != app.get("order") {
                    order_changed = true;
                }
            }
        }
    }
    for (id, app) in &bm {
        if !am.contains_key(id) {
            out.push(crate::i18n::tf("desc.app_removed", &[("name", app.get("name").and_then(Value::as_str).unwrap_or(id))]));
            spoke = true;
        }
    }
    if order_changed {
        out.push(crate::i18n::t("desc.apps_reordered"));
        spoke = true;
    }
    if !spoke {
        out.push(crate::i18n::t("desc.apps_changed"));
    }
}

fn describe_tags(before: &Value, after: &Value, info: &TagAnalysis, out: &mut Vec<String>) {
    let set = |d: &Value| -> HashMap<String, String> {
        d.get("tags")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|t| t.as_str())
                    .map(|t| (t.trim().trim_start_matches('#').to_lowercase(), t.trim().trim_start_matches('#').to_string()))
                    .collect()
            })
            .unwrap_or_default()
    };
    let (b, a) = (set(before), set(after));
    for (k, t) in &a {
        if !b.contains_key(k) && !info.skip_list_added.contains(k) {
            out.push(crate::i18n::tf("desc.tag_added", &[("tag", t)]));
        }
    }
    for (k, t) in &b {
        if !a.contains_key(k) && !info.skip_list_removed.contains(k) {
            out.push(crate::i18n::tf("desc.tag_removed", &[("tag", t)]));
        }
    }
}

// ---------------------------------------------------------------------------
// Kanban (boards -> columns -> cards)
// ---------------------------------------------------------------------------

fn describe_kanban(before: &Value, after: &Value, out: &mut Vec<String>) {
    let boards = |d: &Value| -> Vec<Value> {
        d.get("kanban")
            .and_then(|k| k.get("boards"))
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default()
    };
    let (bb, ba) = (boards(before), boards(after));
    let board_by_id = |bs: &Vec<Value>| -> HashMap<String, Value> {
        bs.iter()
            .filter_map(|b| Some((b.get("id")?.as_str()?.to_string(), b.clone())))
            .collect()
    };
    let (bm, am) = (board_by_id(&bb), board_by_id(&ba));
    // v0.0.51 (item 2): a board drag-reorder changes only the
    // board sequence.
    {
        let b_ids: Vec<&str> = bb.iter().filter_map(|b| b.get("id")?.as_str()).collect();
        let a_ids: Vec<&str> = ba.iter().filter_map(|b| b.get("id")?.as_str()).collect();
        if b_ids != a_ids && b_ids.len() == a_ids.len() {
            let mut bs = b_ids.clone();
            let mut as_ = a_ids.clone();
            bs.sort();
            as_.sort();
            if bs == as_ {
                out.push(crate::i18n::t("desc.kanban_boards_reordered"));
            }
        }
    }
    // A signature of a board's content, to recognise a clone.
    let signature = |b: &Value| -> Vec<String> {
        let mut titles = vec![];
        if let Some(cols) = b.get("columns").and_then(Value::as_array) {
            for c in cols {
                titles.push(format!("col:{}", title_of(c)));
                if let Some(cards) = c.get("cards").and_then(Value::as_array) {
                    for card in cards {
                        titles.push(format!("card:{}", title_of(card)));
                    }
                }
            }
        }
        titles.sort();
        titles
    };
    for (id, board) in &am {
        match bm.get(id) {
            None => {
                let sig = signature(board);
                let src = bm
                    .values()
                    .find(|b| !sig.is_empty() && signature(b) == sig)
                    .map(|b| title_of(b));
                match src {
                    Some(src) => out.push(crate::i18n::tf("desc.kanban_board_cloned", &[("src", &src), ("new", &title_of(board))])),
                    None => out.push(crate::i18n::tf("desc.kanban_board_created", &[("title", &title_of(board))])),
                }
            }
            Some(old) => {
                if title_of(old) != title_of(board) {
                    out.push(crate::i18n::tf("desc.kanban_board_renamed", &[("old", &title_of(old)), ("new", &title_of(board))]));
                }
                // Columns + cards inside this board.
                let wrap = |b: &Value| -> Value {
                    let mut flat = serde_json::json!({ "columns": [], "cards": [] });
                    if let Some(cols) = b.get("columns").and_then(Value::as_array) {
                        flat["columns"] = Value::Array(cols.clone());
                        let mut cards = vec![];
                        for c in cols {
                            if let Some(cs) = c.get("cards").and_then(Value::as_array) {
                                for card in cs {
                                    let mut card = card.clone();
                                    if let Some(o) = card.as_object_mut() {
                                        o.insert(
                                            "__col".to_string(),
                                            Value::String(title_of(c)),
                                        );
                                    }
                                    cards.push(card);
                                }
                            }
                        }
                        flat["cards"] = Value::Array(cards);
                    }
                    flat
                };
                let (wb, wa) = (wrap(old), wrap(board));
                let bname = title_of(board);
                let (cb, ca) = (by_id(&wb, "columns"), by_id(&wa, "columns"));
                // v0.0.51 (item 2): column / card reorders change
                // only sequences — name them.
                let seq = |w: &Value, key: &str| -> Vec<String> {
                    w.get(key)
                        .and_then(Value::as_array)
                        .map(|arr| arr.iter().filter_map(|c| c.get("id")?.as_str().map(str::to_string)).collect())
                        .unwrap_or_default()
                };
                let same_set = |x: &[String], y: &[String]| -> bool {
                    if x.len() != y.len() {
                        return false;
                    }
                    let mut xs = x.to_vec();
                    let mut ys = y.to_vec();
                    xs.sort();
                    ys.sort();
                    xs == ys
                };
                let (bcols, acols) = (seq(&wb, "columns"), seq(&wa, "columns"));
                if bcols != acols && same_set(&bcols, &acols) {
                    out.push(crate::i18n::tf("desc.kanban_columns_reordered", &[("board", &bname)]));
                }
                // Card order within each column (cards that stayed).
                let col_cards = |board: &Value| -> HashMap<String, Vec<String>> {
                    let mut m: HashMap<String, Vec<String>> = HashMap::new();
                    if let Some(cols) = board.get("columns").and_then(Value::as_array) {
                        for c in cols {
                            let title = title_of(c);
                            let ids: Vec<String> = c
                                .get("cards")
                                .and_then(Value::as_array)
                                .map(|arr| arr.iter().filter_map(|k| k.get("id")?.as_str().map(str::to_string)).collect())
                                .unwrap_or_default();
                            m.insert(title, ids);
                        }
                    }
                    m
                };
                let (bcc, acc) = (col_cards(old), col_cards(board));
                for (col, a_ids) in &acc {
                    if let Some(b_ids) = bcc.get(col) {
                        if b_ids != a_ids && same_set(b_ids, a_ids) {
                            out.push(crate::i18n::tf("desc.kanban_cards_reordered", &[("col", col), ("board", &bname)]));
                        }
                    }
                }
                for (cid, col) in &ca {
                    match cb.get(cid) {
                        None => out.push(crate::i18n::tf("desc.kanban_column_added", &[("title", &title_of(col)), ("board", &bname)])),
                        Some(oc) if title_of(oc) != title_of(col) => out.push(crate::i18n::tf("desc.kanban_column_renamed", &[("old", &title_of(oc)), ("new", &title_of(col)), ("board", &bname)])),
                        _ => {}
                    }
                }
                for (cid, col) in &cb {
                    if !ca.contains_key(cid) {
                        out.push(crate::i18n::tf("desc.kanban_column_deleted", &[("title", &title_of(col)), ("board", &bname)]));
                    }
                }
                let (kb, ka) = (by_id(&wb, "cards"), by_id(&wa, "cards"));
                for (cid, card) in &ka {
                    match kb.get(cid) {
                        None => out.push(crate::i18n::tf("desc.kanban_card_added", &[("title", &title_of(card)), ("board", &bname)])),
                        Some(oc) => {
                            let oc_col = oc.get("__col").and_then(Value::as_str).unwrap_or("");
                            let nc_col = card.get("__col").and_then(Value::as_str).unwrap_or("");
                            if oc_col != nc_col {
                                out.push(crate::i18n::tf("desc.kanban_card_dragged", &[("title", &title_of(card)), ("from", oc_col), ("to", nc_col), ("board", &bname)]));
                            } else if oc != card {
                                // v0.0.51 (item 2): colour and tag
                                // changes name themselves.
                                let mut spoke = false;
                                if oc.get("color") != card.get("color") {
                                    out.push(crate::i18n::tf("desc.kanban_card_color", &[("title", &title_of(card)), ("board", &bname)]));
                                    spoke = true;
                                }
                                let (bt, at) = (tag_keys_of(oc), tag_keys_of(card));
                                for k in at.difference(&bt) {
                                    out.push(crate::i18n::tf("desc.kanban_card_tag_added", &[("tag", &tag_spelling(card, k)), ("title", &title_of(card)), ("board", &bname)]));
                                    spoke = true;
                                }
                                for k in bt.difference(&at) {
                                    out.push(crate::i18n::tf("desc.kanban_card_tag_removed", &[("tag", &tag_spelling(oc, k)), ("title", &title_of(card)), ("board", &bname)]));
                                    spoke = true;
                                }
                                let strip = |v: &Value| -> Value {
                                    let mut v = v.clone();
                                    if let Some(o) = v.as_object_mut() {
                                        o.remove("color");
                                        o.remove("tags");
                                        o.remove("__col");
                                    }
                                    v
                                };
                                if strip(oc) != strip(card) || !spoke {
                                    out.push(crate::i18n::tf("desc.kanban_card_edited", &[("title", &title_of(card)), ("board", &bname)]));
                                }
                            }
                        }
                    }
                }
                for (cid, card) in &kb {
                    if !ka.contains_key(cid) {
                        out.push(crate::i18n::tf("desc.kanban_card_deleted", &[("title", &title_of(card)), ("board", &bname)]));
                    }
                }
            }
        }
    }
    for (id, board) in &bm {
        if !am.contains_key(id) {
            out.push(crate::i18n::tf("desc.kanban_board_deleted", &[("title", &title_of(board))]));
        }
    }
}

// ---------------------------------------------------------------------------
// Site settings + DNS/DHCP
// ---------------------------------------------------------------------------

fn describe_site(before: &Value, after: &Value, out: &mut Vec<String>) {
    let (Some(b), Some(a)) = (before.get("site"), after.get("site")) else { return };
    if b == a {
        return;
    }
    // Friendly names for the settings a beginner admin meets.
    // v0.0.51 (item 2): every SiteConfig field is named now —
    // the list used to cover seven fields (and one of them,
    // "theme", was not a real field at all: the stored key is
    // `default_theme`, so a theme-default change never named
    // itself). Panels and shortcuts are described separately
    // below; anything still unnamed falls to the generic line.
    let friendly: &[(&str, &str)] = &[
        ("site_title", "desc.site_label_site_title"),
        ("navbar_position", "desc.site_label_navbar_position"),
        ("navbar_position_user", "desc.site_label_navbar_position_user"),
        ("default_theme", "desc.site_label_default_theme"),
        ("search_placeholder", "desc.site_label_search_placeholder"),
        ("search_history_limit", "desc.site_label_search_history_limit"),
        ("allow_saved_theme", "desc.site_label_allow_saved_theme"),
        ("search_match_label", "desc.site_label_search_match_label"),
        ("search_match_url", "desc.site_label_search_match_url"),
        ("search_match_tags", "desc.site_label_search_match_tags"),
        ("flyout_close_delay_ms", "desc.site_label_flyout_close_delay"),
        ("search_scope_anon", "desc.site_label_search_scope_anon"),
        ("search_scope_user", "desc.site_label_search_scope_user"),
        ("autosort", "desc.site_label_autosort"),
        ("autosort_navbar", "desc.site_label_autosort_navbar"),
        ("canonical_host", "desc.site_label_canonical_host"),
        ("buttonboard_open_full_default", "desc.site_label_buttonboard_open_full"),
        ("search_scope_toggle", "desc.site_label_search_scope_toggle"),
        ("show_search_scope_label", "desc.site_label_show_search_scope_label"),
        ("favicon_url", "desc.site_label_favicon"),
    ];
    let (Some(bo), Some(ao)) = (b.as_object(), a.as_object()) else {
        out.push(crate::i18n::t("desc.site_changed"));
        return;
    };
    let mut named: Vec<String> = vec![];
    let mut other = 0usize;
    for (k, v) in ao {
        if bo.get(k) != Some(v) {
            match friendly.iter().find(|(key, _)| key == &k.as_str()) {
                Some((_, label_key)) => named.push(crate::i18n::tf("desc.site_setting_item", &[("label", &crate::i18n::t(label_key)), ("value", &value_short(v))])),
                None => {
                    if k != "panels" && k != "shortcuts" {
                        other += 1;
                    }
                }
            }
        }
    }
    for k in bo.keys() {
        if !ao.contains_key(k) && k != "panels" && k != "shortcuts" {
            other += 1;
        }
    }
    if !named.is_empty() {
        out.push(crate::i18n::tf("desc.site_changed_named", &[("items", &named.join(&crate::i18n::t("desc.list_separator")))]));
    }
    // Home-page sections (panels): on/off + renames by panel id.
    if bo.get("panels") != ao.get("panels") {
        let panels = |d: &Value| -> HashMap<String, Value> {
            d.get("panels")
                .and_then(Value::as_array)
                .map(|arr| arr.iter().filter_map(|p| Some((p.get("id")?.as_str()?.to_string(), p.clone()))).collect())
                .unwrap_or_default()
        };
        let (bp, ap) = (panels(b), panels(a));
        let mut spoke = false;
        for (id, p) in &ap {
            let name = p.get("title").and_then(Value::as_str).filter(|s| !s.is_empty()).unwrap_or(id);
            match bp.get(id) {
                None => {
                    out.push(crate::i18n::tf("desc.panel_enabled", &[("name", name)]));
                    spoke = true;
                }
                Some(old) => {
                    let old_name = old.get("title").and_then(Value::as_str).filter(|s| !s.is_empty()).unwrap_or(id);
                    if old_name != name {
                        out.push(crate::i18n::tf("desc.panel_renamed", &[("old", old_name), ("new", name)]));
                        spoke = true;
                    }
                    let (oe, ne) = (
                        old.get("enabled").and_then(Value::as_bool).unwrap_or(true),
                        p.get("enabled").and_then(Value::as_bool).unwrap_or(true),
                    );
                    if oe != ne {
                        out.push(crate::i18n::tf(if ne { "desc.panel_enabled" } else { "desc.panel_disabled" }, &[("name", name)]));
                        spoke = true;
                    }
                }
            }
        }
        if !spoke {
            out.push(crate::i18n::t("desc.site_panels_changed"));
        }
    }
    if bo.get("shortcuts") != ao.get("shortcuts") {
        out.push(crate::i18n::t("desc.site_shortcuts_changed"));
    }
    if other > 0 {
        out.push(crate::i18n::t("desc.site_changed"));
    }
}

/// v0.0.51 (item 2): per-user preferences. A first sign-in
/// creates the prefs record (prefs::ensure_prefs) — that used
/// to land in History as the generic "Changed the data…"
/// line. Now it, and every prefs edit, names itself.
fn describe_prefs(before: &Value, after: &Value, out: &mut Vec<String>) {
    let prefs = |d: &Value| -> HashMap<String, Value> {
        d.get("user_prefs")
            .and_then(|p| p.get("prefs"))
            .and_then(Value::as_array)
            .map(|arr| arr.iter().filter_map(|p| Some((p.get("username")?.as_str()?.to_string(), p.clone()))).collect())
            .unwrap_or_default()
    };
    let (b, a) = (prefs(before), prefs(after));
    for (name, p) in &a {
        match b.get(name) {
            None => out.push(crate::i18n::tf("desc.prefs_created", &[("name", name)])),
            Some(old) if old != p => {
                let mut spoke = false;
                if old.get("theme") != p.get("theme") {
                    match p.get("theme").and_then(Value::as_str) {
                        Some(v) => out.push(crate::i18n::tf("desc.prefs_theme", &[("name", name), ("value", v)])),
                        None => out.push(crate::i18n::tf("desc.prefs_theme_os", &[("name", name)])),
                    }
                    spoke = true;
                }
                if old.get("panel_order") != p.get("panel_order") {
                    out.push(crate::i18n::tf("desc.prefs_panels", &[("name", name)]));
                    spoke = true;
                }
                let strip = |v: &Value| -> Value {
                    let mut v = v.clone();
                    if let Some(o) = v.as_object_mut() {
                        o.remove("theme");
                        o.remove("panel_order");
                    }
                    v
                };
                if strip(old) != strip(p) {
                    out.push(crate::i18n::tf("desc.prefs_board", &[("name", name)]));
                    spoke = true;
                }
                if !spoke {
                    out.push(crate::i18n::tf("desc.prefs_changed", &[("name", name)]));
                }
            }
            _ => {}
        }
    }
}

fn value_short(v: &Value) -> String {
    match v {
        Value::String(s) => {
            let s: String = s.chars().take(40).collect();
            s
        }
        Value::Bool(b) => if *b { crate::i18n::t("desc.value_on") } else { crate::i18n::t("desc.value_off") },
        Value::Number(n) => n.to_string(),
        _ => "…".to_string(),
    }
}

fn describe_dnsdhcp(before: &Value, after: &Value, out: &mut Vec<String>) {
    let (Some(b), Some(a)) = (before.get("dns_dhcp"), after.get("dns_dhcp")) else { return };
    if b == a {
        return;
    }
    let runs = |d: &Value| -> usize {
        d.get("runs").and_then(Value::as_array).map(|r| r.len()).unwrap_or(0)
    };
    let mut spoke = false;
    // v0.0.51 (item 2): the run count reads the dns_dhcp
    // SECTION (b/a), not the whole data value — the old code
    // passed `before`/`after`, whose top level has no "runs"
    // key, so the "Ran the cleaner" sentence never fired.
    if runs(a) > runs(b) {
        out.push(crate::i18n::t("desc.dnsdhcp_ran"));
        spoke = true;
    }
    // v0.0.51 (item 2): config edits name themselves too —
    // the on/off switch, the active site, and site records.
    let (be, ae) = (
        b.get("enabled").and_then(Value::as_bool).unwrap_or(true),
        a.get("enabled").and_then(Value::as_bool).unwrap_or(true),
    );
    if be != ae {
        out.push(crate::i18n::t(if ae { "desc.dnsdhcp_enabled_on" } else { "desc.dnsdhcp_enabled_off" }));
        spoke = true;
    }
    let sites = |d: &Value| -> HashMap<String, Value> {
        d.get("sites")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|s| {
                        let key = s.get("key").and_then(Value::as_str).or_else(|| s.get("name").and_then(Value::as_str))?.to_string();
                        Some((key, s.clone()))
                    })
                    .collect()
            })
            .unwrap_or_default()
    };
    let (bs, as_) = (sites(b), sites(a));
    let site_name = |s: &Value, key: &str| -> String {
        s.get("name").and_then(Value::as_str).filter(|n| !n.is_empty()).unwrap_or(key).to_string()
    };
    for (key, s) in &as_ {
        match bs.get(key) {
            None => {
                out.push(crate::i18n::tf("desc.dnsdhcp_site_added", &[("name", &site_name(s, key))]));
                spoke = true;
            }
            Some(old) if old != s => {
                out.push(crate::i18n::tf("desc.dnsdhcp_site_changed", &[("name", &site_name(s, key))]));
                spoke = true;
            }
            _ => {}
        }
    }
    for (key, s) in &bs {
        if !as_.contains_key(key) {
            out.push(crate::i18n::tf("desc.dnsdhcp_site_removed", &[("name", &site_name(s, key))]));
            spoke = true;
        }
    }
    if b.get("active_site") != a.get("active_site") {
        let key = a.get("active_site").and_then(Value::as_str).unwrap_or("");
        let name = as_.get(key).map(|s| site_name(s, key)).unwrap_or_else(|| key.to_string());
        out.push(crate::i18n::tf("desc.dnsdhcp_active_site", &[("name", &name)]));
        spoke = true;
    }
    if !spoke {
        out.push(crate::i18n::t("desc.dnsdhcp_changed"));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn data(tree_nodes: Value) -> Value {
        json!({
            "tree": {"nodes": tree_nodes, "trees": [
                {"id": "bookmarks", "name": "Bookmarks", "builtin": true},
                {"id": "admin", "name": "Administrative", "builtin": true}
            ]},
            "admin_tree": {"nodes": []},
            "admin_bookmarks": {"lists": []},
            "posts": {"posts": []},
            "widgets": {"widgets": []},
            "kanban": {"boards": []},
            "copypasta": {"items": []},
            "remoteshell": {"hosts": [], "host_groups": [], "saved_commands": []},
            "users": {"users": []},
            "apps": [],
            "tags": [],
            "site": {},
            "dns_dhcp": {}
        })
    }

    #[test]
    fn describes_expand_by_default_change() {
        // v0.0.56 (item 10): ticking a tree's expand-by-default
        // box names the tree and the direction — before this it
        // read as the generic "Changed the data (see the diff
        // below for details)."
        let before = data(json!([]));
        let mut after = data(json!([]));
        after["tree"]["trees"][0]["expand_by_default"] = json!(true);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Set the tree “Bookmarks” to expand by default"), "{d}");
        let mut before2 = data(json!([]));
        before2["tree"]["trees"][1]["expand_by_default"] = json!(true);
        let after2 = data(json!([]));
        let d2 = describe_change(&before2, &after2).unwrap();
        assert!(d2.contains("Stopped expanding the tree “Administrative” by default"), "{d2}");
        // My Bookmarks: the same sentence for the default list.
        let mut before3 = data(json!([]));
        before3["admin_bookmarks"]["lists"] = json!([{ "id": "default", "username": "admin", "name": "My Bookmarks", "nodes": [], "expand_by_default": false }]);
        let mut after3 = data(json!([]));
        after3["admin_bookmarks"]["lists"] = json!([{ "id": "default", "username": "admin", "name": "My Bookmarks", "nodes": [], "expand_by_default": true }]);
        let d3 = describe_change(&before3, &after3).unwrap();
        assert!(d3.contains("Set your My Bookmarks list to expand by default"), "{d3}");
    }

    #[test]
    fn describes_remoteshell_timeout_change() {
        // v0.0.47: the run timeout names itself (and both
        // values) in plain language; a missing key on either
        // side reads as the historical default 15, so a bare
        // v27 -> v28 migration diff stays silent.
        let mut before = data(json!([]));
        let mut after = data(json!([]));
        after["remoteshell"]["timeout_sec"] = json!(600);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Changed the RemoteShell run timeout from 15 to 600 seconds."), "{d}");
        before["remoteshell"]["timeout_sec"] = json!(600);
        after["remoteshell"]["timeout_sec"] = json!(2);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Changed the RemoteShell run timeout from 600 to 2 seconds."), "{d}");
        assert!(describe_change(&before, &before).is_none(), "unchanged timeout stays silent");
    }

    #[test]
    fn describes_saved_command_reorder() {
        // v0.0.50 (item 1): a drag-reorder changes no record, so
        // the id-keyed diff alone would leave the History row
        // description-less. The moved command is named, with
        // what it now sits above (or the bottom).
        let cmds = |order: &[&str]| -> Value {
            json!(order.iter().map(|id| json!({"id": id, "label": format!("cmd-{id}"), "method": "bash", "command": "true"})).collect::<Vec<_>>())
        };
        let mut before = data(json!([]));
        let mut after = data(json!([]));
        before["remoteshell"]["saved_commands"] = cmds(&["a", "b", "c"]);
        after["remoteshell"]["saved_commands"] = cmds(&["b", "c", "a"]);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Moved the RemoteShell command “cmd-a” to the bottom of the saved list."), "{d}");
        after["remoteshell"]["saved_commands"] = cmds(&["c", "a", "b"]);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Moved the RemoteShell command “cmd-c” above “cmd-a”."), "{d}");
        // A create inserting at the top is an ADD, never a move.
        after["remoteshell"]["saved_commands"] = cmds(&["z", "a", "b", "c"]);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Saved the RemoteShell command “cmd-z”."), "{d}");
        assert!(!d.contains("Moved"), "{d}");
    }

    #[test]
    fn describes_node_add_rename_move_delete() {
        let before = data(json!([
            {"id": "f1", "title": "Servers", "children": [{"id": "n1", "title": "NAS", "url": "https://nas/"}]},
            {"id": "n2", "title": "Old", "url": "https://old/"}
        ]));
        let after = data(json!([
            {"id": "f1", "title": "Servers", "children": []},
            {"id": "n1", "title": "NAS", "url": "https://nas/"},
            {"id": "n3", "title": "Fresh", "url": "https://fresh/"}
        ]));
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Dragged “NAS” to the top level of “Bookmarks”"), "{d}");
        assert!(d.contains("Added “Fresh” to “Bookmarks”"), "{d}");
        assert!(d.contains("Deleted “Old” from “Bookmarks”"), "{d}");
    }

    #[test]
    fn describes_tree_rename_and_delete() {
        let mut before = data(json!([]));
        before["tree"]["trees"].as_array_mut().unwrap().push(json!({"id": "c1", "name": "Trips", "builtin": false, "nodes": [{"id": "x", "title": "A"}]}));
        let mut after = data(json!([]));
        after["tree"]["trees"].as_array_mut().unwrap().push(json!({"id": "c2", "name": "Links", "builtin": false, "nodes": []}));
        // Rename bookmarks c1->gone, bookmarks renamed: simulate rename of built-in + delete of clone.
        after["tree"]["trees"][0]["name"] = json!("My Links");
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Renamed tree “Bookmarks” to “My Links”"), "{d}");
        assert!(d.contains("Deleted the tree “Trips” (1 item(s) in it)"), "{d}");
        assert!(d.contains("Cloned or created the tree “Links”"), "{d}");
    }

    #[test]
    fn describes_kanban_board_clone_and_card_move() {
        let mut before = data(json!([]));
        before["kanban"] = json!({"boards": [{"id": "b1", "title": "Main Board", "columns": [
            {"id": "c1", "title": "To do", "cards": [{"id": "k1", "title": "Task"}]},
            {"id": "c2", "title": "Done", "cards": []}
        ]}]});
        let mut after = before.clone();
        after["kanban"]["boards"].as_array_mut().unwrap().push(json!({"id": "b2", "title": "Main Board (copy)", "columns": [
            {"id": "c9", "title": "To do", "cards": [{"id": "k9", "title": "Task"}]},
            {"id": "c8", "title": "Done", "cards": []}
        ]}));
        // Move the card on the original board.
        after["kanban"]["boards"][0]["columns"][0]["cards"] = json!([]);
        after["kanban"]["boards"][0]["columns"][1]["cards"] = json!([{"id": "k1", "title": "Task"}]);
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Cloned the kanban board “Main Board” to “Main Board (copy)”"), "{d}");
        assert!(d.contains("Dragged the card “Task” from “To do” to “Done”"), "{d}");
    }

    #[test]
    fn describes_post_edit_and_site_setting() {
        let mut before = data(json!([]));
        before["posts"] = json!({"posts": [{"id": "p1", "title": "Hello", "content": "a"}]});
        before["site"] = json!({"site_title": "admindash4"});
        let mut after = before.clone();
        after["posts"]["posts"][0]["content"] = json!("b");
        after["site"]["site_title"] = json!("homelab");
        let d = describe_change(&before, &after).unwrap();
        assert!(d.contains("Edited the post “Hello”"), "{d}");
        assert!(d.contains("the site title to “homelab”"), "{d}");
    }

    /// v0.0.51 (item 2) — the regression guard Figa asked
    /// for: EVERY mutation kind the app can perform must
    /// produce a specific, non-generic History description in
    /// BOTH languages. Each case is a before/after pair for
    /// one mutation kind (the v0.0.40 mutation matrix, plus
    /// everything added since). Adding a mutation kind means
    /// adding a case here — a kind whose describer returns
    /// nothing (or only the generic line) fails this test.
    #[tokio::test]
    async fn every_mutation_kind_describes_in_en_and_ja() {
        let mut base = data(json!([
            {"id": "f1", "title": "Servers", "tags": ["rust"], "children": [{"id": "n1", "title": "NAS", "url": "https://nas/", "tags": ["rust", "docs"]}]},
            {"id": "n2", "title": "Old", "url": "https://old/", "tags": ["rust"]}
        ]));
        base["admin_tree"] = json!({"nodes": [{"id": "a1", "title": "PBS", "url": "https://pbs/", "tags": ["rust"]}]});
        base["posts"] = json!({"posts": [{"id": "p1", "title": "Hello", "html": "a", "pinned": false, "protected": false, "tags": []}]});
        base["widgets"] = json!({"widgets": [
            {"id": "w1", "title": "Clock", "pinned": false, "protected": false, "enabled": true, "login_only": false, "tags": []},
            {"id": "w2", "title": "News", "pinned": false, "protected": false, "enabled": true, "login_only": false, "tags": []}
        ]});
        base["copypasta"] = json!({"items": [{"id": "c1", "title": "Note", "favorite": false, "protected": false}]});
        base["kanban"] = json!({"boards": [
            {"id": "b1", "title": "Main Board", "columns": [
                {"id": "col1", "title": "To do", "cards": [{"id": "k1", "title": "Task", "color": "", "tags": []}, {"id": "k2", "title": "Second", "color": "", "tags": []}]},
                {"id": "col2", "title": "Done", "cards": []}
            ]},
            {"id": "b2", "title": "Side Board", "columns": [{"id": "col3", "title": "To do", "cards": []}]}
        ]});
        base["users"] = json!({"users": [{"username": "alice", "password": "pw1", "role": "user"}]});
        base["domain_users"] = json!({"domain_users": [{"username": "bob", "disabled": false}]});
        base["ad"] = json!({"domain": "corp.local", "username": "svc", "password": "x", "enabled": true, "cleaner_enabled": true, "ad_tools_enabled": false});
        base["apps"] = json!([
            {"id": "board", "name": "Message Board", "route": "/board", "visibility": {"homepage_anon": true, "homepage_user": true, "navbar_anon": true, "navbar_logged_in": true}, "order": 1},
            {"id": "kanban", "name": "Kanban", "route": "/kanban", "visibility": {"homepage_anon": false, "homepage_user": false, "navbar_anon": true, "navbar_logged_in": true}, "order": 2}
        ]);
        base["site"] = json!({"site_title": "admindash4", "default_theme": "system", "autosort": false, "panels": [{"id": "board", "enabled": true, "title": "Board"}], "shortcuts": []});
        base["user_prefs"] = json!({"prefs": [{"username": "alice", "theme": null, "board_single_line": true, "board_page_size": 10, "board_sort": "newest", "panel_order": []}]});
        base["dns_dhcp"] = json!({"enabled": true, "active_site": "hq", "sites": [{"key": "hq", "name": "HQ"}], "runs": []});
        base["tags"] = json!(["#rust"]);
        base["remoteshell"] = json!({"hosts": [{"id": "h1", "label": "nas"}], "host_groups": [{"id": "g1", "label": "Linux"}], "saved_commands": [{"id": "s1", "label": "uptime"}, {"id": "s2", "label": "df"}], "timeout_sec": 15});
        base["admin_bookmarks"] = json!({"lists": [{"id": "l1", "username": "alice", "name": "Trips", "nodes": [{"id": "m1", "title": "Flight", "url": "https://fly/"}]}]});

        let mut cases: Vec<(String, Value, Value, String)> = vec![];
        fn push_case(cases: &mut Vec<(String, Value, Value, String)>, base: &Value, name: &str, expect: &str, f: &dyn Fn(&mut Value)) {
            let mut after = base.clone();
            f(&mut after);
            cases.push((name.to_string(), base.clone(), after, expect.to_string()));
        }

        // Nodes + tags.
        push_case(&mut cases, &base, "node add", "Added “Fresh”", &|a| a["tree"]["nodes"].as_array_mut().unwrap().push(json!({"id": "n3", "title": "Fresh", "url": "https://f/"})));
        push_case(&mut cases, &base, "node rename", "Renamed “Old” to “New”", &|a| a["tree"]["nodes"][1]["title"] = json!("New"));
        push_case(&mut cases, &base, "node move under", "Dragged “Old” underneath “Servers”", &|a| {
            let n2 = a["tree"]["nodes"].as_array_mut().unwrap().remove(1);
            a["tree"]["nodes"][0]["children"].as_array_mut().unwrap().push(n2);
        });
        push_case(&mut cases, &base, "node delete", "Deleted “Old”", &|a| { a["tree"]["nodes"].as_array_mut().unwrap().remove(1); });
        push_case(&mut cases, &base, "node comment edit", "Edited “NAS”", &|a| a["tree"]["nodes"][0]["children"][0]["comments"] = json!("hi"));
        push_case(&mut cases, &base, "node reorder", "Moved “Old” above “Servers”", &|a| a["tree"]["nodes"].as_array_mut().unwrap().swap(0, 1));
        // v0.0.52 (item 6): the iframe toggle names itself,
        // in a site tree and in My Bookmarks (same diff_nodes).
        push_case(&mut cases, &base, "node iframe on", "Set “Old” to open in an iframe", &|a| a["tree"]["nodes"][1]["open_in_iframe"] = json!(true));
        push_case(&mut cases, &base, "my node iframe on", "Set “Flight” to open in an iframe", &|a| a["admin_bookmarks"]["lists"][0]["nodes"][0]["open_in_iframe"] = json!(true));
        {
            // The off direction needs the flag ON in "before".
            let mut before = base.clone();
            before["tree"]["nodes"][1]["open_in_iframe"] = json!(true);
            cases.push(("node iframe off".to_string(), before, base.clone(), "Set “Old” to open in a new tab".to_string()));
        }
        push_case(&mut cases, &base, "tag rename in tree", "Renamed the tag #rust to #rustlang in “Bookmarks” (3 item(s))", &|a| {
            a["tree"]["nodes"][0]["tags"] = json!(["rustlang"]);
            a["tree"]["nodes"][0]["children"][0]["tags"] = json!(["rustlang", "docs"]);
            a["tree"]["nodes"][1]["tags"] = json!(["rustlang"]);
            a["tags"] = json!(["#rustlang"]);
        });
        push_case(&mut cases, &base, "tag rename all trees", "Renamed the tag #rust to #rustlang across all trees (4 item(s))", &|a| {
            a["tree"]["nodes"][0]["tags"] = json!(["rustlang"]);
            a["tree"]["nodes"][0]["children"][0]["tags"] = json!(["rustlang", "docs"]);
            a["tree"]["nodes"][1]["tags"] = json!(["rustlang"]);
            a["admin_tree"]["nodes"][0]["tags"] = json!(["rustlang"]);
            a["tags"] = json!(["#rustlang"]);
        });
        push_case(&mut cases, &base, "tag delete all trees", "Removed the tag #rust from 4 item(s) across all trees", &|a| {
            a["tree"]["nodes"][0]["tags"] = json!([]);
            a["tree"]["nodes"][0]["children"][0]["tags"] = json!(["docs"]);
            a["tree"]["nodes"][1]["tags"] = json!([]);
            a["admin_tree"]["nodes"][0]["tags"] = json!([]);
            a["tags"] = json!([]);
        });
        push_case(&mut cases, &base, "tag delete in tree", "Removed the tag #rust from 3 item(s) in “Bookmarks”", &|a| {
            a["tree"]["nodes"][0]["tags"] = json!([]);
            a["tree"]["nodes"][0]["children"][0]["tags"] = json!(["docs"]);
            a["tree"]["nodes"][1]["tags"] = json!([]);
        });
        push_case(&mut cases, &base, "node tag add", "Added the tag #docs to “Old”", &|a| a["tree"]["nodes"][1]["tags"] = json!(["rust", "docs"]));
        push_case(&mut cases, &base, "site tag list add", "Added the tag #newtag to the site tag list", &|a| a["tags"] = json!(["#rust", "#newtag"]));
        push_case(&mut cases, &base, "site tag list remove", "Removed the tag #rust from the site tag list", &|a| a["tags"] = json!([]));
        // Trees + My Bookmarks.
        push_case(&mut cases, &base, "tree rename", "Renamed tree “Bookmarks” to “Links”", &|a| a["tree"]["trees"][0]["name"] = json!("Links"));
        push_case(&mut cases, &base, "tree create", "Cloned or created the tree “Trips”", &|a| a["tree"]["trees"].as_array_mut().unwrap().push(json!({"id": "c1", "name": "Trips", "builtin": false, "nodes": []})));
        push_case(&mut cases, &base, "trees reorder", "Reordered the trees", &|a| a["tree"]["trees"].as_array_mut().unwrap().swap(0, 1));
        push_case(&mut cases, &base, "tree admin only", "visible only to logged-in users", &|a| a["tree"]["trees"][0]["admin_only"] = json!(true));
        push_case(&mut cases, &base, "my list create", "Created the My Bookmarks list “Work”", &|a| a["admin_bookmarks"]["lists"].as_array_mut().unwrap().push(json!({"id": "l2", "username": "alice", "name": "Work", "nodes": []})));
        push_case(&mut cases, &base, "my list rename", "Renamed alice's My Bookmarks list “Trips” to “Holidays”", &|a| a["admin_bookmarks"]["lists"][0]["name"] = json!("Holidays"));
        push_case(&mut cases, &base, "my list delete", "Deleted the My Bookmarks list “Trips”", &|a| { a["admin_bookmarks"]["lists"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "my node add", "Added “Hotel”", &|a| a["admin_bookmarks"]["lists"][0]["nodes"].as_array_mut().unwrap().push(json!({"id": "m2", "title": "Hotel", "url": "https://h/"})));
        // Posts.
        push_case(&mut cases, &base, "post add", "Posted “New post”", &|a| a["posts"]["posts"].as_array_mut().unwrap().push(json!({"id": "p2", "title": "New post", "html": "x"})));
        push_case(&mut cases, &base, "post edit", "Edited the post “Hello”", &|a| a["posts"]["posts"][0]["html"] = json!("b"));
        push_case(&mut cases, &base, "post delete", "Deleted the post “Hello”", &|a| { a["posts"]["posts"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "post pin", "Pinned the post “Hello”", &|a| { a["posts"]["posts"][0]["pinned"] = json!(true); a["posts"]["posts"][0]["updated_at"] = json!("2026-12-07T00:00:00Z"); });
        push_case(&mut cases, &base, "post protect", "Protected the post “Hello”", &|a| a["posts"]["posts"][0]["protected"] = json!(true));
        push_case(&mut cases, &base, "post tag add", "Added the tag #news to the post “Hello”", &|a| a["posts"]["posts"][0]["tags"] = json!(["news"]));
        {
            let mut before = base.clone();
            before["posts"]["posts"][0]["pinned"] = json!(true);
            before["posts"]["posts"][0]["protected"] = json!(true);
            cases.push(("post unpin".to_string(), before.clone(), base.clone(), "Unpinned the post “Hello”".to_string()));
            cases.push(("post unprotect".to_string(), before, base.clone(), "Removed protection from the post “Hello”".to_string()));
        }
        // Widgets.
        push_case(&mut cases, &base, "widget add", "Added the widget “Temp”", &|a| a["widgets"]["widgets"].as_array_mut().unwrap().push(json!({"id": "w3", "title": "Temp"})));
        push_case(&mut cases, &base, "widget edit", "Edited the widget “Clock”", &|a| a["widgets"]["widgets"][0]["html"] = json!("<p>x</p>"));
        push_case(&mut cases, &base, "widget delete", "Deleted the widget “Clock”", &|a| { a["widgets"]["widgets"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "widget pin", "Pinned the widget “Clock”", &|a| a["widgets"]["widgets"][0]["pinned"] = json!(true));
        push_case(&mut cases, &base, "widget protect", "Protected the widget “Clock”", &|a| a["widgets"]["widgets"][0]["protected"] = json!(true));
        push_case(&mut cases, &base, "widget disable", "Disabled the widget “Clock”", &|a| a["widgets"]["widgets"][0]["enabled"] = json!(false));
        push_case(&mut cases, &base, "widget login only", "visible only to logged-in users", &|a| a["widgets"]["widgets"][0]["login_only"] = json!(true));
        push_case(&mut cases, &base, "widget reorder", "Reordered the widgets", &|a| a["widgets"]["widgets"].as_array_mut().unwrap().swap(0, 1));
        // CopyPasta.
        push_case(&mut cases, &base, "copypasta add", "Added the CopyPasta item “Snippet”", &|a| a["copypasta"]["items"].as_array_mut().unwrap().push(json!({"id": "c2", "title": "Snippet"})));
        push_case(&mut cases, &base, "copypasta edit", "Edited the CopyPasta item “Note”", &|a| a["copypasta"]["items"][0]["content"] = json!("new"));
        push_case(&mut cases, &base, "copypasta delete", "Deleted the CopyPasta item “Note”", &|a| { a["copypasta"]["items"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "copypasta favorite", "Marked the CopyPasta item “Note” as a favorite", &|a| a["copypasta"]["items"][0]["favorite"] = json!(true));
        push_case(&mut cases, &base, "copypasta protect", "Protected the CopyPasta item “Note”", &|a| a["copypasta"]["items"][0]["protected"] = json!(true));
        // Kanban.
        push_case(&mut cases, &base, "kanban board create", "Created the kanban board “Fresh”", &|a| a["kanban"]["boards"].as_array_mut().unwrap().push(json!({"id": "b3", "title": "Fresh", "columns": []})));
        push_case(&mut cases, &base, "kanban board rename", "Renamed the kanban board “Main Board” to “Big Board”", &|a| a["kanban"]["boards"][0]["title"] = json!("Big Board"));
        push_case(&mut cases, &base, "kanban board delete", "Deleted the kanban board “Side Board”", &|a| { a["kanban"]["boards"].as_array_mut().unwrap().remove(1); });
        push_case(&mut cases, &base, "kanban boards reorder", "Reordered the kanban boards", &|a| a["kanban"]["boards"].as_array_mut().unwrap().swap(0, 1));
        push_case(&mut cases, &base, "kanban column add", "Added the column “Doing”", &|a| a["kanban"]["boards"][0]["columns"].as_array_mut().unwrap().push(json!({"id": "col9", "title": "Doing", "cards": []})));
        push_case(&mut cases, &base, "kanban column rename", "Renamed the kanban column “To do” to “Backlog”", &|a| a["kanban"]["boards"][0]["columns"][0]["title"] = json!("Backlog"));
        push_case(&mut cases, &base, "kanban column delete", "Deleted the column “Done”", &|a| { a["kanban"]["boards"][0]["columns"].as_array_mut().unwrap().remove(1); });
        push_case(&mut cases, &base, "kanban columns reorder", "Reordered the columns on the kanban board “Main Board”", &|a| a["kanban"]["boards"][0]["columns"].as_array_mut().unwrap().swap(0, 1));
        push_case(&mut cases, &base, "kanban card add", "Added the card “Fresh card”", &|a| a["kanban"]["boards"][0]["columns"][0]["cards"].as_array_mut().unwrap().push(json!({"id": "k9", "title": "Fresh card"})));
        push_case(&mut cases, &base, "kanban card edit", "Edited the card “Task”", &|a| a["kanban"]["boards"][0]["columns"][0]["cards"][0]["contents"] = json!("<p>x</p>"));
        push_case(&mut cases, &base, "kanban card delete", "Deleted the card “Task”", &|a| { a["kanban"]["boards"][0]["columns"][0]["cards"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "kanban card drag", "Dragged the card “Task” from “To do” to “Done”", &|a| {
            let card = a["kanban"]["boards"][0]["columns"][0]["cards"].as_array_mut().unwrap().remove(0);
            a["kanban"]["boards"][0]["columns"][1]["cards"].as_array_mut().unwrap().push(card);
        });
        push_case(&mut cases, &base, "kanban card color", "Changed the color of the card “Task”", &|a| a["kanban"]["boards"][0]["columns"][0]["cards"][0]["color"] = json!("#ff0000"));
        push_case(&mut cases, &base, "kanban card tag", "Added the tag #urgent to the card “Task”", &|a| a["kanban"]["boards"][0]["columns"][0]["cards"][0]["tags"] = json!(["urgent"]));
        push_case(&mut cases, &base, "kanban cards reorder", "Reordered the cards in “To do”", &|a| a["kanban"]["boards"][0]["columns"][0]["cards"].as_array_mut().unwrap().swap(0, 1));
        // RemoteShell.
        push_case(&mut cases, &base, "rs host add", "Added the RemoteShell host “web”", &|a| a["remoteshell"]["hosts"].as_array_mut().unwrap().push(json!({"id": "h2", "label": "web"})));
        push_case(&mut cases, &base, "rs host edit", "Edited the RemoteShell host “nas”", &|a| a["remoteshell"]["hosts"][0]["hostname"] = json!("nas2"));
        push_case(&mut cases, &base, "rs host delete", "Deleted the RemoteShell host “nas”", &|a| { a["remoteshell"]["hosts"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "rs group add", "Added the RemoteShell host group “Windows”", &|a| a["remoteshell"]["host_groups"].as_array_mut().unwrap().push(json!({"id": "g2", "label": "Windows"})));
        push_case(&mut cases, &base, "rs command add", "Saved the RemoteShell command “whoami”", &|a| a["remoteshell"]["saved_commands"].as_array_mut().unwrap().push(json!({"id": "s3", "label": "whoami"})));
        push_case(&mut cases, &base, "rs command edit", "Edited the RemoteShell command “uptime”", &|a| a["remoteshell"]["saved_commands"][0]["command"] = json!("uptime -p"));
        push_case(&mut cases, &base, "rs command delete", "Deleted the RemoteShell command “uptime”", &|a| { a["remoteshell"]["saved_commands"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "rs command reorder", "Moved the RemoteShell command “df” above “uptime”", &|a| a["remoteshell"]["saved_commands"].as_array_mut().unwrap().swap(0, 1));
        push_case(&mut cases, &base, "rs timeout", "Changed the RemoteShell run timeout from 15 to 600 seconds", &|a| a["remoteshell"]["timeout_sec"] = json!(600));
        // Users / domain / AD.
        push_case(&mut cases, &base, "user add", "Added the user “carol”", &|a| a["users"]["users"].as_array_mut().unwrap().push(json!({"username": "carol", "password": "pw", "role": "user"})));
        push_case(&mut cases, &base, "user delete", "Deleted the user “alice”", &|a| { a["users"]["users"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "user password", "Changed the password of the user “alice”", &|a| a["users"]["users"][0]["password"] = json!("pw2"));
        push_case(&mut cases, &base, "user role", "Changed the role of the user “alice” from user to admin", &|a| a["users"]["users"][0]["role"] = json!("admin"));
        push_case(&mut cases, &base, "domain user add", "Added the domain user “dave”", &|a| a["domain_users"]["domain_users"].as_array_mut().unwrap().push(json!({"username": "dave", "disabled": false})));
        push_case(&mut cases, &base, "domain user disable", "Disabled the domain user “bob”", &|a| a["domain_users"]["domain_users"][0]["disabled"] = json!(true));
        push_case(&mut cases, &base, "domain user delete", "Deleted the domain user “bob”", &|a| { a["domain_users"]["domain_users"].as_array_mut().unwrap().remove(0); });
        push_case(&mut cases, &base, "ad tools on", "Turned the Active Directory / DNS tools on", &|a| a["ad"]["ad_tools_enabled"] = json!(true));
        push_case(&mut cases, &base, "ad settings", "Changed the Active Directory connection settings", &|a| a["ad"]["domain"] = json!("other.local"));
        // Apps / site / prefs / DNS-DHCP.
        push_case(&mut cases, &base, "app visibility", "Changed where “Message Board” shows", &|a| a["apps"][0]["visibility"]["homepage_anon"] = json!(false));
        push_case(&mut cases, &base, "app rename", "Renamed the app “Message Board” to “Board”", &|a| a["apps"][0]["name"] = json!("Board"));
        push_case(&mut cases, &base, "apps reorder", "Reordered the apps in Pages & sections", &|a| { a["apps"][0]["order"] = json!(2); a["apps"][1]["order"] = json!(1); });
        push_case(&mut cases, &base, "site title", "the site title to “homelab”", &|a| a["site"]["site_title"] = json!("homelab"));
        push_case(&mut cases, &base, "site default theme", "the default theme to “dark”", &|a| a["site"]["default_theme"] = json!("dark"));
        push_case(&mut cases, &base, "site autosort", "Button Board autosort to “on”", &|a| a["site"]["autosort"] = json!(true));
        push_case(&mut cases, &base, "site panel off", "Turned the “Board” home section off", &|a| a["site"]["panels"][0]["enabled"] = json!(false));
        push_case(&mut cases, &base, "site panel rename", "Renamed the home section “Board” to “Posts”", &|a| a["site"]["panels"][0]["title"] = json!("Posts"));
        push_case(&mut cases, &base, "site shortcuts", "Changed the keyboard shortcuts", &|a| a["site"]["shortcuts"] = json!([{"id": "s", "key": "?", "action": "help", "label": "Help", "enabled": true}]));
        push_case(&mut cases, &base, "prefs created", "Created preferences for the user “carol”", &|a| a["user_prefs"]["prefs"].as_array_mut().unwrap().push(json!({"username": "carol", "theme": null, "panel_order": []})));
        push_case(&mut cases, &base, "prefs theme", "Changed the theme preference of “alice” to “dark”", &|a| a["user_prefs"]["prefs"][0]["theme"] = json!("dark"));
        push_case(&mut cases, &base, "prefs board", "Changed the message-board view preferences of “alice”", &|a| a["user_prefs"]["prefs"][0]["board_page_size"] = json!(25));
        push_case(&mut cases, &base, "prefs panels", "Changed the home panel order of “alice”", &|a| a["user_prefs"]["prefs"][0]["panel_order"] = json!(["widgets", "board"]));
        push_case(&mut cases, &base, "dnsdhcp ran", "Ran the DNS/DHCP Cleaner", &|a| a["dns_dhcp"]["runs"].as_array_mut().unwrap().push(json!({"id": "r1"})));
        push_case(&mut cases, &base, "dnsdhcp off", "Turned the DNS/DHCP Cleaner off", &|a| a["dns_dhcp"]["enabled"] = json!(false));
        push_case(&mut cases, &base, "dnsdhcp site add", "Added the DNS/DHCP site “Branch”", &|a| a["dns_dhcp"]["sites"].as_array_mut().unwrap().push(json!({"key": "branch", "name": "Branch"})));
        push_case(&mut cases, &base, "dnsdhcp site change", "Changed the DNS/DHCP site “HQ”", &|a| a["dns_dhcp"]["sites"][0]["dns_server"] = json!("10.0.0.5"));
        push_case(&mut cases, &base, "dnsdhcp active site", "Made “Branch” the active DNS/DHCP site", &|a| {
            a["dns_dhcp"]["sites"].as_array_mut().unwrap().push(json!({"key": "branch", "name": "Branch"}));
            a["dns_dhcp"]["active_site"] = json!("branch");
        });

        assert!(cases.len() >= 80, "mutation-kind coverage shrank: {} cases", cases.len());
        let generic_en = crate::i18n::t_in(crate::i18n::Lang::En, "desc.generic_changed");
        let generic_ja = crate::i18n::t_in(crate::i18n::Lang::Ja, "desc.generic_changed");
        for (name, before, after, expect) in &cases {
            let en = describe_change(before, after).unwrap_or_else(|| panic!("{name}: describer returned nothing"));
            assert!(!en.trim().is_empty() && en != generic_en, "{name}: generic English description: {en}");
            assert!(en.contains(expect.as_str()), "{name}: English {en:?} lacks {expect:?}");
            let ja = crate::i18n::with_lang(crate::i18n::Lang::Ja, async { describe_change(before, after) })
                .await
                .unwrap_or_else(|| panic!("{name}: describer returned nothing (ja)"));
            assert!(!ja.trim().is_empty() && ja != generic_ja, "{name}: generic Japanese description: {ja}");
            assert_ne!(ja, en, "{name}: Japanese description is not localized: {ja}");
        }
    }

    #[test]
    fn history_text_renders_one_language_only() {
        use crate::i18n::Lang;
        let both = HistoryText::bilingual("Sync: received".into(), "同期: 受信".into());
        assert_eq!(both.render_in(Lang::En), "Sync: received");
        assert_eq!(both.render_in(Lang::Ja), "同期: 受信");
        // Serialised shape: a JSON object; old plain strings
        // still load as Plain (untagged).
        let v = serde_json::to_value(&both).unwrap();
        assert_eq!(v["en"], "Sync: received");
        let old: HistoryText = serde_json::from_value(json!("Renamed the tree")).unwrap();
        assert_eq!(old.render_in(Lang::Ja), "Renamed the tree");
        // The pre-v0.0.77 bilingual sync line splits at render.
        let legacy = HistoryText::plain(
            "Sync: received by sync — version abc from \"copyB\" (2026-12-17), content def. \
             This backup holds the state from BEFORE the sync — restoring it undoes the sync. / \
             同期: received by sync — 「copyB」からのバージョン abc（2026-12-17）、内容 def。\
             このバックアップは同期前の状態です。復元すると同期を取り消せます。",
        );
        let en = legacy.render_in(Lang::En);
        assert!(en.contains("received by sync") && !en.contains("同期"), "{en}");
        let ja = legacy.render_in(Lang::Ja);
        assert!(ja.starts_with("同期: 同期で受信しました"), "{ja}");
        assert!(!ja.contains("Sync:") && !ja.contains("received by sync"), "{ja}");
    }

    #[test]
    fn bilingual_describer_carries_both_languages() {
        let before = data(json!([]));
        let mut after = before.clone();
        after["site"]["site_title"] = json!("homelab");
        let d = describe_change_bilingual(&before, &after).expect("a change describes");
        assert!(d.render_in(crate::i18n::Lang::En).contains("homelab"));
        assert_ne!(
            d.render_in(crate::i18n::Lang::En),
            d.render_in(crate::i18n::Lang::Ja)
        );
    }

    #[test]
    fn no_change_no_description() {
        let v = data(json!([]));
        assert_eq!(describe_change(&v, &v), None);
    }
}


