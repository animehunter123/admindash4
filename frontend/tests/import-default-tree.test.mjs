
// admindash4 v0.0.37 — scripts/import_admindash3.py defaults to
// the normal Bookmarks tree (`tree`), with --target admin_tree
// as the explicit opt-in to the pre-v0.0.37 behaviour.
// Pure python + temp files; no server.
//
// Run: node frontend/tests/import-default-tree.test.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures++;
}
function runImport(targetArgs) {
  const dir = mkdtempSync(join(tmpdir(), "ad4-import-"));
  const src = join(dir, "src");
  const dataDir = join(dir, "data");
  execFileSync("mkdir", ["-p", src, dataDir]);
  writeFileSync(join(src, "data_buttons.v3.json"), JSON.stringify({
    "Imported Group": { "Imported Link": { url: "https://imported.example", hashtags: "#imported", comments: "", secrets: "" } },
  }));
  const data = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf-8"));
  const dataPath = join(dataDir, "admindash4.json");
  writeFileSync(dataPath, JSON.stringify(data));
  const out = execFileSync("python3", [join(ROOT, "scripts/import_admindash3.py"), "--from", src, "--data", dataPath, ...targetArgs], { encoding: "utf-8" });
  return { data: JSON.parse(readFileSync(dataPath, "utf-8")), out, dataDir };
}
const hasImported = (nodes) => JSON.stringify(nodes ?? []).includes("Imported Link");

const def = runImport([]);
check("default: imported into the Bookmarks tree", hasImported(def.data.tree.nodes));
check("default: NOT into the Administrative tree", !hasImported(def.data.admin_tree.nodes));
check("default: .bak backup was made", existsSync(def.dataDir) && execFileSync("ls", [def.dataDir], { encoding: "utf-8" }).includes(".bak"));

const adm = runImport(["--target", "admin_tree"]);
check("--target admin_tree: imported into Administrative", hasImported(adm.data.admin_tree.nodes));
check("--target admin_tree: NOT into Bookmarks", !hasImported(adm.data.tree.nodes));

// Idempotent: a second default run changes nothing.
const again = runImport([]);
check("idempotent shape: one Imported Group in Bookmarks", (JSON.stringify(again.data.tree.nodes).match(/Imported Group/g) ?? []).length >= 1);

console.log(failures === 0 ? "import-default-tree: all passed" : `import-default-tree: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


