

// CopyPasta icon regression guard: the old Material Symbols ligature
// words must resolve to the local Lucide sprite, not appear as text.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = dirname(fileURLToPath(import.meta.url));
const front = readFileSync(join(root, "..", "src", "apps", "copypasta.ts"), "utf8");
const back = readFileSync(join(root, "..", "..", "backend", "src", "apps", "copypasta", "mod.rs"), "utf8");
const sprite = readFileSync(join(root, "..", "static", "icons.svg"), "utf8");
let pass = 0, fail = 0;
function check(name, ok) { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); }
for (const [legacy, icon] of Object.entries({
  content_copy: "copy", delete_forever: "trash-2", grid_view: "layout-grid",
  help: "circle-question-mark", edit_note: "file-text", upload_file: "upload",
  verified: "shield-check", open_in_new: "external-link",
})) {
  check(`frontend maps ${legacy} to local ${icon}`, front.includes(`${legacy}: "${icon}"`) || front.includes(`${legacy}: "${icon}"`));
  check(`sprite contains ${icon}`, sprite.includes(`<symbol id="${icon}"`));
}
check("dynamic icon updates write SVG markup rather than ligature text", front.includes("el.innerHTML = cpIconHtml(name)"));
check("live-built cards retain the same icon wrapper as server-rendered cards", front.includes("function cpIconSpanHtml") && front.includes("cpIconSpanHtml(fav ? \"star\" : \"star_border\")"));
check("server-rendered icons use the local layout sprite", back.includes("layout::icon(icon_name)"));
check("CopyPasta no longer depends on the Material Symbols stylesheet", !back.includes("fonts/fonts.css"));
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;








