
// v0.0.44 (Overhaul B) — the frontend half of the i18n catalog.
// The catalog is the SAME committed file the backend embeds
// (i18n/catalog.json at the repo root — esbuild bundles it into
// app.js), so the two sides can never drift; the parity test
// (frontend/tests/i18n-catalog.test.mjs) asserts completeness
// (every key has non-empty en + ja) and that every key this
// bundle asks for exists. The language itself is the server's
// choice, stamped on <html lang> from the browser's
// Accept-Language — there is no manual toggle.
import catalog from "../../i18n/catalog.json";

type Entry = { en: string; ja: string };
const CAT = catalog as unknown as Record<string, Entry>;

export function uiLang(): "en" | "ja" {
  // Defensive: in a real page <html lang> always exists, but a
  // non-DOM host (test harness, prerender stub) must degrade to
  // English instead of throwing.
  return typeof document !== "undefined" && document.documentElement?.lang === "ja" ? "ja" : "en";
}

/** Translate `key` in the page's language, with {name}-style
 *  interpolation. A missing key renders the key itself (a bug
 *  the parity test catches before it ships). */
export function t(key: string, args?: Record<string, string>): string {
  const e = CAT[key];
  let s = e ? (e[uiLang()] || e.en || key) : key;
  if (args) {
    for (const [k, v] of Object.entries(args)) s = s.split(`{${k}}`).join(v);
  }
  return s;
}


