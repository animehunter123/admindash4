
// admindash4 v0.0.46 (item 3) — a JS item in a CLONED tree must
// launch exactly like the original's.
//
// The bug: the tree clone was never broken (the JS payload rides
// inside the Node struct and the deep clone carries it), but the
// launcher endpoint GET /panels/navjs/{id}/launch only searched
// the two built-in trees — a clone's nodes live in the registry
// entry, invisible to it — so the clone's "JS demo" 404'd and the
// modal showed "Failed to load that JavaScript item."
//
// What this proves in real Chromium:
//   1. The ORIGINAL tree's JS demo launches (control).
//   2. Clone Bookmarks through the real navbar header clone +
//      confirm modal.
//   3. The CLONE's JS demo launches too — the modal carries the
//      item's own content, no error text.
//   4. The clone's JS payload is in the data file (the clone
//      carried js/html/css verbatim under a fresh id).
//
// Run: node frontend/tests/v046-cloned-tree-js.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046js-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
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
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return; } catch {}
    await sleep(200);
  }
  throw new Error("server did not come up");
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
function findJs(nodes) {
  for (const n of nodes || []) {
    if (n.kind === "js") return n;
    const r = findJs(n.children);
    if (r) return r;
  }
  return null;
}

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  const clickJsIn = (treeId) =>
    page.evaluate((treeId) => {
      const sec = document.querySelector(`details[data-tree-id="${treeId}"]`);
      if (!sec) return false;
      sec.open = true;
      const btn = sec.querySelector("[data-navjs-id]");
      if (!btn) return false;
      btn.click();
      return true;
    }, treeId);
  const navjsBody = () => page.evaluate(() => document.querySelector("#navjs-modal-body")?.textContent ?? "");

  // --- 1. control: the original's JS demo launches --------------
  check("original JS demo button found + clicked", await clickJsIn("bookmarks"));
  await sleep(1200);
  let body = await navjsBody();
  check("original JS demo launches (no error)", body.includes("JS demo") && !body.includes("Failed to load"), body.slice(0, 80));
  await page.evaluate(() => document.querySelector("#navjs-modal")?.close());
  await sleep(300);

  // --- 2. clone Bookmarks via the navbar header clone -----------
  const cloneClicked = await page.evaluate(() => {
    const sec = document.querySelector('details[data-tree-id="bookmarks"]');
    const btn = [...(sec?.querySelectorAll(".nav-clone") ?? [])].find((b) => !b.dataset.action);
    if (!btn) return false;
    btn.click();
    return true;
  });
  check("header clone button clicked", cloneClicked);
  await page.waitForSelector("#modal form", { timeout: 5000 });
  await sleep(400);
  await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
  await sleep(1500);
  const d = readData();
  const clone = (d.tree.trees || []).find((t) => t.name === "Bookmarks2");
  check("clone tree 'Bookmarks2' exists in data", !!clone, JSON.stringify((d.tree.trees || []).map((t) => t.name)));
  const origJs = findJs(d.tree.nodes);
  const cloneJs = clone ? findJs(clone.nodes) : null;
  check("clone carries a JS item", !!cloneJs);
  check("clone's JS item has a FRESH id", !!cloneJs && !!origJs && cloneJs.id !== origJs.id, `orig=${origJs?.id} clone=${cloneJs?.id}`);
  check("clone's JS payload carried verbatim", !!cloneJs && cloneJs.js === origJs.js && (cloneJs.js || "").length > 0,
    `orig js=${(origJs?.js || "").length}b clone js=${(cloneJs?.js || "").length}b`);

  // --- 3. the clone's JS demo launches ---------------------------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  check("clone JS demo button found + clicked", await clickJsIn(clone.id));
  await sleep(1200);
  body = await navjsBody();
  check("clone JS demo launches (no 'Failed to load')", body.includes("JS demo") && !body.includes("Failed to load"), body.slice(0, 80));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


