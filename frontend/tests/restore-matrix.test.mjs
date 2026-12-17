
// admindash4 v0.0.41 — RESTORE MATRIX (Request 1).
//
// Figa's v0.0.40 report: renamed the kanban board, clicked
// "Restore folder" in Manage > History, the page said
// restored — and the board name was UNCHANGED, while History
// gained a NEW entry described as the original rename.
//
// Root cause (proven by /tmp/repro-restore.mjs against
// v0.0.40): the system backup behind each History row was
// taken AFTER the change it described (a post-change
// snapshot), so "restore" put back the state WITH the
// change. The per-file snapshots had the opposite
// (pre-change) semantics — two restore layers, opposite
// conventions, one UI. Fixed in v0.0.41: mutation backups
// are taken BEFORE the write and stamped semantics="before"
// with the change's description; restores stamp their
// safety backup the same way, so a restore is itself
// undoable and the newest History entry describes the
// RESTORE, never re-logging the original change.
//
// This suite proves, over HTTP, for each app area:
//   mutate → newest backup is a pre-change backup →
//   Restore folder (History) → the area's section of the
//   data file is byte-identical to before the mutation →
//   the newest History entry describes the restore.
// Plus the other two mechanisms (Backups page folder
// restore, downloaded-ZIP upload restore) and the per-file
// snapshot restore.
//
// Run: node frontend/tests/restore-matrix.test.mjs
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-restore41-"));
// Seed with the DNS/DHCP cleaner enabled (same pre-seed as
// undo-matrix) so that area is covered too.
{
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf-8"));
  seed.ad.ad_tools_enabled = true;
  seed.ad.cleaner_enabled = true;
  for (const a of seed.apps) if (a.id === "dns-dhcp-cleaner") a.visibility.navbar_logged_in = true;
  seed.dns_dhcp = {
    enabled: true, domain: "example.local",
    sites: [{ key: "site-a", name: "Site A", dns_server: "dc01.example.local", dhcp_server: "dhcp01.example.local", network: "10.0.0.0/16" }],
    active_site: "site-a", dns_servers: [], dhcp_servers: [], scan_ranges: ["192.168.0.0/24"], scopes: ["10.0.1.0/24"],
    creds: {}, ping_concurrency: 20, ping_timeout_secs: 2, baseline: {}, runs: [],
  };
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seed, null, 2));
}
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);
const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const cookies = new Map();
async function api(path, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (cookies.size) headers.cookie = [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
  const r = await fetch(`${BASE}${path}`, { redirect: "manual", ...opts, headers });
  for (const sc of r.headers.getSetCookie?.() ?? []) {
    const [pair] = sc.split(";");
    const i = pair.indexOf("=");
    if (i > 0) cookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  return r;
}
const form = (obj) => ({
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams(obj).toString(),
});
const jsonPost = (obj) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(obj),
});
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
const section = (d, key) => JSON.stringify(d[key]);
function newestBackup() {
  // NB: manifest timestamps are SECOND-precision, and a
  // mutate→restore cycle creates several backups per second.
  // The folder NAME embeds a millisecond stamp
  // (YYYYMMDD-HHMMSS-mmm), so the newest backup is the
  // lexicographically greatest folder name.
  const dir = join(DATA, "backups");
  let best = null;
  for (const name of readdirSync(dir)) {
    const mp = join(dir, name, "manifest.json");
    if (!existsSync(mp)) continue;
    if (!best || name > best.name) best = { name, ...JSON.parse(readFileSync(mp, "utf-8")) };
    // v0.0.77: descriptions are {en, ja} objects (old plain
    // strings still load); this harness asserts the English.
    if (best && best.description && typeof best.description === "object") best.description = best.description.en;
  }
  return best;
}

/// One app area through the History "Restore folder"
/// mechanism. `mutate` performs the change; `key` is the
/// top-level AdmFile section that must come back identical.
async function areaViaHistory(label, key, mutate, changed) {
  const before = section(readData(), key);
  await mutate();
  await sleep(200);
  check(`${label}: mutation persisted`, changed(readData()));
  const b = newestBackup();
  check(`${label}: newest backup is pre-change (semantics=before)`, !!b && b.semantics === "before", b ? b.description : "no backup");
  const r = await api("/admin/history/restore-backup", form({ name: b.name }));
  check(`${label}: Restore folder accepted`, r.status === 303 || r.status === 302, `HTTP ${r.status}`);
  await sleep(200);
  check(`${label}: section restored byte-identical`, section(readData(), key) === before);
  const after = newestBackup();
  check(`${label}: newest entry describes the RESTORE`, !!after && after.description.startsWith("Restored the state saved in"), after?.description ?? "");
  check(`${label}: restore's own backup is also pre-change`, !!after && after.semantics === "before");
}

try {
  await waitForServer();
  let r = await api("/login", form({ username: "admin", password: "admin" }));
  if (r.status !== 303 && r.status !== 302) throw new Error(`login: HTTP ${r.status}`);
  await sleep(300);

  // ---- FIGA'S EXACT CASE: kanban board rename --------------
  {
    const d0 = readData();
    const main = d0.kanban.boards.find((b) => b.title === "Main Board") ?? d0.kanban.boards[0];
    check("kanban setup: a board exists", !!main);
    await areaViaHistory("kanban board rename (Figa's repro)", "kanban",
      () => api(`/kanban/boards/${main.id}`, form({ title: "main stuff duties01" })),
      (d) => d.kanban.boards.some((b) => b.title === "main stuff duties01"));
    // …and the app serves the restored name immediately.
    const page = await (await api("/kanban")).text();
    check("kanban: /kanban serves the restored board name", page.includes("Main Board") && !page.includes("main stuff duties01"));
    // A subsequent unrelated mutation must not resurrect the
    // renamed value (no stale in-memory copy overwriting).
    await api("/kanban/boards", form({ title: "ZqxAfterRestore" }));
    await sleep(200);
    const d1 = readData();
    check("kanban: later mutation keeps the restored name", d1.kanban.boards.some((b) => b.title === "Main Board") && !d1.kanban.boards.some((b) => b.title === "main stuff duties01"));
  }

  // ---- Trees ------------------------------------------------
  await areaViaHistory("bookmarks tree: add node", "tree",
    () => api("/admin/nodes?tree=bookmarks", form({ kind: "link", title: "ZqxRestoreNode", url: "https://zqx.example", in_navbar: "1" })),
    (d) => JSON.stringify(d.tree).includes("ZqxRestoreNode"));
  await areaViaHistory("administrative tree: add node", "admin_tree",
    () => api("/admin/nodes?tree=admin", form({ kind: "link", title: "ZqxRestoreAdminNode", url: "https://zqx-admin.example", in_navbar: "1" })),
    (d) => JSON.stringify(d.admin_tree).includes("ZqxRestoreAdminNode"));
  await areaViaHistory("tree rename", "tree",
    () => api("/admin/trees/bookmarks/rename", form({ name: "ZqxRenamedTree" })),
    // Tree display names live in the registry inside the
    // tree section (tree.trees[]), not at tree.name.
    (d) => d.tree.trees?.find((t) => t.id === "bookmarks")?.name === "ZqxRenamedTree");

  // ---- My Bookmarks ------------------------------------------
  await areaViaHistory("my bookmarks: add item", "admin_bookmarks",
    () => api("/bookmarks", form({ kind: "link", title: "ZqxRestoreMy", url: "https://zqx-my.example", tags: "", keywords: "" })),
    (d) => JSON.stringify(d.admin_bookmarks).includes("ZqxRestoreMy"));

  // ---- Message board ------------------------------------------
  {
    await api("/panels/board/posts", form({ title: "ZqxRestorePost", html: "<p>seed</p>", author: "admin" }));
    await sleep(200);
    const post = readData().posts.posts.find((p) => p.title === "ZqxRestorePost");
    check("board setup: post created", !!post);
    await areaViaHistory("message board: edit post", "posts",
      () => api(`/panels/board/posts/${post.id}`, form({ title: "ZqxRestorePostEdited", html: "<p>edited</p>", author: "admin" })),
      (d) => d.posts.posts.some((p) => p.title === "ZqxRestorePostEdited"));
  }

  // ---- CopyPasta ------------------------------------------------
  {
    await api("/copypasta/notes", form({ title: "ZqxRestoreNote", content: "seed", language: "text", expires_hours: "336" }));
    await sleep(200);
    const note = readData().copypasta.items.find((n) => n.title === "ZqxRestoreNote");
    check("copypasta setup: note created", !!note);
    await areaViaHistory("copypasta: edit note", "copypasta",
      () => api(`/copypasta/${note.id}`, form({ title: "ZqxRestoreNoteEdited", content: "seed v2", language: "text" })),
      (d) => d.copypasta.items.some((n) => n.title === "ZqxRestoreNoteEdited"));
  }

  // ---- Widgets ----------------------------------------------------
  {
    const w = readData().widgets.widgets[0];
    check("widget setup: seed widget exists", !!w);
    await areaViaHistory("widgets: edit widget", "widgets",
      () => api(`/panels/widgets/${w.id}`, form({ title: "ZqxRestoreWidget", html: w.html || "", css: w.css || "", js: w.js || "", height: String(w.height || 180), login_only_present: "1" })),
      (d) => d.widgets.widgets.some((x) => x.title === "ZqxRestoreWidget"));
  }

  // ---- RemoteShell --------------------------------------------------
  {
    await api("/api/remoteshell/hosts", jsonPost({ name: "ZqxRestoreHost", hostname: "zqx.local", method: "bash", username: "root", tags: "" }));
    await sleep(200);
    const host = readData().remoteshell.hosts.find((h) => h.name === "ZqxRestoreHost");
    check("remoteshell setup: host created", !!host);
    await areaViaHistory("remoteshell: edit host", "remoteshell",
      () => api(`/api/remoteshell/hosts/${host.id}`, jsonPost({ name: "ZqxRestoreHostEdited", hostname: "zqx.local", method: "bash", username: "root", tags: "" })),
      (d) => d.remoteshell.hosts.some((h) => h.name === "ZqxRestoreHostEdited"));
  }

  // ---- DNS/DHCP -------------------------------------------------------
  {
    const cfg = await (await api("/dns-dhcp-cleaner/api/config")).json();
    await areaViaHistory("dns/dhcp: config save", "dns_dhcp",
      () => api("/dns-dhcp-cleaner/api/config", jsonPost({ ...cfg, domain: "zqx-restore.local" })),
      (d) => d.dns_dhcp.domain === "zqx-restore.local");
  }

  // ---- Site settings ----------------------------------------------------
  {
    const site = readData().site;
    const siteForm = {
      site_title: "Zqx Restore Title", search_placeholder: site.search_placeholder, search_history_limit: String(site.search_history_limit),
      navbar_position: site.navbar_position || "left", navbar_position_user: site.navbar_position_user || "", default_theme: site.default_theme || "system",
      search_scope_anon: site.search_scope_anon || "", search_scope_user: site.search_scope_user || "",
      flyout_close_delay_secs: "0.3", favicon_url: site.favicon_url || "",
      allow_saved_theme: "1", search_match_label: "1", search_match_url: "1", search_match_tags: "1",
    };
    if (site.search_scope_toggle) siteForm.search_scope_toggle = "1";
    if (site.show_search_scope_label) siteForm.show_search_scope_label = "1";
    if (readData().ad.ad_tools_enabled) siteForm.ad_tools_enabled = "1";
    await areaViaHistory("site settings: save", "site",
      () => api("/admin/site", form(siteForm)),
      (d) => d.site.site_title === "Zqx Restore Title");
  }

  // ---- Users ----------------------------------------------------------------
  await areaViaHistory("users: create user", "users",
    () => api("/admin/users", form({ username: "zqxrestore", password: "zqx-pw", role: "user" })),
    (d) => d.users.users.some((u) => u.username === "zqxrestore"));

  // ---- Mechanism (b): Backups page folder restore ------------------------------
  {
    const before = section(readData(), "kanban");
    const main = readData().kanban.boards[0];
    await api(`/kanban/boards/${main.id}`, form({ title: "ZqxBackupsPageRename" }));
    await sleep(200);
    check("backups-page: rename persisted", readData().kanban.boards.some((b) => b.title === "ZqxBackupsPageRename"));
    const b = newestBackup();
    r = await api(`/admin/backups/${encodeURIComponent(b.name)}/restore`, { method: "POST" });
    check("backups-page: restore accepted", r.status === 303 || r.status === 302, `HTTP ${r.status}`);
    await sleep(200);
    check("backups-page: kanban section restored", section(readData(), "kanban") === before);
    check("backups-page: restore described in History", newestBackup().description.startsWith("Restored the state saved in backup folder"), newestBackup().description);
  }

  // ---- Mechanism (c): downloaded ZIP → upload restore ---------------------------
  {
    const site = readData().site;
    const mkSite = (title) => {
      const f = {
        site_title: title, search_placeholder: site.search_placeholder, search_history_limit: String(site.search_history_limit),
        navbar_position: site.navbar_position || "left", navbar_position_user: site.navbar_position_user || "", default_theme: site.default_theme || "system",
        search_scope_anon: site.search_scope_anon || "", search_scope_user: site.search_scope_user || "",
        flyout_close_delay_secs: "0.3", favicon_url: site.favicon_url || "",
        allow_saved_theme: "1", search_match_label: "1", search_match_url: "1", search_match_tags: "1",
      };
      if (site.search_scope_toggle) f.search_scope_toggle = "1";
      if (site.show_search_scope_label) f.show_search_scope_label = "1";
      f.ad_tools_enabled = "1";
      return f;
    };
    await api("/admin/site", form(mkSite("Zqx Zip State A")));
    await sleep(200);
    const dl = await api("/admin/backup/download");
    check("zip: download works", dl.ok, `HTTP ${dl.status}`);
    const zipBytes = await dl.arrayBuffer();
    await api("/admin/site", form(mkSite("Zqx Zip State B")));
    await sleep(200);
    check("zip: second state persisted", readData().site.site_title === "Zqx Zip State B");
    const fd = new FormData();
    fd.append("backup", new Blob([zipBytes], { type: "application/zip" }), "backup.zip");
    r = await api("/admin/backup/restore", { method: "POST", body: fd });
    check("zip: upload restore accepted", r.status === 303 || r.status === 302, `HTTP ${r.status}`);
    await sleep(200);
    check("zip: state A restored from the uploaded zip", readData().site.site_title === "Zqx Zip State A");
    check("zip: restore described in History", newestBackup().description.startsWith("Restored the state saved in the uploaded backup"), newestBackup().description);
  }

  // ---- Mechanism (a2): per-file snapshot restore ---------------------------------
  {
    const before = section(readData(), "tree");
    await api("/admin/nodes?tree=bookmarks", form({ kind: "link", title: "ZqxSnapNode", url: "https://zqx-snap.example", in_navbar: "1" }));
    await sleep(200);
    check("snapshot: node persisted", JSON.stringify(readData().tree).includes("ZqxSnapNode"));
    const dir = join(DATA, "history", "admindash4");
    // Timestamped snapshot files only — the folder also holds
    // descriptions.json (the History "What changed" sidecar),
    // which is not a snapshot.
    const snaps = readdirSync(dir).filter((f) => /^\d{8}_\d{6}_\d{3}\.json$/.test(f)).sort();
    const newest = snaps[snaps.length - 1];
    r = await api("/admin/history/restore", form({ name: newest }));
    check("snapshot: restore accepted", r.status === 303 || r.status === 302, `HTTP ${r.status}`);
    await sleep(200);
    check("snapshot: tree section restored", section(readData(), "tree") === before);
  }

  // ---- Restore of a restore (the safety backup undoes the restore) ----------------
  {
    const before = section(readData(), "kanban");
    const main = readData().kanban.boards[0];
    await api(`/kanban/boards/${main.id}`, form({ title: "ZqxTwiceRenamed" }));
    await sleep(200);
    const b1 = newestBackup();
    await api("/admin/history/restore-backup", form({ name: b1.name }));
    await sleep(200);
    check("twice: first restore reverted", section(readData(), "kanban") === before);
    const safety = newestBackup();
    await api("/admin/history/restore-backup", form({ name: safety.name }));
    await sleep(200);
    check("twice: restoring the safety backup re-applies the rename", readData().kanban.boards.some((b) => b.title === "ZqxTwiceRenamed"));
  }

  console.log(failures === 0 ? "\nALL RESTORE-MATRIX CHECKS PASSED" : `\n${failures} FAILURE(S)`);
} finally {
  server.kill();
}
process.exit(failures === 0 ? 0 : 1);


