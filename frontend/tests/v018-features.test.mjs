// Source-level checks for v0.0.18 features that span Rust + TS.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, "..", "..", p), "utf8");
const layout = read("backend/src/layout.rs");
const widgets = read("backend/src/apps/widgets/mod.rs");
// v0.0.28: backend/src/widget_history.rs was deleted by the single-JSON
// merge — widget history now lives in the single file. The two history
// checks below read the new homes: model.rs (the 500 cap) and store.rs
// (the cheap append path + the reload after a restore).
const model = read("backend/src/model.rs");
const store = read("backend/src/store.rs");
const app = read("frontend/src/app.ts");
const pages = read("backend/src/pages.rs");
let pass = 0, fail = 0;
function check(name, ok) { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); }
// v0.0.28: trees render `open` with a stable data-tree-id and app.ts
// restores the user's open/closed state (eu_sidebar_open) — the
// v0.0.18 "server renders it closed" expectation is obsolete.
const mine = layout.match(/details\.side-bookmarks data-tree-id=\(crate::model::TREE_BOOKMARKS_ID\) open \{/);
check("Bookmarks tree carries a stable data-tree-id and renders open for JS state restore", !!mine && app.includes("eu_sidebar_open"));
check("widgets page includes the admin history panel", pages.includes("render_history_panel(&st, &v)"));
check("history panel is admin-only", /pub fn render_history_panel[\s\S]*?if !v\.is_admin\(\) \{\s*return html! \{\};/.test(widgets)); // v0.0.27: the guard is two lines, not the one-liner the old check expected.
check("widget workbench GET records a launch", widgets.includes('event: "launch".into()') && widgets.includes("st.widget_history.update_cheap(|h|") && widgets.includes("h.insert(0, history_entry)"));
check("Run button records a run event", app.includes('persistWidgetHistory("run", "", "Pressed Render view in sandbox iframe")')); // v0.0.27 §14 rename of "Pressed Run in sandbox".
check("console lines are persisted from the message listener", app.includes('persistWidgetHistory("console", d.level || "log", message, d.id)'));
check("history is bounded and persisted atomically", model.includes("WIDGET_HISTORY_KEEP: usize = 500") && store.includes("entries.truncate(crate::model::WIDGET_HISTORY_KEEP)") && store.includes("fs::rename(&tmp, &self.path)"));
check("history refreshes after an in-app restore changes its file", store.includes("reload_restored") && store.includes("self.reload_restored()?"));
check("system administrator guide exists", read("notes/SYSTEM-ADMINISTRATOR.md").includes("Recover a damaged JSON file"));
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;




