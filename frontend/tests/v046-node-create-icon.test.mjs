
// admindash4 v0.0.46 (item 4) — node CREATE icon defaults, proven
// in the data file through the real modals:
//
//   1. Top-level +, Type left on Folder → the stored node HAS the
//      folder icon.
//   2. Top-level +, Type switched to URL (real select interaction)
//      → the stored node has NO icon.
//   3. Top-level +, Type switched to URL *without* a change event
//      ever reaching the picker (the value is set programmatically
//      — the failure shape Figa hit in his browser, where the
//      submitted icon disagreed with the submitted kind) → the
//      stored node STILL has no icon: initIconPicker's submit-time
//      sync re-derives the icon from the Type at submit.
//   4. Inside-a-folder + (defaults to URL) → no icon stored.
//   5. A MANUAL icon pick still wins over the kind default.
//
// Run: node frontend/tests/v046-node-create-icon.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v046icon-"));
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
function findNode(nodes, title) {
  for (const n of nodes || []) {
    if (n.title === title) return n;
    const r = findNode(n.children, title);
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

  async function openTopLevelAdd() {
    await page.evaluate(() => {
      document.querySelector('details[data-tree-id="bookmarks"]').querySelector(".nav-add")?.click();
    });
    await page.waitForSelector("#modal form", { timeout: 5000 });
    await sleep(500);
  }
  async function submitModal() {
    await page.evaluate(() => document.querySelector("#modal form")?.requestSubmit());
    await sleep(1300);
  }
  const iconField = () => page.evaluate(() => document.querySelector('#modal #icon-field')?.value);

  // --- 1. Folder create keeps the folder icon -------------------
  await openTopLevelAdd();
  check("folder create: picker starts on the folder icon", (await iconField()) === "folder", await iconField());
  await page.type('#modal input[name="title"]', "IconFolder46");
  await submitModal();
  let n = findNode(readData().tree.nodes, "IconFolder46");
  check("folder create: stored icon is 'folder'", n?.icon === "folder", JSON.stringify(n?.icon));

  // --- 2. URL create (real select) stores NO icon ---------------
  await openTopLevelAdd();
  await page.select('#modal select[name="kind"]', "link");
  await sleep(250);
  check("URL create: picker cleared after the type switch", (await iconField()) === "", await iconField());
  await page.type('#modal input[name="title"]', "IconURL46");
  await page.type('#modal input[name="url"]', "https://example.com/icon46");
  await submitModal();
  n = findNode(readData().tree.nodes, "IconURL46");
  check("URL create: stored node is a link with NO icon", n?.kind === "link" && !n?.icon, JSON.stringify({ kind: n?.kind, icon: n?.icon }));

  // --- 3. URL create with NO change event (Figa's failure shape) -
  await openTopLevelAdd();
  await page.evaluate(() => {
    // Set the value WITHOUT dispatching change/input — the picker
    // still shows folder; only the submit-time sync can save us.
    document.querySelector('#modal select[name="kind"]').value = "link";
  });
  check("no-event switch: picker still shows folder pre-submit (setup)", (await iconField()) === "folder", await iconField());
  await page.type('#modal input[name="title"]', "IconNoEvent46");
  await page.type('#modal input[name="url"]', "https://example.com/noevent46");
  await submitModal();
  n = findNode(readData().tree.nodes, "IconNoEvent46");
  check("no-event URL create: stored node has NO icon (submit-time sync)", n?.kind === "link" && !n?.icon,
    JSON.stringify({ kind: n?.kind, icon: n?.icon }));

  // --- 4. Inside-a-folder create defaults to URL, no icon --------
  // v0.0.54: the folder row no longer carries .nav-add in the row
  // (it lives in the flyout's action row) — hover the row to open
  // the flyout, then click the action-row + with the real mouse.
  // Clear the stale modal body first: a closed modal keeps its
  // last form, and waitForSelector below would pass on it.
  await page.evaluate(() => { const b = document.getElementById("modal-body"); if (b) b.innerHTML = ""; });
  const vRow = await page.evaluate(() => {
    const sec = document.querySelector('details[data-tree-id="bookmarks"]');
    sec.open = true;
    const rows = [...sec.querySelectorAll("li.tree-node > .tree-row")];
    const row = rows.find((r) => r.textContent.includes("Virtualization"));
    if (!row) return null;
    const r = row.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(vRow.x, vRow.y);
  await page.waitForFunction(() =>
    !!document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-add"), { timeout: 5000 });
  await page.evaluate(() => {
    document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-add")?.click();
  });
  await page.waitForSelector("#modal form", { timeout: 5000 });
  await sleep(500);
  const inside = await page.evaluate(() => ({
    kind: document.querySelector('#modal select[name="kind"]')?.value,
    icon: document.querySelector('#modal #icon-field')?.value,
  }));
  check("inside create: defaults to URL with no icon", inside.kind === "link" && inside.icon === "", JSON.stringify(inside));
  await page.type('#modal input[name="title"]', "IconInside46");
  await page.type('#modal input[name="url"]', "https://example.com/inside46");
  await submitModal();
  n = findNode(readData().tree.nodes, "IconInside46");
  check("inside URL create: stored node has NO icon", n?.kind === "link" && !n?.icon, JSON.stringify({ kind: n?.kind, icon: n?.icon }));

  // --- 5. A manual pick still wins -------------------------------
  await openTopLevelAdd();
  await page.select('#modal select[name="kind"]', "link");
  await sleep(250);
  await page.evaluate(() => {
    const item = document.querySelector('#modal .icon-picker-item[data-icon="star"]');
    item?.click();
  });
  await sleep(250);
  check("manual pick: picker holds 'star'", (await iconField()) === "star", await iconField());
  await page.type('#modal input[name="title"]', "IconManual46");
  await page.type('#modal input[name="url"]', "https://example.com/manual46");
  await submitModal();
  n = findNode(readData().tree.nodes, "IconManual46");
  check("manual pick: stored icon is 'star'", n?.icon === "star", JSON.stringify(n?.icon));
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


