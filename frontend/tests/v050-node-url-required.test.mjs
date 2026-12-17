
// admindash4 v0.0.50 (item 2) — Type=URL requires a URL in the
// node editor. Figa's repro: hover folder01 -> + -> add url01,
// Type: URL, forgot to type the URL -> OK -> "URL01 was added
// as a folder" (a Link node with url=None IS a folder in this
// model, so the empty-URL save silently became one). The fix is
// layered: the modal refuses the submit with an inline error by
// the URL field (app.ts htmx:configRequest), the URL row hides
// for Type=Folder, and the server re-checks (NodeForm::validate
// / MyNodeForm::validate -> 400), so no path stores a URL item
// without a URL again.
//
//   A. Figa's exact flow: folder01 create; + under folder01;
//      Type=URL + empty URL -> submit BLOCKED (modal stays
//      open, inline error visible, URL field focused, no node
//      created); type http://google.com -> saves as a URL node
//      with NO icon, under folder01.
//   B. Type=Folder hides the URL row and disables the input;
//      switching to URL shows it again (aria-required).
//   C. Direct API POST kind=link + empty url -> 4xx, data
//      unchanged (the server backstop).
//   D. Edit path: pencil-edit the URL node, clear its URL ->
//      blocked; restore it -> saves.
//   E. My Bookmarks editor (bookmarks.rs form): same block.
//
// Run: node frontend/tests/v050-node-url-required.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const DATA = mkdtempSync(join(tmpdir(), "ad4-v050url-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(join(ROOT, "backend/target/debug/admindash4"), [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf-8"));
function findNode(nodes, title) {
  for (const n of nodes || []) {
    if (n.title === title) return n;
    const r = findNode(n.children, title);
    if (r) return r;
  }
  return null;
}
async function waitStored(title, pred) {
  let n = null;
  for (let i = 0; i < 30; i++) {
    n = findNode(readData().tree.nodes, title);
    if (n && pred(n)) return n;
    await sleep(200);
  }
  return n;
}

let browser;
try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break; } catch {}
    await sleep(200);
  }
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  // v0.0.63: Administrative + My Bookmarks start hidden from
  // navbar + buttonboard. This harness predates that and
  // assumes both visible, so tick them back on (both
  // switches) through the real Manage form endpoint.
  await page.evaluate(async () => {
    const body = new URLSearchParams({
      show_navbar_admin_present: "1", show_navbar_admin: "1",
      show_buttonboard_admin_present: "1", show_buttonboard_admin: "1",
      "show_navbar_my-bookmarks_present": "1", "show_navbar_my-bookmarks": "1",
      "show_buttonboard_my-bookmarks_present": "1", "show_buttonboard_my-bookmarks": "1",
    });
    await fetch("/admin/trees/expand-defaults", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  });
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });

  // Wait for the modal's node form. A CREATE wait must not be
  // satisfied by the PREVIOUS form still sitting in #modal-body
  // (the modal closes but its content lingers until the next
  // hx-get lands) — so a create wait requires the fresh form's
  // signature: empty title, plus the expected hidden parent id
  // when one is given.
  const waitForm = async (title, parentId) => {
    await page.waitForFunction((t, pid) => {
      if (!document.querySelector("#modal[open]")) return false;
      const f = document.querySelector('#modal-body form[data-node-form] select[name="kind"]');
      if (!f) return false;
      const titleVal = document.querySelector('#modal-body form input[name="title"]')?.value;
      if (t) return titleVal === t;
      if (titleVal !== "") return false;
      if (pid) return document.querySelector('#modal-body form input[name="parent"]')?.value === pid;
      return true;
    }, { timeout: 6000 }, title ?? null, parentId ?? null);
    await sleep(450);
  };
  const modalOpen = () => page.evaluate(() => !!document.querySelector("#modal[open]"));
  const submit = () => page.evaluate(() => document.querySelector("#modal-body form")?.requestSubmit());
  const urlState = () => page.evaluate(() => {
    const row = document.querySelector("#modal-body [data-url-row]");
    const inp = document.querySelector('#modal-body input[name="url"]');
    const err = document.querySelector("#modal-body [data-url-error]");
    return {
      rowHidden: !!row?.hidden,
      inputDisabled: !!inp?.disabled,
      ariaRequired: inp?.getAttribute("aria-required"),
      errHidden: err ? err.hidden : null,
      errText: err?.textContent?.trim() ?? "",
      focused: document.activeElement === inp,
      ariaInvalid: inp?.getAttribute("aria-invalid"),
    };
  });

  // -- A1. Bookmarks + -> folder01 (Folder) -------------------
  await page.evaluate(() => document.querySelector('details[data-tree-id="bookmarks"] > summary .nav-add')?.click());
  await waitForm();
  let us = await urlState();
  check("B: top-level + opens as Folder with the URL row hidden + input disabled",
    us.rowHidden && us.inputDisabled, JSON.stringify(us));
  await page.type('#modal-body input[name="title"]', "folder01");
  await submit();
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
  let n = await waitStored("folder01", (x) => x.icon === "folder" && !x.url);
  check("A: folder01 stored as a folder (icon 'folder', no url)", n?.icon === "folder" && !n?.url, JSON.stringify(n));

  // -- A2. folder01 + -> url01, Type=URL, URL forgotten -------
  const folder01Id = n.id;
  // The data file lands before the sidebar re-render does —
  // wait for folder01's row (and its +) to actually be in the
  // DOM before clicking.
  await page.waitForSelector(`.nav-add[hx-get*="parent=${folder01Id}"]`, { timeout: 8000 });
  const addClicked = await page.evaluate((id) => {
    const b = document.querySelector(`.nav-add[hx-get*="parent=${id}"]`);
    if (!b) return false;
    b.click();
    return true;
  }, folder01Id);
  check("A: folder01's + (add inside) found", addClicked);
  await waitForm(null, folder01Id);
  const kind0 = await page.evaluate(() => document.querySelector('#modal-body select[name="kind"]')?.value);
  check("A: + inside folder01 defaults to Type=URL", kind0 === "link", kind0);
  us = await urlState();
  check("B: URL row visible + enabled + aria-required for Type=URL",
    !us.rowHidden && !us.inputDisabled && us.ariaRequired === "true", JSON.stringify(us));
  await page.type('#modal-body input[name="title"]', "url01");
  await submit();
  await sleep(900);
  us = await urlState();
  check("A: submit with empty URL is BLOCKED — modal stays open", await modalOpen());
  check("A: inline error by the URL field is visible with the catalog text",
    us.errHidden === false && us.errText === "Enter a URL for a URL item.", JSON.stringify(us));
  check("A: URL field focused + aria-invalid", us.focused && us.ariaInvalid === "true", JSON.stringify(us));
  check("A: no url01 node was created", !findNode(readData().tree.nodes, "url01"));

  // -- A3. type the URL -> saves as a URL node, no icon -------
  await page.type('#modal-body input[name="url"]', "http://google.com");
  us = await urlState();
  check("A: typing a URL clears the inline error", us.errHidden === true && !us.ariaInvalid, JSON.stringify(us));
  await submit();
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
  n = await waitStored("url01", (x) => x.url === "http://google.com");
  check("A: url01 stored as a URL node (url set, NO icon)", n?.url === "http://google.com" && !n?.icon, JSON.stringify(n));
  const parent = findNode(readData().tree.nodes, "folder01");
  check("A: url01 sits under folder01", (parent?.children || []).some((c) => c.title === "url01"));

  // -- B2. switch Type Folder<->URL toggles the row -----------
  await page.evaluate(() => document.querySelector('details[data-tree-id="bookmarks"] > summary .nav-add')?.click());
  await waitForm();
  await page.select('#modal-body select[name="kind"]', "link");
  await sleep(250);
  us = await urlState();
  check("B: switching to URL shows the row", !us.rowHidden && !us.inputDisabled, JSON.stringify(us));
  await page.type('#modal-body input[name="url"]', "https://typed-then-folder.example/");
  await page.select('#modal-body select[name="kind"]', "folder");
  await sleep(250);
  us = await urlState();
  check("B: switching back to Folder hides + disables the row again", us.rowHidden && us.inputDisabled, JSON.stringify(us));
  await page.type('#modal-body input[name="title"]', "folder02");
  await submit();
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
  n = await waitStored("folder02", (x) => x.icon === "folder");
  check("B: folder02 stored with NO url (typed URL discarded with the type switch)", n?.icon === "folder" && !n?.url, JSON.stringify(n));

  // -- C. direct API POST: kind=link + empty url -> 4xx -------
  const before = JSON.stringify(readData().tree.nodes);
  const api = await page.evaluate(async () => {
    const body = new URLSearchParams({ title: "API Bad URL", kind: "link", url: "   ", icon_manual: "0" });
    const r = await fetch("/admin/nodes", { method: "POST", body });
    return { status: r.status, text: (await r.text()).slice(0, 120) };
  });
  check("C: API POST kind=link + blank url -> 4xx", api.status >= 400 && api.status < 500, JSON.stringify(api));
  check("C: API rejection message names the missing URL", api.text.includes("Enter a URL"), api.text);
  check("C: data unchanged after the rejected POST", JSON.stringify(readData().tree.nodes) === before);

  // -- D. edit: clear the URL -> blocked; restore -> saves ----
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const url01Id = findNode(readData().tree.nodes, "url01")?.id;
  await page.waitForSelector(`.nav-edit[hx-get*="/admin/nodes/${url01Id}/edit"]`, { timeout: 8000 });
  await page.evaluate((id) => {
    document.querySelector(`.nav-edit[hx-get*="/admin/nodes/${id}/edit"]`)?.click();
  }, url01Id);
  await waitForm("url01");
  await page.evaluate(() => {
    const inp = document.querySelector('#modal-body input[name="url"]');
    inp.value = "";
    inp.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await submit();
  await sleep(900);
  us = await urlState();
  check("D: edit with cleared URL is BLOCKED (modal open, error shown)",
    (await modalOpen()) && us.errHidden === false, JSON.stringify(us));
  check("D: stored url01 still has its URL", findNode(readData().tree.nodes, "url01")?.url === "http://google.com");
  await page.type('#modal-body input[name="url"]', "http://google.com");
  await submit();
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
  check("D: restored URL saves", findNode(readData().tree.nodes, "url01")?.url === "http://google.com");

  // -- E. My Bookmarks editor: same block ---------------------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const d = document.querySelector('details[data-tree-id="my-bookmarks"]');
    if (d) d.open = true;
    d?.querySelector(".nav-add")?.click();
  });
  await waitForm();
  await page.select('#modal-body select[name="kind"]', "link");
  await sleep(250);
  await page.type('#modal-body input[name="title"]', "Mine No URL");
  await submit();
  await sleep(900);
  us = await urlState();
  check("E: My Bookmarks URL create with empty URL is BLOCKED",
    (await modalOpen()) && us.errHidden === false, JSON.stringify(us));
  await page.type('#modal-body input[name="url"]', "mine.example/");
  await submit();
  await page.waitForFunction(() => !document.querySelector("#modal[open]"), { timeout: 8000 }).catch(() => {});
  const lists = readData().admin_bookmarks.lists ?? [];
  const mine = lists.flatMap((l) => l.nodes ?? []).find((x) => x.title === "Mine No URL");
  check("E: My Bookmarks URL node saved with its (normalised) URL", mine?.url === "https://mine.example/", JSON.stringify(mine));

  await page.close();
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(300);
}
console.log(failures === 0 ? "v050-node-url-required: all passed" : `v050-node-url-required: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


