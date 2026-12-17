// v0.0.75 items harness — Message Board two modes only:
// read/write in Manage -> Role access = full board admin
// (every icon, delete ANY post incl. protected with the
// second confirm, protect/unprotect, edit any post, drag),
// read-only = view only + server 403s. sas/editor (power,
// board read/write by default) see all icons and can delete;
// none/none (read-only) sees none; admin unchanged; anonymous
// unchanged (read-only, no icons). The matrix drives it, not
// the group name: unticking power->board makes sas read-only,
// ticking none->board makes none a board admin. Kanban column
// delete follows the same rule (the identical leftover).
// Real Chromium + a real server throughout.
// Run: node tests/v075-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

const seed = () => JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
const dataJson = (dir) => JSON.parse(readFileSync(join(dir, "admindash4.json"), "utf8"));
const postTitles = (dir) => dataJson(dir).posts.posts.map((p) => p.title);

const PORT = 19300 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v075-"));
{
  const d = seed();
  const mk = (id, title, extra = {}) => ({
    id, author: "admin", title, html: `<p>${title} body</p>`,
    created: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z",
    pinned: false, protected: false, tags: [], ...extra,
  });
  d.posts.posts.push(
    mk("v075-plain", "V075 plain post"),
    mk("v075-prot", "V075 protected post", { protected: true }),
    mk("v075-del", "V075 delete me"),
    mk("v075-protdel", "V075 protected delete me", { protected: true }),
  );
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d, null, 2));
}
const proc = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
proc.log = "";
proc.stdout.on("data", (d) => { proc.log += d; });
proc.stderr.on("data", (d) => { proc.log += d; });

let browser;
try {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(`${BASE}/healthz`); if (r.ok) break; } catch {}
    await sleep(200);
  }
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("dialog", (d) => void d.accept());

  const login = async (username, password) => {
    await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
    return page.evaluate(async (u, p) => {
      await fetch("/logout", { method: "POST" }).catch(() => {});
      const r = await fetch("/login", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: u, password: p }),
      });
      const who = await (await fetch("/auth/whoami")).json();
      return { status: r.status, who };
    }, username, password);
  };
  const logout = async () => {
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.evaluate(async () => { await fetch("/logout", { method: "POST" }).catch(() => {}); });
  };
  const icons = (postId) => page.evaluate((pid) => {
    const row = document.querySelector(`#board-list [data-post-id="${pid}"]`);
    const q = (sel, root = document) => root.querySelectorAll(sel).length;
    return {
      row: !!row,
      pin: row ? q('[data-board-action="pin"]', row) : -1,
      clone: row ? q('[data-board-action="clone"]', row) : -1,
      edit: row ? q('button[hx-get$="/edit"]', row) : -1,
      protect: row ? q('[data-board-action="protect"]', row) : -1,
      del: row ? q('[data-action="delete-post"]', row) : -1,
      grip: row ? q(".post-drag", row) : -1,
      newPost: q('button[hx-get="/panels/board/compose"]'),
      excel: q('a[href="/panels/board/export.xlsx"]'),
      search: q("[data-board-search-toggle]"),
      help: document.body.innerText.includes("Only admins can delete"),
    };
  }, postId);
  const allIcons = (m) => m.row && m.pin === 1 && m.clone === 1 && m.edit === 1 &&
    m.protect === 1 && m.del === 1 && m.grip === 1 && m.newPost >= 1;
  const noWriteIcons = (m) => m.row && m.pin === 0 && m.clone === 0 && m.edit === 0 &&
    m.protect === 0 && m.del === 0 && m.grip === 0 && m.newPost === 0;
  const req = (method, path, body) => page.evaluate(async (method, path, body) => {
    const r = await fetch(path, body === undefined || body === null
      ? { method }
      : { method, headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(body) });
    return { status: r.status, text: (await r.text()).slice(0, 300) };
  }, method, path, body ?? null);
  const confirmTitleIs = async (title) => {
    await page.waitForFunction((t) =>
      document.getElementById("confirm-modal")?.open &&
      document.getElementById("confirm-title")?.textContent === t,
      { timeout: 8000 }, title);
  };

  // ---- sas (power, board read/write): ALL icons, both posts, home + /board
  let r = await login("sas", "operator");
  check("sas logs in as power", r.who.group === "power", JSON.stringify(r.who));
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  let m = await icons("v075-plain");
  check("sas /board: plain post has pin/clone/edit/protect/delete/grip + New post",
    allIcons(m), JSON.stringify(m));
  m = await icons("v075-prot");
  check("sas /board: PROTECTED post also has every icon (edit/delete/protect/grip)",
    allIcons(m), JSON.stringify(m));
  check("sas /board: help text no longer says only admins delete", m.help === false);
  check("sas /board: Excel + search controls present", m.excel >= 1 && m.search >= 1, JSON.stringify(m));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-prot");
  check("sas home panel: protected post has every icon too", allIcons(m), JSON.stringify(m));

  // sas deletes a plain post through the real UI, then Undo restores it.
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await page.click('[data-post-id="v075-del"] [data-action="delete-post"]');
  await confirmTitleIs("Delete this post?");
  await page.click("#confirm-ok");
  await page.waitForFunction(() =>
    !document.querySelector('[data-post-id="v075-del"]'), { timeout: 8000 });
  check("sas deletes a post via the row X (UI)", !postTitles(DATA).includes("V075 delete me"));
  await page.waitForSelector(".toast.undo.show .undo-btn", { timeout: 8000 });
  await page.click(".toast.undo.show .undo-btn");
  await confirmTitleIs("Undo this delete?");
  await page.click("#confirm-ok");
  await sleep(900);
  check("Undo toast restores sas's deleted post",
    postTitles(DATA).includes("V075 delete me"), postTitles(DATA).join(","));

  // sas deletes a PROTECTED post: second confirm, cancel saves, confirm deletes.
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  await page.click('[data-post-id="v075-protdel"] [data-action="delete-post"]');
  await confirmTitleIs("Delete this post?");
  await page.click("#confirm-ok");
  await confirmTitleIs("Delete protected post?");
  await page.click("#confirm-cancel");
  await sleep(600);
  check("sas protected delete: cancel at 2nd confirm keeps the post",
    postTitles(DATA).includes("V075 protected delete me"));
  await page.click('[data-post-id="v075-protdel"] [data-action="delete-post"]');
  await confirmTitleIs("Delete this post?");
  await page.click("#confirm-ok");
  await confirmTitleIs("Delete protected post?");
  await page.click("#confirm-ok");
  await page.waitForFunction(() =>
    !document.querySelector('[data-post-id="v075-protdel"]'), { timeout: 8000 });
  check("sas protected delete: confirming both deletes it",
    !postTitles(DATA).includes("V075 protected delete me"));

  // sas edits ANOTHER author's protected post (author stays admin).
  r = await req("GET", "/panels/board/posts/v075-prot/edit");
  check("sas can open edit form for protected post", r.status === 200, `${r.status}`);
  check("edit form offers Delete to sas", await page.evaluate(async () => {
    const t = await (await fetch("/panels/board/posts/v075-prot/edit")).text();
    return t.includes('data-action="delete-item"');
  }));
  r = await req("POST", "/panels/board/posts/v075-prot",
    { author: "admin", title: "V075 protected post", html: "<p>edited by sas</p>" });
  check("sas edits protected post (200)", r.status === 200, `${r.status} ${r.text}`);
  check("protected post body updated, author kept",
    dataJson(DATA).posts.posts.find((p) => p.id === "v075-prot")?.html.includes("edited by sas") &&
    dataJson(DATA).posts.posts.find((p) => p.id === "v075-prot")?.author === "admin");
  r = await req("POST", "/panels/board/posts/v075-plain/protect", {});
  check("sas protects a post", r.status === 200 &&
    dataJson(DATA).posts.posts.find((p) => p.id === "v075-plain")?.protected === true, `${r.status}`);
  r = await req("POST", "/panels/board/posts/v075-plain/protect", {});
  check("sas unprotects it again", r.status === 200 &&
    dataJson(DATA).posts.posts.find((p) => p.id === "v075-plain")?.protected === false, `${r.status}`);
  r = await req("POST", "/panels/board/posts/v075-prot/pin", {});
  check("sas pins protected post", r.status === 200, `${r.status}`);
  r = await req("POST", "/panels/board/posts/v075-prot/clone", {});
  check("sas clones protected post", r.status === 200 &&
    postTitles(DATA).some((t) => t.startsWith("V075 protected post (copy")), `${r.status}`);
  r = await page.evaluate(async () => {
    const resp = await fetch("/panels/board/posts/v075-prot/move", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ before: null }),
    });
    return resp.status;
  });
  check("sas drag-moves protected post (move endpoint 200)", r === 200, `${r}`);

  // Kanban column delete as sas (power, kanban read/write)
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  const kb = await page.evaluate(() => ({
    delCol: document.querySelectorAll("[data-kanban-delete-column]").length,
    text: document.body.innerText.includes("only admins can delete a column"),
  }));
  check("sas kanban: column delete buttons show", kb.delCol >= 1, JSON.stringify(kb));
  check("kanban intro no longer says only admins delete a column", kb.text === false);
  const kbBoardId = dataJson(DATA).kanban.boards[0].id;
  r = await req("POST", "/kanban/columns", { board_id: kbBoardId, title: "V075 temp column" });
  check("sas creates a kanban column", [200, 303].includes(r.status), `${r.status}`);
  const tempCol = dataJson(DATA).kanban.boards[0].columns.find((c) => c.title === "V075 temp column");
  r = await req("DELETE", `/kanban/columns/${tempCol?.id}?board=${kbBoardId}`);
  check("sas deletes the column (200)", r.status === 200, `${r.status} ${r.text}`);
  check("column actually gone",
    !dataJson(DATA).kanban.boards[0].columns.some((c) => c.title === "V075 temp column"));

  // ---- editor (power): same board-admin icons
  r = await login("editor", "editor");
  check("editor logs in as power", r.who.group === "power", JSON.stringify(r.who));
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-prot");
  check("editor /board: protected post has every icon", allIcons(m), JSON.stringify(m));

  // ---- none/none (read-only): no write icons, reads stay, writes 403
  r = await login("none", "none");
  check("none logs in as none group", r.who.group === "none", JSON.stringify(r.who));
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-plain");
  check("none /board: no write icons, no New post", noWriteIcons(m), JSON.stringify(m));
  check("none /board: read controls stay (Excel/search)",
    m.excel >= 1 && m.search >= 1, JSON.stringify(m));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-plain");
  check("none home panel: no write icons", noWriteIcons(m), JSON.stringify(m));
  for (const [label, method, path, body] of [
    ["create", "POST", "/panels/board/posts", { title: "none post", html: "<p>x</p>", author: "none" }],
    ["edit", "POST", "/panels/board/posts/v075-plain", { author: "admin", title: "V075 plain post", html: "<p>x</p>" }],
    ["delete", "DELETE", "/panels/board/posts/v075-plain", undefined],
    ["protect", "POST", "/panels/board/posts/v075-plain/protect", {}],
    ["pin", "POST", "/panels/board/posts/v075-plain/pin", {}],
    ["clone", "POST", "/panels/board/posts/v075-plain/clone", {}],
    ["compose form", "GET", "/panels/board/compose", undefined],
    ["edit form", "GET", "/panels/board/posts/v075-plain/edit", undefined],
  ]) {
    r = await req(method, path, body);
    check(`none board ${label} refused 403`, r.status === 403, `${r.status}`);
  }
  check("none writes changed nothing", postTitles(DATA).includes("V075 plain post") &&
    !postTitles(DATA).includes("none post"));
  await page.goto(`${BASE}/kanban`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  check("none kanban: no column delete buttons",
    await page.evaluate(() => document.querySelectorAll("[data-kanban-delete-column]").length === 0));
  const firstCol = dataJson(DATA).kanban.boards[0].columns[0].id;
  r = await req("DELETE", `/kanban/columns/${firstCol}?board=${kbBoardId}`);
  check("none kanban column delete refused 403", r.status === 403, `${r.status}`);

  // ---- anonymous: unchanged (read-only, no icons, writes refused)
  await logout();
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-plain");
  check("anonymous /board: no write icons (unchanged)", noWriteIcons(m), JSON.stringify(m));
  r = await req("POST", "/panels/board/posts", { title: "anon post", html: "<p>x</p>", author: "anon" });
  check("anonymous post refused (401, unchanged)", r.status === 401, `${r.status}`);
  r = await req("DELETE", "/panels/board/posts/v075-plain");
  check("anonymous delete refused (401, unchanged)", r.status === 401, `${r.status}`);

  // ---- admin unchanged
  r = await login("admin", "admin");
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-prot");
  check("admin /board: protected post has every icon (unchanged)", allIcons(m), JSON.stringify(m));

  // ---- matrix drives it, not the group name (admin flips the boxes)
  const setAccess = (fields) => req("POST", "/admin/access", fields);
  r = await setAccess({ access_power_board_present: "1" }); // untick power board
  check("admin unticks power->Message Board", [200, 303].includes(r.status), `${r.status}`);
  r = await login("sas", "operator");
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-plain");
  check("matrix flip: sas now read-only on board (no icons)", noWriteIcons(m), JSON.stringify(m));
  r = await req("DELETE", "/panels/board/posts/v075-plain");
  check("matrix flip: sas delete now 403", r.status === 403, `${r.status}`);
  r = await login("admin", "admin");
  r = await setAccess({ access_power_board_present: "1", access_power_board: "1",
                        access_none_board_present: "1", access_none_board: "1",
                        access_none_kanban_present: "1", access_none_kanban: "1" });
  check("admin re-ticks power board + ticks none board/kanban",
    [200, 303].includes(r.status), `${r.status}`);
  r = await login("none", "none");
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-prot");
  check("matrix flip: none is now board admin (every icon on protected post)",
    allIcons(m), JSON.stringify(m));
  r = await req("DELETE", "/panels/board/posts/v075-del");
  check("matrix flip: none deletes a post (200)", r.status === 200, `${r.status} ${r.text}`);
  check("matrix flip: post actually gone", !postTitles(DATA).includes("V075 delete me"));
  r = await login("admin", "admin");
  await setAccess({ access_none_board_present: "1", access_none_kanban_present: "1" });
  r = await login("sas", "operator");
  await page.goto(`${BASE}/board`, { waitUntil: "domcontentloaded" });
  await sleep(700);
  m = await icons("v075-plain");
  check("defaults restored: sas board admin again", allIcons(m), JSON.stringify(m));
} catch (e) {
  failed++;
  console.log(`FAIL harness error — ${e.stack ?? e}`);
  console.log(proc.log.slice(-800));
} finally {
  console.log(`\n${passed} passed, ${failed} failed`);
  await browser?.close().catch(() => {});
  try { proc.kill("SIGKILL"); } catch {}
  process.exit(failed ? 1 : 0);
}
