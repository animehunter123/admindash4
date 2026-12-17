

// Source-level regression checks for v0.0.19 features.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, "..", "..", p), "utf8");
const admin = read("backend/src/admin.rs");
const model = read("backend/src/model.rs");
const layout = read("backend/src/layout.rs");
const uploads = read("backend/src/uploads.rs");
const pages = read("backend/src/pages.rs");
const widgets = read("backend/src/apps/widgets/mod.rs");
const manage = read("frontend/src/pages/manage.ts");
const appCss = read("frontend/src/styles/app.css");
const pageCss = read("frontend/src/styles/pages.css");
const build = read("Dockerfile_BuildContainer_from_cwd.sh");
let pass = 0, fail = 0;
function check(name, ok) { (ok ? pass++ : fail++); console.log(`${ok ? "PASS" : "FAIL"}  ${name}`); }
check("SiteConfig has a backward-compatible default favicon", model.includes("pub favicon_url: String") && model.includes("default_favicon_url"));
// v0.0.24 harness repair: the picker's item class was renamed
// site-favicon-choice -> icon-picker-item when the grid was
// generalised (the node editor shares it). The guard's intent —
// Manage offers the built-in /static/icons SVGs in a picker —
// is unchanged; both markers must still be present.
check("Manage offers built-in static SVG icons", admin.includes("site-favicon-grid") && admin.includes("icon-picker-item") && admin.includes("/static/icons/{file}"));
check("Manage offers a fixed-size preview and upload picker", admin.includes("site-favicon-preview") && admin.includes("site-favicon-upload"));
check("Favicon upload is stored separately and requires admin", uploads.includes('val.trim() == "favicons"') && uploads.includes("favicon_upload && !v.is_admin()") && uploads.includes('join("favicons")'));
check("Favicon URL validation rejects external URLs", admin.includes("fn validate_favicon_url") && admin.includes("valid_builtin") && admin.includes("valid_upload"));
check("Both browser favicon and header brand use the configured image", layout.includes('link rel="icon" href=(site.favicon_url.as_str())') && (layout.match(/img\.brand-icon src=\(site\.favicon_url\.as_str\(\)\)/g) || []).length === 2);
check("Header icon dimensions are fixed regardless of source image", appCss.includes(".brand-icon") && appCss.includes("object-fit: contain") && appCss.includes("width: 20px; height: 20px"));
check("Manage picker uploads through the admin favicon upload route", manage.includes('body.append("subdir", "favicons")') && manage.includes('fetch("/api/uploads"'));
check("Homepage renders the same admin widget activity history", pages.includes('"widgets" => {') && pages.includes("render_history_panel(&st, &v)") && widgets.includes("pub fn render_history_panel"));
// v0.0.24 harness repair: the toolbar was reduced FURTHER after
// v0.0.19 (title 1.16rem -> 1.05rem, subnav gap .35/.65 -> .3/.55
// in the v0.0.20-22 polish); the shipped values are the design
// now, and .rs-subnav matches .cp-subnav at the same gap. The
// check still pins the exact compact values.
check("CopyPasta toolbar spacing and type are reduced", /\.cp-title \{[^}]*font-size: 1\.05rem/.test(pageCss) && /\.cp-subnav \{[^}]*gap: \.3rem \.55rem/.test(pageCss));
check("Offline toolchain copies npm dependency packages", build.includes('cp -a --no-preserve=ownership "$npm_root" "$toolchain/lib/node_modules/npm"')); // v0.0.27: the copy targets npm's own package dir (the old `cp -a "$npm_modules_root/."` copied npm's whole parent dir — 493 MB of unrelated tools on non-Debian layouts).
check("Offline toolchain provides Bash and Fish startup integration", build.includes("enable-bash.sh") && build.includes("admindash4-toolchain.fish") && build.includes("env.fish"));
check("Offline toolchain checks Node shared-library resolution", build.includes("ldd \"$node_real\"") && build.includes("not found"));
console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;








