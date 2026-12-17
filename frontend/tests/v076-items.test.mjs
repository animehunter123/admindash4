// v0.0.76 items harness — (1) per-post "Show fully expanded"
// checkbox (schema v38: expanded post renders <details open>
// in the single-line list, home + /board; clone copies it;
// sas/board-RW sets it, none/read-only cannot), (2) login
// restores a pinned-open nav folder and skips search
// autofocus ONLY in that case (normal login autofocuses,
// cancel keeps the pin), (3) sync-not-green banner on home
// for admin only (peer problem + conflict; gone when green;
// sas/none/anon see nothing; sync off = no banner).
// Real Chromium + real servers throughout (two copies for
// the sync item). Run: node tests/v076-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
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

const servers = [];
function startServer(port, dataDir) {
  const proc = spawn(SERVER_BIN, [], {
    cwd: join(ROOT, "backend"),
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir, STATIC_DIR: "../frontend/dist", DEV: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  proc.log = "";
  proc.stdout.on("data", (d) => { proc.log += d; });
  proc.stderr.on("data", (d) => { proc.log += d; });
  servers.push(proc);
  return proc;
}
async function waitHealth(port) {
  for (let i = 0; i < 80; i++) {
    try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); if (r.ok) return true; } catch {}
    await sleep(200);
  }
  return false;
}
const stop = async (proc) => { try { proc.kill("SIGTERM"); } catch {} await sleep(400); };

const PORT = 19700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v076-"));
{
  const d = seed();
  const mk = (id, title, extra = {}) => ({
    id, author: "admin", title, html: `<p>${title} body line one</p><p>second paragraph</p>`,
    created: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z",
    pinned: false, protected: false, tags: [], ...extra,
  });
  d.posts.posts.push(
    mk("v076-plain", "V076 plain post"),
    mk("v076-exp", "V076 expanded post", { expanded: true }),
  );
  writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(d, null, 2));
}
const mainProc = startServer(PORT, DATA);

let browser;
try {
  check("server starts", await waitHealth(PORT));
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("dialog", (d) => void d.accept());

  const loginFetch = (username, password) => page.evaluate(async (u, p) => {
    await fetch("/logout", { method: "POST" }).catch(() => {});
    const r = await fetch("/login", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: u, password: p }),
    });
    return r.status;
  }, username, password);
  const postState = (pid) => page.evaluate((id) => {
    const el = document.querySelector(`#board-list [data-post-id="${id}"]`);
    if (!el) return { row: false };
    const body = el.querySelector(".post-body");
    return {
      row: true, tag: el.tagName, open: el.open === true,
      expanded: el.dataset.expanded === "1",
      bodyVisible: !!body && body.checkVisibility() && body.getBoundingClientRect().height > 10,
      bodyText: body ? body.innerText : "",
    };
  }, pid);

  // ---- Item 1: rendering, anonymous, home + /board
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  let s = await postState("v076-exp");
  check("anon home: expanded post is <details open> with visible body",
    s.row && s.tag === "DETAILS" && s.open && s.expanded && s.bodyVisible && s.bodyText.includes("second paragraph"), JSON.stringify(s));
  s = await postState("v076-plain");
  check("anon home: plain post stays one line (closed, body hidden)",
    s.row && !s.open && !s.expanded && !s.bodyVisible, JSON.stringify(s));
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  s = await postState("v076-exp");
  check("anon /board: expanded post open there too", s.open && s.bodyVisible, JSON.stringify(s));
  check("schema migrated to v38 on disk", dataJson(DATA).schema_version === 38, String(dataJson(DATA).schema_version));
  const plainStored = dataJson(DATA).posts.posts.find((p) => p.id === "v076-plain");
  check("existing plain post defaults non-expanded", !plainStored.expanded, JSON.stringify(plainStored.expanded));

  // ---- Item 1: sas (board RW) creates expanded, edits both ways, clones
  await loginFetch("sas", "operator");
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  const created = await page.evaluate(async () => {
    const r = await fetch("/panels/board/posts", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ author: "sas", title: "V076 sas expanded", html: "<p>made expanded</p>", expanded: "on" }),
    });
    return r.status;
  });
  check("sas creates an expanded post (200)", created === 200, String(created));
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  const sasPost = dataJson(DATA).posts.posts.find((p) => p.title === "V076 sas expanded");
  check("created post stored expanded:true", !!sasPost && sasPost.expanded === true);
  s = await postState(sasPost.id);
  check("sas-created expanded post renders open", s.open && s.bodyVisible, JSON.stringify(s));

  // edit form checkbox state + untick -> one line
  await page.click(`#board-list [data-post-id="${sasPost.id}"] button[hx-get$="/edit"]`);
  await page.waitForSelector('#composer input[name="expanded"]', { timeout: 5000 });
  let box = await page.evaluate(() => {
    const c = document.querySelector('#composer input[name="expanded"]');
    const label = c.closest("label")?.innerText || "";
    return { checked: c.checked, label };
  });
  check("edit form: expanded checkbox ticked + labelled", box.checked && /fully expanded/i.test(box.label), JSON.stringify(box));
  await page.click('#composer input[name="expanded"]');
  await page.click('#composer button[type="submit"]');
  await sleep(800);
  check("untick + save stores expanded off", !dataJson(DATA).posts.posts.find((p) => p.id === sasPost.id).expanded);
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  s = await postState(sasPost.id);
  check("after untick the post is one line again", !s.open && !s.bodyVisible, JSON.stringify(s));
  // tick it back on through the form
  await page.click(`#board-list [data-post-id="${sasPost.id}"] button[hx-get$="/edit"]`);
  await page.waitForSelector('#composer input[name="expanded"]', { timeout: 5000 });
  box = await page.evaluate(() => ({ checked: document.querySelector('#composer input[name="expanded"]').checked }));
  check("edit form: checkbox now unticked", box.checked === false, JSON.stringify(box));
  await page.click('#composer input[name="expanded"]');
  await page.click('#composer button[type="submit"]');
  await sleep(800);
  check("tick + save stores expanded on", dataJson(DATA).posts.posts.find((p) => p.id === sasPost.id).expanded === true);

  // clone copies the flag
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.querySelector('#board-list [data-post-id="v076-exp"] [data-board-action="clone"]')?.click());
  await page.waitForSelector("#confirm-modal[open] #confirm-ok", { timeout: 5000 });
  await page.click("#confirm-ok");
  await sleep(1200);
  const clone = dataJson(DATA).posts.posts.find((p) => p.title === "V076 expanded post (copy)");
  check("clone of expanded post is expanded", !!clone && clone.expanded === true, JSON.stringify(dataJson(DATA).posts.posts.map((p) => [p.title, p.expanded])));
  if (clone) { s = await postState(clone.id); check("clone renders open", s.open, JSON.stringify(s)); }

  // ---- Item 1: none (read-only) cannot set it
  await loginFetch("none", "none");
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  const noneIcons = await page.evaluate(() => document.querySelectorAll('#board-list button[hx-get$="/edit"]').length);
  check("none sees no edit buttons (cannot reach the checkbox)", noneIcons === 0, String(noneIcons));
  const noneCreate = await page.evaluate(async () => {
    const r = await fetch("/panels/board/posts", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ author: "none", title: "V076 none expanded", html: "<p>x</p>", expanded: "on" }),
    });
    return r.status;
  });
  check("none create-with-expanded refused 403", noneCreate === 403, String(noneCreate));
  s = await postState("v076-exp");
  check("none still READS the expanded post open", s.open && s.bodyVisible, JSON.stringify(s));

  // ---- Item 2: pinned folder survives login, no search autofocus
  const ctx = await browser.createBrowserContext();
  const p2 = await ctx.newPage();
  await p2.setViewport({ width: 1440, height: 1000 });
  p2.on("dialog", (d) => void d.accept());
  const flyoutOpen = () => p2.evaluate(() =>
    !!document.querySelector('.tree-flyout.open'));
  const activeId = () => p2.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  await p2.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("anon home: search autofocused on plain load", (await activeId()) === "q", await activeId());
  // pin Virtualization open (click its row toggle)
  await p2.evaluate(() => {
    const li = document.querySelector('.side-nav li.tree-node[data-id="virt0001"]');
    li.querySelector(".tree-toggle")?.click();
  });
  await sleep(500);
  check("folder pinned open before login", await flyoutOpen());
  // click Log in (sidebar), fill the modal, submit
  await p2.evaluate(() => document.querySelector('#sidebar [data-action="open-login"]')?.click());
  await p2.waitForSelector('#login-modal input[name="username"]', { timeout: 5000 });
  await p2.type('#login-modal input[name="username"]', "admin");
  await p2.type('#login-modal input[name="password"]', "admin");
  await Promise.all([
    p2.waitForNavigation({ waitUntil: "networkidle0", timeout: 10000 }),
    p2.click('#login-modal button[type="submit"]'),
  ]);
  await sleep(600);
  check("after login: pinned folder restored open", await flyoutOpen());
  check("after login: search NOT autofocused", (await activeId()) !== "q", await activeId());
  const restoredStamp = await p2.evaluate(() => document.body.dataset.loginPinRestored);
  check("restore stamp present", restoredStamp === "1", String(restoredStamp));
  // F5: one-shot — normal autofocus returns, pin not forced
  await p2.reload({ waitUntil: "networkidle0" });
  await sleep(400);
  check("plain reload after: search autofocused again", (await activeId()) === "q", await activeId());

  // normal login (no pin) autofocuses
  await p2.evaluate(async () => { await fetch("/logout", { method: "POST" }); });
  await p2.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await p2.evaluate(() => document.querySelector('#sidebar [data-action="open-login"]')?.click());
  await p2.waitForSelector('#login-modal input[name="username"]', { timeout: 5000 });
  await p2.type('#login-modal input[name="username"]', "admin");
  await p2.type('#login-modal input[name="password"]', "admin");
  await Promise.all([
    p2.waitForNavigation({ waitUntil: "networkidle0", timeout: 10000 }),
    p2.click('#login-modal button[type="submit"]'),
  ]);
  await sleep(500);
  check("normal login (no pin): search autofocused", (await activeId()) === "q", await activeId());
  check("normal login: no flyout forced open", !(await flyoutOpen()));

  // cancel keeps the pin
  await p2.evaluate(async () => { await fetch("/logout", { method: "POST" }); });
  await p2.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await p2.evaluate(() => {
    document.querySelector('.side-nav li.tree-node[data-id="virt0001"] .tree-toggle')?.click();
  });
  await sleep(500);
  check("pin open again before cancel test", await flyoutOpen());
  await p2.evaluate(() => document.querySelector('#sidebar [data-action="open-login"]')?.click());
  await p2.waitForSelector('#login-modal input[name="username"]', { timeout: 5000 });
  await p2.keyboard.press("Escape");
  await sleep(600);
  check("Esc/cancel login: pinned folder still open", await flyoutOpen());
  const stillAnon = await p2.evaluate(() => !document.querySelector(".who"));
  check("cancel: still logged out", stillAnon);
  await ctx.close();

  // ---- Item 3: sync banner (two copies)
  const PA = PORT + 500, PB = PORT + 501;
  const DA = mkdtempSync(join(tmpdir(), "ad4-v076-syncA-"));
  const DB = mkdtempSync(join(tmpdir(), "ad4-v076-syncB-"));
  const mkSync = (dir, name, peerPort) => {
    writeFileSync(join(dir, "admindash4.json"), JSON.stringify(seed(), null, 2));
    mkdirSync(join(dir, "sync"), { recursive: true });
    writeFileSync(join(dir, "sync", "config.json"), JSON.stringify({
      enabled: true, node_id: name + "0000000000000000000000000000",
      node_name: name, token: "v076-harness-token",
      peers: [{ name: "peer", url: `http://127.0.0.1:${peerPort}` }],
      poll_secs: 2, reload_secs: 30,
    }, null, 2));
  };
  mkSync(DA, "copyA", PB); mkSync(DB, "copyB", PA);
  let procA = startServer(PA, DA);
  let procB = startServer(PB, DB);
  check("sync copies start", (await waitHealth(PA)) && (await waitHealth(PB)));
  const ctx3 = await browser.createBrowserContext();
  const p3 = await ctx3.newPage();
  await p3.setViewport({ width: 1440, height: 1000 });
  const banner = async () => { await sleep(350); return p3.evaluate(() => {
    const el = document.querySelector("[data-sync-home-banner]");
    return el ? { status: el.dataset.syncHomeBanner, text: el.innerText, link: el.querySelector('a[href="/sync"]')?.getAttribute("href") } : null;
  }); };
  const loginAs = async (base, u, pw) => {
    await p3.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
    await p3.evaluate(async (u, pw) => {
      await fetch("/logout", { method: "POST" }).catch(() => {});
      await fetch("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: u, password: pw }) });
    }, u, pw);
    await p3.goto(`${base}/`, { waitUntil: "domcontentloaded" });
  };
  const syncNow = async (base) => p3.evaluate(async () => {
    await fetch("/admin/sync/now", { method: "POST" }).catch(() => {});
  });
  // wait for green: poll the sync page badge as admin
  await loginAs(`http://127.0.0.1:${PA}`, "admin", "admin");
  let green = false;
  for (let i = 0; i < 30 && !green; i++) {
    await syncNow(`http://127.0.0.1:${PA}`); await sleep(700);
    await p3.goto(`http://127.0.0.1:${PA}/`, { waitUntil: "domcontentloaded" });
    green = (await banner()) === null;
  }
  check("sync green: admin home has NO banner", green, JSON.stringify(await banner()));
  // peer problem: kill B, force a check
  await stop(procB);
  await syncNow(`http://127.0.0.1:${PA}`); await sleep(1200);
  await p3.goto(`http://127.0.0.1:${PA}/`, { waitUntil: "domcontentloaded" });
  let b = await banner();
  check("peer down: admin home banner (error + message + /sync link)",
    !!b && b.status === "error" && b.link === "/sync" && b.text.length > 20, JSON.stringify(b));
  await loginAs(`http://127.0.0.1:${PA}`, "sas", "operator");
  check("peer down: sas sees NO banner", (await banner()) === null);
  await loginAs(`http://127.0.0.1:${PA}`, "none", "none");
  check("peer down: none sees NO banner", (await banner()) === null);
  await p3.evaluate(async () => { await fetch("/logout", { method: "POST" }); });
  await p3.goto(`http://127.0.0.1:${PA}/`, { waitUntil: "domcontentloaded" });
  check("peer down: anonymous sees NO banner", (await banner()) === null);
  // B returns -> green again -> banner gone
  procB = startServer(PB, DB);
  await waitHealth(PB);
  await loginAs(`http://127.0.0.1:${PA}`, "admin", "admin");
  green = false;
  for (let i = 0; i < 30 && !green; i++) {
    await syncNow(`http://127.0.0.1:${PA}`); await sleep(700);
    await p3.goto(`http://127.0.0.1:${PA}/`, { waitUntil: "domcontentloaded" });
    green = (await banner()) === null;
  }
  check("peer back + check: banner gone (green)", green, JSON.stringify(await banner()));
  // conflict: stop B, edit A; stop A, start B, edit B; start A, check
  const editPost = async (base, title) => {
    await p3.goto(`${base}/login`, { waitUntil: "domcontentloaded" });
    await p3.evaluate(async (title) => {
      await fetch("/logout", { method: "POST" }).catch(() => {});
      await fetch("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ username: "admin", password: "admin" }) });
      await fetch("/panels/board/posts", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ author: "admin", title, html: "<p>conflict side</p>" }) });
    }, title);
  };
  await stop(procB);
  await editPost(`http://127.0.0.1:${PA}`, "V076 conflict side A");
  await stop(procA);
  procB = startServer(PB, DB); await waitHealth(PB);
  await editPost(`http://127.0.0.1:${PB}`, "V076 conflict side B");
  procA = startServer(PA, DA); await waitHealth(PA);
  await loginAs(`http://127.0.0.1:${PA}`, "admin", "admin");
  let conflict = null;
  for (let i = 0; i < 30 && !conflict; i++) {
    await syncNow(`http://127.0.0.1:${PA}`); await sleep(700);
    await p3.goto(`http://127.0.0.1:${PA}/`, { waitUntil: "domcontentloaded" });
    const bb = await banner();
    if (bb && bb.status === "conflict") conflict = bb;
  }
  check("conflict: admin home banner (conflict + /sync link)",
    !!conflict && conflict.link === "/sync", JSON.stringify(conflict));
  await stop(procA); await stop(procB);
  await ctx3.close();

  // sync disabled (main server): admin home, no banner
  await loginFetch("admin", "admin");
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  const offBanner = await page.evaluate(() => document.querySelector("[data-sync-home-banner]"));
  check("sync disabled: admin home has NO banner", offBanner === null);
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const p of servers) { try { p.kill("SIGTERM"); } catch {} }
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
