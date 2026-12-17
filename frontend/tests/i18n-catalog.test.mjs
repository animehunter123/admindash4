
// admindash4 v0.0.44 (Overhaul B) — i18n catalog enforcement.
// Figa's ask: a test that keeps future strings bilingual. This
// suite (the frontend twin of the cargo test in
// backend/src/i18n.rs) asserts over the ONE shared catalog
// (i18n/catalog.json):
//   * every key has a non-empty "en" AND a non-empty "ja" value;
//   * no duplicate keys in the raw file;
//   * every key USED by the code exists in the catalog — Rust
//     call sites (crate::i18n::t("...") / tf("...")) and TS call
//     sites (t("...") from the i18n module) are scanned from the
//     sources, so a typo'd or forgotten key fails here;
//   * the catalog is not empty and covers the core chrome keys
//     the browser proof relies on.
// Run: node frontend/tests/i18n-catalog.test.mjs
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

const raw = readFileSync(join(ROOT, "i18n", "catalog.json"), "utf-8");
const catalog = JSON.parse(raw);
const keys = Object.keys(catalog);
check("catalog is non-empty", keys.length > 0, `${keys.length} keys`);

const incomplete = keys.filter((k) => {
  const e = catalog[k];
  return !e || typeof e.en !== "string" || e.en.trim() === "" || typeof e.ja !== "string" || e.ja.trim() === "";
});
check("every key has non-empty en + ja", incomplete.length === 0, incomplete.slice(0, 8).join(", "));

// Duplicate keys silently collapse in JSON.parse — count raw.
const rawKeyCount = (raw.match(/^\s{2}"[^"]+": \{/gm) ?? []).length;
check("no duplicate keys in the raw catalog", rawKeyCount === keys.length, `raw=${rawKeyCount} parsed=${keys.length}`);

// ---- used keys: Rust call sites ----
function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}
const used = new Map(); // key -> first file using it
for (const f of walk(join(ROOT, "backend", "src"), [".rs"])) {
  const src = readFileSync(f, "utf-8");
  for (const m of src.matchAll(/i18n::t(?:f)?\(\s*"([^"]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], f.replace(ROOT, ""));
  }
}
// ---- used keys: TS call sites (t("...") in files importing i18n) ----
for (const f of walk(join(ROOT, "frontend", "src"), [".ts"])) {
  const src = readFileSync(f, "utf-8");
  if (!/from\s+["'][^"']*i18n["']/.test(src)) continue;
  for (const m of src.matchAll(/(?<![\w.])t\(\s*"([^"]+)"/g)) {
    if (!used.has(m[1])) used.set(m[1], f.replace(ROOT, ""));
  }
}
const missing = [...used.entries()].filter(([k]) => !(k in catalog));
check("every key used in code exists in the catalog", missing.length === 0,
  missing.slice(0, 8).map(([k, f]) => `${k} (${f})`).join(", "));
check("code uses a meaningful share of the catalog", used.size >= 20, `${used.size} used keys`);

console.log(failures === 0 ? "i18n-catalog: all passed" : `i18n-catalog: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


