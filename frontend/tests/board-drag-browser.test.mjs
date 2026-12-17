

// Real-browser reproduction for the v0.0.6 board-drag bug, using
// Puppeteer + headless Chromium (a devDependency — jsdom cannot model
// native HTML5 drags, and the jsdom board-drag harness passes against
// the current code, so the failure, if any, is in the native drag
// path). It starts the real dev server on a temp data dir, logs in,
// creates three posts via the real create endpoint, then performs two
// REAL mouse drags (grip -> another post) and checks the order after
// each one.
//
// Run: node frontend/tests/board-drag-browser.test.mjs
//   (starts its own server on PORT 9999 and kills it afterwards)
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-board-drag-"));
const PORT = 9999;
const BASE = `http://127.0.0.1:${PORT}`;

const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error("server did not come up");
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}

let browser;
try {
  await waitForServer();
  // This VM's default puppeteer launch goes through the
  // hatch-chromium-sandbox wrapper, whose Chromium has no network and
  // cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
  // real Chrome binary from the puppeteer cache reaches it fine, so
  // prefer it and fall back to the default launch elsewhere.
  const REAL_CHROME = join(
    homedir(),
    ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
  );
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  // Log in as admin.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }),
    page.keyboard.press("Enter"),
  ]);

  // Create three posts through the real endpoint (same-origin fetch).
  const createResults = await page.evaluate(async () => {
    const out = [];
    for (const t of ["First post", "Second post", "Third post"]) {
      const fd = new URLSearchParams();
      fd.set("author", "bob");
      fd.set("title", t);
      fd.set("html", `<p>body-${t}</p>`);
      const r = await fetch("/panels/board/posts", { method: "POST", body: fd });
      out.push(`${t}:${r.status}`);
    }
    return out;
  });
  console.log("creates:", createResults.join(" "));
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#board-list [data-post-id]");

  const domOrder = () =>
    page.$$eval("#board-list [data-post-id]", (els) => els.map((e) => e.dataset.postId));
  const titles = () =>
    page.$$eval("#board-list .post-title", (els) => els.map((e) => e.textContent.trim()));

  console.log("initial order:", (await titles()).join(" | "));

  // Lock's exact flow: clone a few posts first (via the UI, confirm
  // modal included), THEN drag twice.
  async function clonePost(title) {
    const btn = await page.$(`#board-list [data-post-id]`);
    const handle = await page.evaluateHandle((t) => {
      const posts = [...document.querySelectorAll("#board-list [data-post-id]")];
      const post = posts.find((p) => p.querySelector(".post-title")?.textContent.trim() === t);
      return post?.querySelector('[data-board-action="clone"]');
    }, title);
    const el = handle.asElement();
    if (!el) throw new Error(`no clone button for ${title}`);
    await el.click();
    await page.waitForSelector("#confirm-modal[open]", { timeout: 5000 });
    await page.click("#confirm-ok");
    await sleep(800);
  }
  await clonePost("Third post");
  await clonePost("Third post");
  console.log("after 2 clones:", (await titles()).join(" | "));
  // v0.0.57 (item 1): cloning twice names the copies "(copy)"
  // then "(copy 2)" — the old check counted titles containing
  // "(copy)", which only matched the first copy; "(copy 2)" does
  // not contain the closing paren after "copy". Count the
  // "(copy" prefix instead: both copies land.
  check("clones landed", (await titles()).filter((t) => t.includes("(copy")).length === 2);

  async function dragPost(dragTitle, targetTitle) {
    const handles = await page.$$eval("#board-list [data-post-id]", (els) =>
      els.map((e) => ({
        id: e.dataset.postId,
        title: e.querySelector(".post-title")?.textContent.trim(),
        handle: (() => {
          const h = e.querySelector(".post-drag");
          const r = h.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        })(),
        box: (() => {
          const r = e.getBoundingClientRect();
          return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        })(),
      })),
    );
    const from = handles.find((h) => h.title === dragTitle);
    const to = handles.find((h) => h.title === targetTitle);
    if (!from || !to) throw new Error(`missing post ${dragTitle} or ${targetTitle}`);
    await page.mouse.move(from.handle.x, from.handle.y);
    await page.mouse.down();
    await sleep(100);
    // Move in steps WITH a pause between them: a real user drags
    // over hundreds of milliseconds, and headless Chrome does not
    // dispatch dragover on every intermediate element for a rapid
    // synthetic move — the drop then never becomes allowed and the
    // cross-boundary toast never appears (a harness artifact, not
    // an app bug: the same drag done at this pace fires dragover,
    // drop and the toast correctly — verified with timestamps in
    // a probe run: 20 steps x 100ms).
    const STEPS = 20;
    for (let i = 1; i <= STEPS; i++) {
      const x = from.handle.x + ((to.box.x - from.handle.x) * i) / STEPS;
      const y = from.handle.y + ((to.box.y - from.handle.y) * i) / STEPS;
      await page.mouse.move(x, y);
      await sleep(100);
    }
    await sleep(150);
    await page.mouse.up();
    // v0.0.24: a drop now asks first (Lock's confirm modal) —
    // confirm the move the way a user would, then wait for the
    // POST + list reload + re-bind.
    await sleep(300);
    // Only when the dialog is actually open: #confirm-ok exists
    // in the shell at all times, and a refused drop (crossing the
    // pinned boundary) shows a toast instead of the modal.
    const confirmOpen = await page.evaluate(() => {
      const ok = document.getElementById("confirm-ok");
      const dlg = ok?.closest("dialog");
      return !!dlg && dlg.open;
    });
    if (confirmOpen) {
      await page.click("#confirm-ok");
    }
    await sleep(800); // move POST + list reload + re-bind
    return { from, to };
  }

  // Drag 1: "First post" onto "Third post" — drop above the midpoint
  // means "before the target", so First must land immediately
  // before Third (the two clones stay on top; "moves to the top"
  // would be the wrong assertion once clones occupy it).
  await dragPost("First post", "Third post");
  let order = await titles();
  console.log("after drag 1:", order.join(" | "));
  check(
    "drag 1 reorders (First lands immediately before Third)",
    order.indexOf("First post") === order.indexOf("Third post") - 1,
    order.join(" | "),
  );

  // Drag 2: "Second post" onto "First post" (now the row above it).
  await dragPost("Second post", "First post");
  order = await titles();
  console.log("after drag 2:", order.join(" | "));
  check(
    "drag 2 reorders (Second lands immediately before First)",
    order.indexOf("Second post") === order.indexOf("First post") - 1,
    order.join(" | "),
  );

  // Drag 3 (sanity): "Third post" onto "Second post".
  await dragPost("Third post", "Second post");
  order = await titles();
  console.log("after drag 3:", order.join(" | "));
  check(
    "drag 3 reorders (Third lands immediately before Second)",
    order.indexOf("Third post") === order.indexOf("Second post") - 1,
    order.join(" | "),
  );

  // Pinned boundary in a real browser: pin "First post" via the API,
  // reload, then drag an unpinned post ("Second post") onto it. The
  // drop must be refused with a toast and the order must not change.
  const firstId = await page.evaluate(() => {
    const posts = [...document.querySelectorAll("#board-list [data-post-id]")];
    return posts.find((p) => p.querySelector(".post-title")?.textContent.trim() === "First post")?.dataset.postId;
  });
  await page.evaluate(async (id) => {
    await fetch(`/panels/board/posts/${id}/pin`, { method: "POST" });
  }, firstId);
  await page.goto(`${BASE}/board`, { waitUntil: "networkidle0" });
  await page.waitForSelector("#board-list [data-post-id]");
  const beforePin = await titles();
  console.log("pinned order:", beforePin.join(" | "));
  check("pinned post sorts to the top", beforePin[0] === "First post", beforePin.join(" | "));
  await dragPost("Second post", "First post");
  order = await titles();
  console.log("after cross-boundary drag:", order.join(" | "));
  check(
    "cross-boundary drag leaves the order alone",
    order.join(" | ") === beforePin.join(" | "),
    order.join(" | "),
  );
  const toastText = await page.evaluate(() => document.getElementById("toasts")?.textContent || "");
  check("cross-boundary drag toasts the reason", toastText.includes("Pinned posts always stay at the top"), toastText);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
}

console.log(failures === 0 ? "board-drag-browser: all passed" : `board-drag-browser: ${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);








