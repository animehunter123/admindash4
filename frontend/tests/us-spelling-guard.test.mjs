
// admindash4 v0.0.44 (Overhaul C) — US spelling guard.
// Figa: US spelling everywhere visible + all docs. The blocklist
// is scripts/uk-spellings.txt (one UK spelling per line, from the
// docs sweep). This guard scans the places UK spellings must
// never (re)appear:
//   1. every *.md file's PROSE (fenced code blocks, inline code
//      spans, link destinations and bare URLs stripped first —
//      identifiers living in code are not prose);
//   2. the i18n catalog's English values (the UI strings);
//   3. string literals in backend/src + frontend/src (comments
//      stripped; #[cfg(test)] modules skipped — test assertion
//      text is not UI; a literal that is EXACTLY one blocklisted
//      word is a data value like the "cancelled" job status, not
//      prose, and is allowed).
// A tiny allowlist covers the known legitimate prose mentions
// (identifier names written bare in changelogs).
// Run: node frontend/tests/us-spelling-guard.test.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

const words = readFileSync(join(ROOT, "scripts", "uk-spellings.txt"), "utf-8")
  .split("\n").map((w) => w.trim().toLowerCase()).filter(Boolean);
check("blocklist loaded", words.length > 100, `${words.length} words`);
const pat = new RegExp(`\\b(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");

// Prose mentions that are identifiers, not spellings to fix:
// (file suffix, word) pairs.
const ALLOW = new Set([
  "notes/changelogs/CHANGELOG-v0.0.42.md|centre", // the .side-nav-centre CSS class name, written bare
  // The axum cookie exercises use "flavour" as the cookie NAME, the
  // route (/set-flavour/{value}) and the handler name (set_flavour) —
  // an identifier/data value, not prose spelling.
  "notes/exercises/axum/beginner/087-cookie-reading/README.md|flavour",
  "notes/exercises/axum/beginner/088-setting-a-cookie/README.md|flavour",
  // Exercise identifier names: the Summarise trait, the Colour type,
  // the `colours` cargo feature, the summarise() pipeline step.
  "notes/exercises/rust/advanced/010-traits-defining/README.md|summarise",
  "notes/exercises/rust/advanced/011-traits-default-and-bounds/README.md|summarise",
  "notes/exercises/rust/advanced/067-cargo-features/README.md|colours",
  "notes/exercises/rust/advanced/077-fromstr-parsing/README.md|colour",
  "notes/exercises/python/advanced/100-capstone-import-tool-admindash-style/README.md|summarise",
  "notes/exercises/rust/advanced/README.md|colour",
  "notes/exercises/rust/beginner/044-tuple-struct-colour/README.md|colour",
  "notes/exercises/typescript/beginner/017-default-dessert/README.md|flavour",
  "notes/exercises/typescript/beginner/068-as-const-assertion/README.md|colour",
]);

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "target" || name === "dist") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}

function mdProse(src) {
  return src
    .replace(/```[\s\S]*?```/g, " ")       // fenced code
    .replace(/`[^`\n]*`/g, " ")            // inline code
    .replace(/\[[^\]]*\]\([^)]*\)/g, " ")  // link destinations
    .replace(/https?:\/\/\S+/g, " ");      // bare URLs
}

const mdHits = [];
for (const f of walk(ROOT, [".md"])) {
  const rel = relative(ROOT, f);
  const prose = mdProse(readFileSync(f, "utf-8"));
  for (const m of prose.matchAll(new RegExp(pat, "gi"))) {
    if (ALLOW.has(`${rel}|${m[0].toLowerCase()}`)) continue;
    mdHits.push(`${rel}: ${m[0]}`);
  }
}
check("no UK spellings in markdown prose", mdHits.length === 0, mdHits.slice(0, 10).join("; "));

// Catalog en values.
const catalog = JSON.parse(readFileSync(join(ROOT, "i18n", "catalog.json"), "utf-8"));
const catHits = [];
for (const [k, e] of Object.entries(catalog)) {
  const m = e.en.match(pat);
  if (m) catHits.push(`${k}: ${m[0]}`);
}
check("no UK spellings in catalog en values", catHits.length === 0, catHits.slice(0, 10).join("; "));

// Source string literals (comments stripped, test modules cut).
function literals(file) {
  let src = readFileSync(file, "utf-8");
  const testAt = src.indexOf("#[cfg(test)]");
  if (testAt >= 0) src = src.slice(0, testAt);
  src = src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  const out = [];
  // [^"\\\n]: a "literal" spanning lines is a chunk of code caught
  // between two quotes, not a string.
  for (const m of src.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)) out.push(m[1]);
  for (const m of src.matchAll(/`((?:[^`\\]|\\.)*)`/g)) out.push(m[1]);
  return out;
}
const litHits = [];
for (const f of [...walk(join(ROOT, "backend", "src"), [".rs"]), ...walk(join(ROOT, "frontend", "src"), [".ts"])]) {
  const rel = relative(ROOT, f);
  for (const lit of literals(f)) {
    for (const m of lit.matchAll(new RegExp(pat, "gi"))) {
      if (lit.trim().toLowerCase() === m[0].toLowerCase()) continue; // bare data value
      // A word inside {braces} is a format-placeholder variable name.
      const before = lit.slice(0, m.index);
      if (before.lastIndexOf("{") > before.lastIndexOf("}")) continue;
      litHits.push(`${rel}: "${lit.slice(0, 50)}" (${m[0]})`);
    }
  }
}
check("no UK spellings in UI string literals", litHits.length === 0, [...new Set(litHits)].slice(0, 10).join("; "));

console.log(failures === 0 ? "us-spelling-guard: all passed" : `us-spelling-guard: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


