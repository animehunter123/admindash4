

// Regression guard for the top-navbar pencil click-to-pin bug.
// The flyout is re-parented to <body>, but the pencil remains an edit
// control: htmx must receive its click while the document flyout
// handler must not toggle/pin the row.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(join(root, "..", "src", "app.ts"), "utf8");
let pass = 0, fail = 0;
function check(name, ok) { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); }
const guard = src.match(/function guardNavEditButtons\([\s\S]*?\n\}/)?.[0] ?? "";
const clickHandlerStart = src.indexOf('document.addEventListener("click", (e) => {', src.indexOf('// Clicking a sidebar tree row'));
const clickHandlerEnd = src.indexOf('});', clickHandlerStart);
const clickHandler = clickHandlerStart >= 0 ? src.slice(clickHandlerStart, clickHandlerEnd + 3) : "";
check("pencil button gets a direct propagation guard", guard.includes('button.addEventListener("click"') && guard.includes('ev.stopPropagation()'));
check("guard is installed after initial htmx processing and after swaps", src.includes('htmx:afterProcessNode') && src.includes('htmx:afterSwap'));
check("restored top bar is htmx-processed before pencil guards are attached", /function restoreTopbar\([\s\S]*?processHtmx\(bar\);\s*guardNavEditButtons\(bar\);/.test(src));
check("guard does not prevent the button's own htmx listener", !guard.includes("preventDefault") && !guard.includes("stopImmediatePropagation"));
check("document flyout click handler independently ignores pencil clicks", clickHandler.includes('composedPath') && clickHandler.includes('clickedEdit'));
check("edit button is still a button with hx-get", /button\.nav-edit[\s\S]{0,260}hx-get=/.test(readFileSync(join(root, "..", "..", "backend/src/layout.rs"), "utf8")));
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;








