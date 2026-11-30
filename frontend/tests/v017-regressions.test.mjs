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
check("widget list uses the new launcher label", widgets.includes("\" Open Widget Launcher\"")); // v0.0.27: the label is a play *icon* + " Open Widget Launcher" — the literal "▶" glyph was never in the code; the old check expected it.
check("workbench Run explicitly names the sandbox", widgets.includes("\"Render view in sandbox iframe…\"")); // v0.0.27 §14 rename of "Run in sandbox…".
check("widget enable/disable is admin-only", /async fn toggle_enabled\([^)]*\)[^{]*\{[^}]*if !v\.is_admin\(\) \{\s*return Err\(AppError::forbidden\(\)\);/s.test(widgets)); // v0.0.27: the guard is two lines, not the one-liner the old check expected.
check("disabled search results are labelled", search.includes('el("span", "chip off", "Disabled")'));
check("the account panel is rendered in both nav modes from the shared shell", layout.includes('details.user-menu'));
check("topbar search scope label no longer occupies the magnifier's left side", css.includes("bottom: calc(100% + .2rem)"));
check("pencil clicks are excluded from flyout pinning", app.includes("const clickedEdit =") && app.includes("e.composedPath()"));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);




