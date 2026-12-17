

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(ROOT, "..", "..", p), "utf8");
const app = read("frontend/src/app.ts");
const widgets = read("backend/src/apps/widgets/mod.rs");
const layout = read("backend/src/layout.rs");
const css = read("frontend/src/styles/app.css");
const search = read("frontend/src/search.ts");

let pass = 0, fail = 0;
function check(name, ok) {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}`);
}

check("Escape closes the account details menu", app.includes('document.querySelector("details.user-menu[open]")'));
check("widget launch no longer opens an intermediate confirmation", !app.includes('ask("Launch this widget?"'));
// v0.0.44: UI strings live in i18n/catalog.json; the sources
// reference the keys. The pinned wording is asserted at its new
// home (the catalog en values), plus the key reference itself.
const catalog = JSON.parse(read("i18n/catalog.json"));
check("widget list uses the new launcher label", catalog["widgets.open_launcher"]?.en === " Open Widget Launcher" && widgets.includes('t("widgets.open_launcher")')); // v0.0.27: the label is a play *icon* + " Open Widget Launcher" — the literal "▶" glyph was never in the code; the old check expected it.
check("workbench Run explicitly names the sandbox", catalog["widgets.render_button"]?.en === "Render view in sandbox iframe…" && widgets.includes('t("widgets.render_button")')); // v0.0.27 §14 rename of "Run in sandbox…".
check("widget enable/disable is admin-only", /async fn toggle_enabled\([^)]*\)[^{]*\{[^}]*if !v\.is_admin\(\) \{\s*return Err\(AppError::forbidden\(\)\);/s.test(widgets)); // v0.0.27: the guard is two lines, not the one-liner the old check expected.
check("disabled search results are labelled", catalog["search.disabled"]?.en === "Disabled" && search.includes('el("span", "chip off", t("search.disabled"))'));
check("the account panel is rendered in both nav modes from the shared shell", layout.includes('details.user-menu'));
// v0.0.40: this guard used to assert the wide-topbar rule that floated the
// scope label ABOVE the box (`bottom: calc(100% + .2rem)`). The label was
// redesigned: hidden by default (Manage setting), and when shown it sits in
// a `.search-scope-label-row` BELOW the input (in the topbar, absolutely
// positioned into the results slot so the open results list covers it).
// The guard now asserts the NEW positioning rule instead of the removed one.
check("topbar search scope label sits below the box in the results slot (v0.0.40 redesign)", css.includes("#search-wrap.in-topbar .search-scope-label-row") && css.includes("top: calc(100% + .5rem)") && !css.includes("bottom: calc(100% + .2rem)"));
check("pencil clicks are excluded from flyout pinning", app.includes("const clickedEdit =") && app.includes("e.composedPath()"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);








