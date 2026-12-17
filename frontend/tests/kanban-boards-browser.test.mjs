
// admindash4 v0.0.38 — Kanban board actions through the REAL
// browser UI (the v0.0.37 HTTP suite posted urlencoded by hand,
// so it never saw kanban.ts sending FormData/multipart to the
// urlencoded-only Form handlers — the 415 Figa hit on +New Board
// and Rename).
//
// What this proves in real Chromium:
//   1. Creating a board via the subnav form succeeds (no 415 /
//      "Form requests must have content-type…" toast) and the
//      new board's tab is active.
//   2. Renaming via the rename modal succeeds the same way.
//   3. Clone ASKS FIRST (EUConfirm): cancelling clones nothing;
//      confirming creates the "(copy)" board.
//   4. The four board actions (New board / Rename / Clone board /
//      Delete board) sit on ONE row: their bounding boxes share
//      the same top edge within 2px.
//
// Run: node frontend/tests/kanban-boards-browser.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-kbui-"));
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
const boardTitles = () => readData().kanban.boards.map((b) => b.title);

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
  await page.goto(`${BASE}/kanban`, { waitUntil: "networkidle0" });

  const toastText = () => page.evaluate(() =>
    [...document.querySelectorAll(".toast")].map((t) => t.textContent ?? "").join(" | "));
  const activeTab = () => page.evaluate(() =>
    document.querySelector("[data-kanban-subnav] .btn.active")?.textContent?.trim() ?? "");

  // --- Toolbar: one row ----------------------------------------
  const boxes = await page.evaluate(() => {
    const wrap = document.querySelector(".kanban-board-actions");
    if (!wrap) return null;
    return [...wrap.querySelectorAll("button")].map((b) => {
      const r = b.getBoundingClientRect();
      return { label: b.textContent?.trim(), top: Math.round(r.top), height: Math.round(r.height) };
    });
  });
  // v0.0.41: Delete board renders ALWAYS now (deleting the
  // last board is allowed — it lands on the empty state), so
  // the cluster starts with FOUR buttons. (Pre-v0.0.41 the
  // Delete button was gated on boards.len() > 1, which read
  // as "there is no delete" on a one-board kanban.)
  check("board actions cluster exists", !!boxes && boxes.length >= 3, JSON.stringify(boxes?.map((b) => b.label)));
  if (boxes) {
    const tops = boxes.map((b) => b.top);
    check("board actions share ONE row (tops within 2px)", Math.max(...tops) - Math.min(...tops) <= 2,
      `tops=${tops.join(",")}`);
  }

  // --- Create via the real form --------------------------------
  await page.type("[data-kanban-new-board] input[name='title']", "UI Board");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 10000 }).catch(() => {}),
    page.click("[data-kanban-new-board] button[type='submit']"),
  ]);
  await sleep(500);
  check("create via UI: new board tab active (no 415)", (await activeTab()).includes("UI Board"), await activeTab());
  check("create via UI: no form/content-type error toast", !/415|content-type|Form requests/i.test(await toastText()), await toastText());
  check("create via UI: board in data", boardTitles().includes("UI Board"), boardTitles().join(", "));

  // --- Rename via the real modal -------------------------------
  // (The Rename button is an htmx button identified by its
  // label inside the actions cluster.)
  await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".kanban-board-actions button")]
      .find((b) => b.textContent?.trim() === "Rename");
    btn?.click();
  });
  await page.waitForFunction(() => document.getElementById("modal")?.open === true, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => {
    const input = document.querySelector('#modal input[name="title"]');
    if (input) input.value = "UI Board Renamed";
  });
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0", timeout: 10000 }).catch(() => {}),
    page.click('#modal button[type="submit"]'),
  ]);
  await sleep(500);
  check("rename via UI: tab shows the new name (no 415)", (await activeTab()).includes("UI Board Renamed"), await activeTab());
  check("rename via UI: no form/content-type error toast", !/415|content-type|Form requests/i.test(await toastText()), await toastText());
  check("rename via UI: data updated", boardTitles().includes("UI Board Renamed"));

  // With two boards: still all FOUR actions on one row
  // (v0.0.41: Delete is present from the first board on — see
  // the note at the cluster check above).
  const boxes4 = await page.evaluate(() => {
    const wrap = document.querySelector(".kanban-board-actions");
    if (!wrap) return null;
    return [...wrap.querySelectorAll("button")].map((b) => {
      const r = b.getBoundingClientRect();
      return { label: b.textContent?.trim(), top: Math.round(r.top) };
    });
  });
  check("four board actions present with 2 boards", !!boxes4 && boxes4.length === 4, JSON.stringify(boxes4?.map((b) => b.label)));
  if (boxes4) {
    const tops = boxes4.map((b) => b.top);
    check("four board actions share ONE row", Math.max(...tops) - Math.min(...tops) <= 2, `tops=${tops.join(",")}`);
  }

  // --- v0.0.39 layout: toolbar FIRST row, board list SECOND row
  // centred, the selected board highlighted yellow ---------------
  const layout39 = await page.evaluate(() => {
    const toolbar = document.querySelector(".kanban-board-actions");
    const list = document.querySelector(".kanban-board-list");
    const subnav = document.querySelector("[data-kanban-subnav]");
    if (!toolbar || !list || !subnav) return null;
    const t = toolbar.getBoundingClientRect();
    const l = list.getBoundingClientRect();
    const s = subnav.getBoundingClientRect();
    const active = list.querySelector(".kanban-board-tab.active");
    const a = active?.getBoundingClientRect();
    const cs = active ? getComputedStyle(active) : null;
    return {
      toolbarBottom: Math.round(t.bottom),
      listTop: Math.round(l.top),
      listCentre: Math.round(l.left + l.width / 2),
      subnavCentre: Math.round(s.left + s.width / 2),
      activeText: active?.textContent?.trim() ?? "",
      activeBg: cs?.backgroundColor ?? "",
      activeClass: active?.className ?? "",
      tabs: list.querySelectorAll(".kanban-board-tab").length,
      firstTabLeft: Math.round(list.querySelector(".kanban-board-tab")?.getBoundingClientRect().left ?? 0),
      listLeft: Math.round(l.left),
    };
  });
  check("v0.0.39 layout: toolbar + centred board list present", !!layout39, JSON.stringify(layout39));
  if (layout39) {
    check("v0.0.39 layout: control toolbar is ABOVE the board list", layout39.toolbarBottom <= layout39.listTop + 1, `toolbarBottom=${layout39.toolbarBottom} listTop=${layout39.listTop}`);
    check("v0.0.39 layout: board list is centred in the subnav", Math.abs(layout39.listCentre - layout39.subnavCentre) <= 4, `list=${layout39.listCentre} subnav=${layout39.subnavCentre}`);
    check("v0.0.39 layout: active tab is the selected board", layout39.activeText.includes("UI Board Renamed"), layout39.activeText);
    check("v0.0.39 layout: active tab carries the kanban-board-tab active classes", /kanban-board-tab/.test(layout39.activeClass) && /active/.test(layout39.activeClass), layout39.activeClass);
    check("v0.0.39 layout: active tab is highlighted YELLOW (rgb 255,210,63)", layout39.activeBg === "rgb(255, 210, 63)", layout39.activeBg);
    // v0.0.40 (Figa's photo): the toolbar row and the centred
    // board-list row TOUCHED — no vertical gap. The subnav's
    // flex gap now separates them; assert real daylight.
    check("v0.0.40 spacing: board list sits >= 10px below the toolbar", layout39.listTop - layout39.toolbarBottom >= 10, `gap=${layout39.listTop - layout39.toolbarBottom}px`);
  }

  // --- Clone asks first -----------------------------------------
  const before = boardTitles().length;
  await page.click("[data-kanban-clone-board]");
  await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
  const confirmText = await page.evaluate(() => document.getElementById("confirm-message")?.textContent ?? "");
  check("clone: EUConfirm asks first", /clone/i.test(confirmText), confirmText.slice(0, 100));
  await page.click("#confirm-cancel");
  await sleep(600);
  check("clone: cancelling clones nothing", boardTitles().length === before);
  await page.click("[data-kanban-clone-board]");
  await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
  await page.click("#confirm-ok");
  await page.waitForFunction(() => document.querySelector("[data-kanban-subnav] .btn.active")?.textContent?.includes("(copy)"), { timeout: 8000 }).catch(() => {});
  check("clone: confirming creates the copy", boardTitles().some((t) => t === "UI Board Renamed (copy)"), boardTitles().join(", "));
} finally {
  await browser?.close();
  server.kill("SIGKILL");
}
console.log(failures === 0 ? "kanban-boards-browser: all passed" : `kanban-boards-browser: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);


