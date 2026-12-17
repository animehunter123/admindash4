
// admindash4 v0.0.40 — the undo MATRIX (HTTP level).
//
// Figa's rule: EVERY CRUD mutation in EVERY app must (a) persist
// atomically to admindash4.json, (b) answer with an undo token
// whose POST /api/undo/{token} actually reverts the change, and
// (c) leave a History entry whose page shows the change (the
// plain-language description / minidiff names the item). v0.0.39
// covered the deletes/creates of the day; this suite covers the
// round-2 gaps the v0.0.40 audit found (board edit/clone/pin/
// protect/move, widget edit/move/toggles, CopyPasta edit/
// duplicate/favourite/protect/upload, RemoteShell create/edit,
// tree up/down/place/move incl. into-My-Bookmarks, cleanup-all,
// Manage users/site/theme/apps/shortcuts/AD, ButtonBoard tag
// add + autosort, DNS/DHCP config + review marks, kanban card
// edit/clone/move + column colour/move) — one row per mutation.
//
// The REAL-UI proof for representative flows lives in the
// browser suites (kanban-undo-browser, undo-sweep-browser);
// this suite is the breadth check that no endpoint was missed.
//
// Run: node frontend/tests/undo-matrix.test.mjs
import { spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..", "..");
const PORT = 10000 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
let failures = 0;
function check(name, cond, extra = "") {
  if (cond) console.log(`ok   ${name}`);
  else { failures++; console.log(`FAIL ${name} ${extra}`); }
}

const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "ad4-matrix-"));
// Pre-seed: AD tools on (the AD save + cleaner gates need it),
// the cleaner app reachable, and one cleaner run with a finding
// (for the review-mark row).
{
  const seed = JSON.parse(await fs.readFile(path.join(root, "backend/seed/admindash4.json"), "utf8"));
  seed.ad.ad_tools_enabled = true;
  seed.ad.cleaner_enabled = true;
  for (const a of seed.apps) {
    if (a.id === "dns-dhcp-cleaner") a.visibility.navbar_logged_in = true;
  }
  seed.dns_dhcp = {
    enabled: true,
    domain: "example.local",
    sites: [{ key: "site-a", name: "Site A", dns_server: "dc01.example.local", dhcp_server: "dhcp01.example.local", network: "10.0.0.0/16" }],
    active_site: "site-a",
    dns_servers: [], dhcp_servers: [], scan_ranges: ["192.168.0.0/24"], scopes: ["10.0.1.0/24"],
    creds: {}, ping_concurrency: 20, ping_timeout_secs: 2, baseline: {},
    runs: [{
      id: "run-matrix-1", step: 1, step_name: "Step 1", site: "site-a",
      started_at: "2026-01-01T00:00:00Z", finished_at: "2026-01-01T00:01:00Z",
      status: "done", counts: {}, error: "",
      findings: [{ hostname: "mxhost", ip: "10.0.0.9", mac: "", zone: "example.local", scope: "10.0.1.0/24", detail: "matrix finding", reviewed: false, run_id: "run-matrix-1", run_index: 0 }],
      finding_total: 1, planned: [],
    }],
  };
  await fs.writeFile(path.join(dataDir, "admindash4.json"), JSON.stringify(seed));
}
const dataFile = path.join(dataDir, "admindash4.json");
const readData = async () => JSON.parse(await fs.readFile(dataFile, "utf8"));

const server = spawn(path.join(root, "backend/target/debug/admindash4"), [], {
  env: { ...process.env, DATA_DIR: dataDir, STATIC_DIR: path.join(root, "frontend/dist"), PORT: String(PORT), DEV: "1" },
  cwd: path.join(root, "backend"),
  stdio: "ignore",
});

let cookie = "";
async function api(p, opts = {}) {
  const r = await fetch(BASE + p, { redirect: "manual", ...opts, headers: { ...(opts.headers || {}), ...(cookie ? { Cookie: cookie } : {}) } });
  const sc = r.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0];
  return r;
}
const form = (obj) => ({ method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(obj).toString() });
const json = (obj) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) });

function tokenOf(r, bodyText) {
  const h = r.headers.get("x-ad4-undo-token");
  if (h) return h;
  const loc = r.headers.get("location") || "";
  const m = loc.match(/[?&]undo=([A-Za-z0-9-]+)/);
  if (m) return m[1];
  if (bodyText) {
    try { return JSON.parse(bodyText).undo_token || null; } catch { return null; }
  }
  return null;
}

let historyCache = "";
async function historyShows(needle) {
  const r = await api("/admin/history");
  historyCache = await r.text();
  return historyCache.includes(needle);
}

/** One matrix row: mutate -> token? -> persisted? -> undo -> reverted? -> history? */
async function row(name, mutate, isMutated, isReverted, historyNeedle) {
  const r = await mutate();
  const bodyText = r.status >= 300 && r.status < 400 ? "" : await r.text().catch(() => "");
  const token = tokenOf(r, bodyText);
  check(`${name}: mutation ok (status ${r.status})`, r.status >= 200 && r.status < 400);
  check(`${name}: undo token issued`, !!token);
  check(`${name}: persisted to admindash4.json`, await isMutated());
  if (token) {
    const u = await api(`/api/undo/${token}`, { method: "POST" });
    check(`${name}: undo accepted`, u.status === 200, `got ${u.status}`);
    check(`${name}: undo reverted the change`, await isReverted());
  }
  if (historyNeedle) check(`${name}: history shows it`, await historyShows(historyNeedle));
}

try {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE + "/"); if (r.ok) break; } catch { /* wait */ }
    await new Promise((res) => setTimeout(res, 200));
  }
  const login = await api("/login", form({ username: "admin", password: "admin" }));
  check("login", login.status === 303 || login.status === 200, `got ${login.status}`);

  const d0 = await readData();
  const findNode = (nodes, pred) => {
    for (const n of nodes || []) {
      if (pred(n)) return n;
      const hit = findNode(n.children, pred);
      if (hit) return hit;
    }
    return null;
  };

  // ---------------- Message Board ----------------
  await api("/panels/board/posts", form({ title: "ZqxBoardSeed", html: "<p>seed body</p>", author: "admin" }));
  let d = await readData();
  const post = d.posts.posts.find((p) => p.title === "ZqxBoardSeed");
  check("board setup: post created", !!post);
  const postId = post.id;
  await row("board edit post",
    () => api(`/panels/board/posts/${postId}`, form({ title: "ZqxBoardEdited", html: "<p>edited</p>", author: "admin" })),
    async () => (await readData()).posts.posts.find((p) => p.id === postId)?.title === "ZqxBoardEdited",
    async () => (await readData()).posts.posts.find((p) => p.id === postId)?.title === "ZqxBoardSeed",
    "ZqxBoardEdited");
  await row("board clone post",
    () => api(`/panels/board/posts/${postId}/clone`, { method: "POST" }),
    async () => (await readData()).posts.posts.some((p) => p.title === "ZqxBoardSeed (copy)"),
    async () => !(await readData()).posts.posts.some((p) => p.title === "ZqxBoardSeed (copy)"),
    "ZqxBoardSeed (copy)");
  await row("board pin post",
    () => api(`/panels/board/posts/${postId}/pin`, { method: "POST" }),
    async () => (await readData()).posts.posts.find((p) => p.id === postId)?.pinned === true,
    async () => (await readData()).posts.posts.find((p) => p.id === postId)?.pinned === false,
    null);
  await row("board protect post",
    () => api(`/panels/board/posts/${postId}/protect`, { method: "POST" }),
    async () => (await readData()).posts.posts.find((p) => p.id === postId)?.protected === true,
    async () => (await readData()).posts.posts.find((p) => p.id === postId)?.protected === false,
    null);
  await api("/panels/board/posts", form({ title: "ZqxBoardSecond", html: "<p>two</p>", author: "admin" }));
  d = await readData();
  const second = d.posts.posts.find((p) => p.title === "ZqxBoardSecond");
  const orderBefore = d.posts.posts.map((p) => p.id).join(",");
  await row("board move post",
    () => api(`/panels/board/posts/${postId}/move`, json({ before: second.id })),
    async () => (await readData()).posts.posts.map((p) => p.id).join(",") !== orderBefore,
    async () => (await readData()).posts.posts.map((p) => p.id).join(",") === orderBefore,
    null);

  // ---------------- Widgets ----------------
  d = await readData();
  const widget = d.widgets.widgets[0];
  check("widget setup: seed widget exists", !!widget);
  const wid = widget.id;
  const wform = (title) => form({ title, html: widget.html || "", css: widget.css || "", js: widget.js || "", height: String(widget.height || 180), login_only_present: "1" });
  await row("widget edit",
    () => api(`/panels/widgets/${wid}`, wform("ZqxWidgetEdited")),
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.title === "ZqxWidgetEdited",
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.title === widget.title,
    "ZqxWidgetEdited");
  const wBefore = (await readData()).widgets.widgets.map((w) => w.id).join(",");
  const wList = (await readData()).widgets.widgets;
  const wOther = wList[wList.length - 1]?.id !== wid ? wList[wList.length - 1] : wList[0];
  if (wOther && wOther.id !== wid) {
    await row("widget move",
      () => api(`/panels/widgets/${wid}/move`, json({ before: wOther.id })),
      async () => (await readData()).widgets.widgets.map((w) => w.id).join(",") !== wBefore,
      async () => (await readData()).widgets.widgets.map((w) => w.id).join(",") === wBefore,
      null);
  }
  await row("widget pin",
    () => api(`/panels/widgets/${wid}/pin`, { method: "POST" }),
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.pinned === !widget.pinned,
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.pinned === widget.pinned,
    null);
  await row("widget protect",
    () => api(`/panels/widgets/${wid}/protect`, { method: "POST" }),
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.protected === !widget.protected,
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.protected === widget.protected,
    null);
  await row("widget enable toggle",
    () => api(`/panels/widgets/${wid}/toggle`, { method: "POST" }),
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.enabled === !widget.enabled,
    async () => (await readData()).widgets.widgets.find((w) => w.id === wid)?.enabled === widget.enabled,
    null);

  // ---------------- CopyPasta ----------------
  await row("copypasta note create",
    () => api("/copypasta/notes", form({ title: "ZqxNote", content: "zqx body", language: "text", expires_hours: "336" })),
    async () => (await readData()).copypasta.items.some((i) => i.title === "ZqxNote"),
    async () => !(await readData()).copypasta.items.some((i) => i.title === "ZqxNote"),
    "ZqxNote");
  await api("/copypasta/notes", form({ title: "ZqxNoteSeed", content: "seed", language: "text", expires_hours: "336" }));
  d = await readData();
  const cp = d.copypasta.items.find((i) => i.title === "ZqxNoteSeed");
  const cpId = cp.id;
  await row("copypasta edit",
    () => api(`/copypasta/${cpId}`, form({ title: "ZqxNoteEdited", content: "seed v2", language: "text" })),
    async () => (await readData()).copypasta.items.find((i) => i.id === cpId)?.title === "ZqxNoteEdited",
    async () => (await readData()).copypasta.items.find((i) => i.id === cpId)?.title === "ZqxNoteSeed",
    "ZqxNoteEdited");
  await row("copypasta duplicate",
    () => api(`/copypasta/${cpId}/duplicate`, { method: "POST" }),
    async () => (await readData()).copypasta.items.filter((i) => i.title.startsWith("ZqxNoteSeed")).length >= 2,
    async () => (await readData()).copypasta.items.filter((i) => i.title.startsWith("ZqxNoteSeed")).length === 1,
    null);
  await row("copypasta favourite",
    () => api(`/copypasta/${cpId}/favorite`, { method: "POST" }),
    async () => (await readData()).copypasta.items.find((i) => i.id === cpId)?.favorite === true,
    async () => (await readData()).copypasta.items.find((i) => i.id === cpId)?.favorite === false,
    null);
  await row("copypasta protect",
    () => api(`/copypasta/${cpId}/protect`, { method: "POST" }),
    async () => (await readData()).copypasta.items.find((i) => i.id === cpId)?.protected === true,
    async () => (await readData()).copypasta.items.find((i) => i.id === cpId)?.protected === false,
    null);
  {
    const fd = new FormData();
    fd.append("title", "ZqxUpload");
    fd.append("file", new Blob(["zqx file bytes"], { type: "text/plain" }), "zqx.txt");
    await row("copypasta file upload",
      () => api("/api/copypasta/files", { method: "POST", body: fd }),
      async () => (await readData()).copypasta.items.some((i) => i.title === "ZqxUpload"),
      async () => !(await readData()).copypasta.items.some((i) => i.title === "ZqxUpload"),
      "ZqxUpload");
    const filesDir = path.join(dataDir, "copypasta", "files");
    const leftovers = await fs.readdir(filesDir).catch(() => []);
    check("copypasta upload undo removed the file bytes", !leftovers.some((f) => f.includes("zqx")), leftovers.join(","));
  }

  // ---------------- RemoteShell ----------------
  let hostId = null;
  await row("remoteshell host create",
    () => api("/api/remoteshell/hosts", json({ name: "ZqxHost", hostname: "zqx.local", method: "bash", username: "root", tags: "" })),
    async () => { const h = (await readData()).remoteshell.hosts.find((x) => x.name === "ZqxHost"); hostId = h?.id; return !!h; },
    async () => !(await readData()).remoteshell.hosts.some((x) => x.name === "ZqxHost"),
    "ZqxHost");
  await api("/api/remoteshell/hosts", json({ name: "ZqxHostSeed", hostname: "seed.local", method: "bash", username: "root", tags: "" }));
  d = await readData();
  const seedHost = d.remoteshell.hosts.find((x) => x.name === "ZqxHostSeed");
  await row("remoteshell host edit",
    () => api(`/api/remoteshell/hosts/${seedHost.id}`, json({ name: "ZqxHostEdited", hostname: "seed.local", method: "bash", username: "root", tags: "" })),
    async () => (await readData()).remoteshell.hosts.find((x) => x.id === seedHost.id)?.name === "ZqxHostEdited",
    async () => (await readData()).remoteshell.hosts.find((x) => x.id === seedHost.id)?.name === "ZqxHostSeed",
    "ZqxHostEdited");
  await row("remoteshell group create",
    () => api("/api/remoteshell/host-groups", json({ name: "ZqxGroup", host_ids: [], tags: "" })),
    async () => (await readData()).remoteshell.host_groups.some((g) => g.name === "ZqxGroup"),
    async () => !(await readData()).remoteshell.host_groups.some((g) => g.name === "ZqxGroup"),
    "ZqxGroup");
  await api("/api/remoteshell/host-groups", json({ name: "ZqxGroupSeed", host_ids: [], tags: "" }));
  d = await readData();
  const seedGroup = d.remoteshell.host_groups.find((g) => g.name === "ZqxGroupSeed");
  await row("remoteshell group edit",
    () => api(`/api/remoteshell/host-groups/${seedGroup.id}`, json({ name: "ZqxGroupEdited", host_ids: [], tags: "" })),
    async () => (await readData()).remoteshell.host_groups.find((g) => g.id === seedGroup.id)?.name === "ZqxGroupEdited",
    async () => (await readData()).remoteshell.host_groups.find((g) => g.id === seedGroup.id)?.name === "ZqxGroupSeed",
    null);
  await row("remoteshell command create",
    () => api("/api/remoteshell/commands", json({ label: "ZqxCmd", method: "bash", command: "echo zqx", is_script: false, tags: "", target_host: "", target_group: "" })),
    async () => (await readData()).remoteshell.saved_commands.some((c) => c.label === "ZqxCmd"),
    async () => !(await readData()).remoteshell.saved_commands.some((c) => c.label === "ZqxCmd"),
    "ZqxCmd");
  await api("/api/remoteshell/commands", json({ label: "ZqxCmdSeed", method: "bash", command: "echo seed", is_script: false, tags: "", target_host: "", target_group: "" }));
  d = await readData();
  const seedCmd = d.remoteshell.saved_commands.find((c) => c.label === "ZqxCmdSeed");
  await row("remoteshell command edit",
    () => api(`/api/remoteshell/commands/${seedCmd.id}`, json({ label: "ZqxCmdEdited", method: "bash", command: "echo seed2", is_script: false, tags: "", target_host: "", target_group: "" })),
    async () => (await readData()).remoteshell.saved_commands.find((c) => c.id === seedCmd.id)?.label === "ZqxCmdEdited",
    async () => (await readData()).remoteshell.saved_commands.find((c) => c.id === seedCmd.id)?.label === "ZqxCmdSeed",
    null);

  // ---------------- Tree nodes: up/down/place/move/cleanup ----------------
  const nodeForm = (title) => form({ kind: "link", title, url: "https://example.com/" + title, tags: "", keywords: "" });
  await api("/admin/nodes", nodeForm("ZqxMover"));
  await api("/admin/nodes", nodeForm("ZqxAnchor"));
  d = await readData();
  const mover = findNode(d.tree.nodes, (n) => n.title === "ZqxMover");
  const rootTitles = () => readData().then((x) => x.tree.nodes.map((n) => n.title));
  const moverIdx = (await rootTitles()).indexOf("ZqxMover");
  await row("tree node down",
    () => api(`/admin/nodes/${mover.id}/down`, { method: "POST" }),
    async () => (await rootTitles()).indexOf("ZqxMover") === moverIdx + 1,
    async () => (await rootTitles()).indexOf("ZqxMover") === moverIdx,
    null);
  await row("tree node up",
    () => api(`/admin/nodes/${mover.id}/up`, { method: "POST" }),
    async () => (await rootTitles()).indexOf("ZqxMover") === moverIdx - 1,
    async () => (await rootTitles()).indexOf("ZqxMover") === moverIdx,
    null);
  await row("tree node place",
    () => api(`/admin/nodes/${mover.id}/place`, form({ parent: "", index: "0" })),
    async () => (await rootTitles())[0] === "ZqxMover",
    async () => (await rootTitles()).indexOf("ZqxMover") === moverIdx,
    null);
  d = await readData();
  const folder = d.tree.nodes.find((n) => n.children?.length && n.title === "Virtualization") || d.tree.nodes.find((n) => n.children?.length);
  await row("tree move (same tree, into folder)",
    () => api(`/admin/nodes/${mover.id}/move`, form({ dest: `bookmarks|${folder.id}` })),
    async () => { const x = await readData(); return !x.tree.nodes.some((n) => n.id === mover.id) && !!findNode(x.tree.nodes, (n) => n.id === mover.id); },
    async () => { const x = await readData(); return x.tree.nodes.some((n) => n.id === mover.id); },
    null);
  await row("tree move (cross-tree to Administrative)",
    () => api(`/admin/nodes/${mover.id}/move`, form({ dest: "admin|" })),
    async () => { const x = await readData(); return !findNode(x.tree.nodes, (n) => n.id === mover.id) && !!findNode(x.admin_tree.nodes, (n) => n.id === mover.id); },
    async () => { const x = await readData(); return !!findNode(x.tree.nodes, (n) => n.id === mover.id) && !findNode(x.admin_tree.nodes, (n) => n.id === mover.id); },
    null);
  await row("tree move (into My Bookmarks)",
    () => api(`/admin/nodes/${mover.id}/move`, form({ dest: "my|" })),
    async () => { const x = await readData(); return !findNode(x.tree.nodes, (n) => n.id === mover.id) && JSON.stringify(x.admin_bookmarks).includes("ZqxMover"); },
    async () => { const x = await readData(); return !!findNode(x.tree.nodes, (n) => n.id === mover.id) && !JSON.stringify(x.admin_bookmarks).includes("ZqxMover"); },
    null);
  // cleanup-all (tree scope)
  await api("/admin/nodes", nodeForm("ZqxCleanupA"));
  await api("/admin/nodes", nodeForm("ZqxCleanupB"));
  await row("cleanup delete-all (tree)",
    () => api("/admin/nodes/cleanup", form({ tree: "", cq: "ZqxCleanup", ctag: "" })),
    async () => { const x = await readData(); return !findNode(x.tree.nodes, (n) => n.title.startsWith("ZqxCleanup")); },
    async () => { const x = await readData(); return !!findNode(x.tree.nodes, (n) => n.title === "ZqxCleanupA") && !!findNode(x.tree.nodes, (n) => n.title === "ZqxCleanupB"); },
    "ZqxCleanupA");
  // cleanup-all (my scope)
  await api("/bookmarks", form({ kind: "link", title: "ZqxCleanupMy", url: "https://example.com/my", tags: "", keywords: "" }));
  await row("cleanup delete-all (my bookmarks)",
    () => api("/admin/nodes/cleanup", form({ tree: "my", cq: "ZqxCleanupMy", ctag: "" })),
    async () => !(JSON.stringify((await readData()).admin_bookmarks).includes("ZqxCleanupMy")),
    async () => JSON.stringify((await readData()).admin_bookmarks).includes("ZqxCleanupMy"),
    null);

  // ---------------- Manage: users ----------------
  await row("user create",
    () => api("/admin/users", form({ username: "zqxuser", password: "zqx-pw", role: "user" })),
    async () => (await readData()).users.users.some((u) => u.username === "zqxuser"),
    async () => !(await readData()).users.users.some((u) => u.username === "zqxuser"),
    "zqxuser");
  await api("/admin/users", form({ username: "zqxedit", password: "zqx-pw", role: "user" }));
  await row("user edit + rename",
    () => api("/admin/users/zqxedit", form({ username: "zqxrenamed", password: "", role: "editor" })),
    async () => (await readData()).users.users.some((u) => u.username === "zqxrenamed" && u.role === "editor"),
    async () => { const us = (await readData()).users.users; return us.some((u) => u.username === "zqxedit" && u.role === "user") && !us.some((u) => u.username === "zqxrenamed"); },
    "zqxrenamed");
  await row("user clone",
    () => api("/admin/users/zqxedit/clone", form({ username: "zqxclone", role: "user" })),
    async () => (await readData()).users.users.some((u) => u.username === "zqxclone"),
    async () => !(await readData()).users.users.some((u) => u.username === "zqxclone"),
    "zqxclone");

  // ---------------- Manage: site / theme / apps / shortcuts / AD ----------------
  d = await readData();
  const site = d.site;
  const siteForm = {
    site_title: "Zqx Site Title", search_placeholder: site.search_placeholder, search_history_limit: String(site.search_history_limit),
    navbar_position: site.navbar_position || "left", navbar_position_user: site.navbar_position_user || "", default_theme: site.default_theme || "system",
    search_scope_anon: site.search_scope_anon || "", search_scope_user: site.search_scope_user || "",
    flyout_close_delay_secs: "0.3", favicon_url: site.favicon_url || "",
    allow_saved_theme: "1", search_match_label: "1", search_match_url: "1", search_match_tags: "1",
  };
  if (site.search_scope_toggle) siteForm.search_scope_toggle = "1";
  if (site.buttonboard_open_full_default) siteForm.buttonboard_open_full_default = "1";
  if (d.ad.ad_tools_enabled) siteForm.ad_tools_enabled = "1";
  await row("manage site save",
    () => api("/admin/site", form(siteForm)),
    async () => (await readData()).site.site_title === "Zqx Site Title",
    async () => (await readData()).site.site_title === site.site_title,
    "Zqx Site Title");
  const themeBefore = (await readData()).site.default_theme;
  await row("manage theme default save",
    () => api("/admin/theme", form({ theme: themeBefore === "dark" ? "light" : "dark" })),
    async () => (await readData()).site.default_theme !== themeBefore,
    async () => (await readData()).site.default_theme === themeBefore,
    null);
  d = await readData();
  const appsForm = {};
  // v0.0.45: the form keys are the 2x2 grid's (vis_<id>_<slot>);
  // the old single homepage flag is the two audience slots now.
  for (const a of d.apps) {
    if (a.visibility.homepage_anon) appsForm[`vis_${a.id}_homepage_anon`] = "1";
    if (a.visibility.homepage_user) appsForm[`vis_${a.id}_homepage_user`] = "1";
    if (a.visibility.navbar_anon) appsForm[`vis_${a.id}_navbar_anon`] = "1";
    if (a.visibility.navbar_logged_in) appsForm[`vis_${a.id}_navbar_user`] = "1";
  }
  appsForm.vis_copypasta_homepage_anon = "1"; // seed: false -> the mutation
  appsForm.vis_copypasta_homepage_user = "1";
  await row("manage pages & sections save",
    () => api("/admin/apps", form(appsForm)),
    async () => (await readData()).apps.find((a) => a.id === "copypasta")?.visibility.homepage_anon === true,
    async () => (await readData()).apps.find((a) => a.id === "copypasta")?.visibility.homepage_anon === false,
    null);
  const scList = await (await api("/api/shortcuts")).json();
  const scAction = scList[0]?.action || "search";
  await row("shortcut create",
    () => api("/admin/shortcuts", form({ key: "ctrl+shift+9", action: scAction, label: "Zqx Shortcut", enabled: "1" })),
    async () => (await readData()).site.shortcuts.some((s) => s.label === "Zqx Shortcut"),
    async () => !(await readData()).site.shortcuts.some((s) => s.label === "Zqx Shortcut"),
    "Zqx Shortcut");
  d = await readData();
  const scRow = d.site.shortcuts.find((s) => s.label !== "Zqx Shortcut") || d.site.shortcuts[0];
  if (scRow) {
    await row("shortcut edit",
      () => api(`/admin/shortcuts/${scRow.id}`, form({ key: scRow.key, action: scRow.action, label: "Zqx Shortcut Edited", enabled: "1" })),
      async () => (await readData()).site.shortcuts.find((s) => s.id === scRow.id)?.label === "Zqx Shortcut Edited",
      async () => (await readData()).site.shortcuts.find((s) => s.id === scRow.id)?.label === scRow.label,
      null);
  }
  await row("AD settings save",
    () => api("/admin/ad", form({ domain: "zqx.local", username: "zqx-svc", password: "", enabled: "1", cleaner_enabled: "1" })),
    async () => (await readData()).ad.domain === "zqx.local",
    async () => (await readData()).ad.domain !== "zqx.local",
    "zqx.local");

  // ---------------- ButtonBoard ----------------
  await row("buttonboard tag add",
    () => api("/buttonboard/tags/add", json({ tag: "zqxtag" })),
    async () => (await readData()).tags.includes("#zqxtag"),
    async () => !(await readData()).tags.includes("#zqxtag"),
    "zqxtag");
  // NB: the seed ships autosort ON — toggle to the opposite of
  // whatever it currently is, and expect the undo to restore
  // exactly that starting value.
  const autosortStart = (await readData()).site.autosort;
  await row("buttonboard autosort toggle",
    () => api("/buttonboard/autosort", json({ on: !autosortStart })),
    async () => (await readData()).site.autosort === !autosortStart,
    async () => (await readData()).site.autosort === autosortStart,
    null);

  // ---------------- DNS/DHCP cleaner ----------------
  const cfgNow = await (await api("/dns-dhcp-cleaner/api/config")).json();
  await row("dnsdhcp config save",
    () => api("/dns-dhcp-cleaner/api/config", json({ ...cfgNow, domain: "zqx.local" })),
    async () => (await readData()).dns_dhcp.domain === "zqx.local",
    async () => (await readData()).dns_dhcp.domain === "example.local",
    "zqx.local");
  await row("dnsdhcp review mark",
    () => api("/dns-dhcp-cleaner/api/runs/run-matrix-1/reviewed", json({ index: 0, reviewed: true })),
    async () => (await readData()).dns_dhcp.runs[0].findings[0].reviewed === true,
    async () => (await readData()).dns_dhcp.runs[0].findings[0].reviewed === false,
    null);

  // ---------------- Kanban (round-2 kinds) ----------------
  await api("/kanban/boards", form({ title: "ZqxMatrixBoard" }));
  d = await readData();
  const kb = d.kanban.boards.find((b) => b.title === "ZqxMatrixBoard");
  check("kanban setup: board created", !!kb);
  const colId = kb.columns[0].id;
  await api("/kanban/cards", form({ board_id: kb.id, column_id: colId, title: "ZqxKCard", contents: "b", color: "" }));
  d = await readData();
  const kcard = d.kanban.boards.find((b) => b.id === kb.id).columns[0].cards.find((c) => c.title === "ZqxKCard");
  check("kanban setup: card created", !!kcard);
  await row("kanban card edit",
    () => api(`/kanban/cards/${kcard.id}`, form({ board_id: kb.id, title: "ZqxKCardEdited", contents: "b2", color: "" })),
    async () => JSON.stringify((await readData()).kanban).includes("ZqxKCardEdited"),
    async () => !JSON.stringify((await readData()).kanban).includes("ZqxKCardEdited"),
    "ZqxKCardEdited");
  await row("kanban card clone",
    () => api(`/kanban/cards/${kcard.id}/clone?board=${kb.id}`, { method: "POST" }),
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.flatMap((c) => c.cards).filter((c) => c.title.includes("ZqxKCard")).length >= 2,
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.flatMap((c) => c.cards).filter((c) => c.title.includes("ZqxKCard")).length === 1,
    null);
  await api("/kanban/columns", form({ board_id: kb.id, title: "ZqxSecondCol" }));
  d = await readData();
  const kbNow = d.kanban.boards.find((b) => b.id === kb.id);
  const col2 = kbNow.columns.find((c) => c.title === "ZqxSecondCol");
  await row("kanban card move",
    () => api(`/kanban/cards/${kcard.id}/move`, json({ board: kb.id, column_id: col2.id, before: null })),
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.find((c) => c.id === col2.id).cards.some((c) => c.id === kcard.id),
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.find((c) => c.id === colId).cards.some((c) => c.id === kcard.id),
    null);
  const col1Now = (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.find((c) => c.id === colId);
  await row("kanban column colour edit",
    () => api(`/kanban/columns/${colId}`, form({ board_id: kb.id, title: col1Now.title, color: "#ff0000" })),
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.find((c) => c.id === colId)?.color === "#ff0000",
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.find((c) => c.id === colId)?.color !== "#ff0000",
    null);
  const colCountBefore = (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.length;
  await row("kanban column clone",
    () => api(`/kanban/columns/${colId}/clone?board=${kb.id}`, { method: "POST" }),
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.length === colCountBefore + 1,
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.length === colCountBefore,
    null);
  const colOrderBefore = (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.map((c) => c.id).join(",");
  await row("kanban column move",
    () => api(`/kanban/columns/${col2.id}/move`, json({ board: kb.id, before: colId })),
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.map((c) => c.id).join(",") !== colOrderBefore,
    async () => (await readData()).kanban.boards.find((b) => b.id === kb.id).columns.map((c) => c.id).join(",") === colOrderBefore,
    null);

  // ---------------- History descriptions survive backup -> restore ----------------
  await api("/admin/nodes", nodeForm("ZqxRestoreProbe"));
  const hist1 = await (await api("/admin/history")).text();
  check("restore probe: description visible before restore", hist1.includes("ZqxRestoreProbe"));
  const backupName = (hist1.match(/data-[a-z0-9-]+|20\d{6}-\d{6}-\d{3}/) || [])[0];
  // Take the newest backup name from the backups API surface on the page:
  const nameMatch = hist1.match(/name" value="([^"]+)"/);
  const newest = nameMatch?.[1];
  check("restore probe: newest backup identified", !!newest, backupName || "");
  if (newest) {
    await api("/admin/nodes", nodeForm("ZqxAfterProbe"));
    const rr = await api("/admin/history/restore-backup", form({ name: newest }));
    check("restore probe: restore accepted", rr.status === 303 || rr.status === 200, `got ${rr.status}`);
    const hist2 = await (await api("/admin/history")).text();
    check("restore probe: descriptions still shown after restore", hist2.includes("ZqxRestoreProbe") || hist2.includes("history-desc"));
    const dAfter = await readData();
    check("restore probe: data actually reverted (post-probe node gone)", !findNode(dAfter.tree.nodes, (n) => n.title === "ZqxAfterProbe"));
  }

  console.log(failures === 0 ? "undo-matrix: all passed" : `undo-matrix: ${failures} FAILED`);
} finally {
  server.kill("SIGTERM");
}
process.exit(failures ? 1 : 0);


