

// Bundles the frontend into ./dist. The backend serves ./dist as /static and
// INLINES dist/app.css + dist/search.js into the first HTML response.
import * as esbuild from "esbuild";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync } from "node:fs";

// VERSION is the single source of truth (see ../VERSION); expose it to
// the bundles as EU_VERSION (e.g. for the footer/version display).
const EU_VERSION = (() => {
  try {
    return readFileSync(new URL("../VERSION", import.meta.url), "utf8").trim();
  } catch {
    console.warn("VERSION file not found, using 0.0.0");
    return "0.0.0";
  }
})();

const watch = process.argv.includes("--watch");
mkdirSync("dist", { recursive: true });
copyFileSync("node_modules/htmx.org/dist/htmx.min.js", "dist/htmx.min.js");
// Vendored static assets (the Lucide sprite frontend/static/icons.svg
// and friends) are served as /static, so copy frontend/static/ into
// dist/. dev.sh serves dist/; the Dockerfile copies dist/ to /app/static.
if (existsSync("static")) cpSync("static", "dist", { recursive: true });

const common = { bundle: true, minify: true, target: "es2019", logLevel: "info", define: { EU_VERSION: JSON.stringify(EU_VERSION) } };
const jobs = [
  { ...common, entryPoints: { search: "src/search.ts", app: "src/app.ts", editor: "src/editor.ts", kanban: "src/apps/kanban.ts", copypasta: "src/apps/copypasta.ts", remoteshell: "src/apps/remoteshell.ts", dnsdhcp: "src/apps/dnsdhcp.ts", manage: "src/pages/manage.ts", sync: "src/pages/sync.ts" }, outdir: "dist", format: "iife" },
  { ...common, entryPoints: { app: "src/styles/app.css", panels: "src/styles/panels.css", kanban: "src/styles/kanban.css", pages: "src/styles/pages.css" }, outdir: "dist" },
];

if (watch) {
  for (const j of jobs) await (await esbuild.context(j)).watch();
  console.log("watching...");
} else {
  for (const j of jobs) await esbuild.build(j);
}








