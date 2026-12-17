
// admindash4 v0.0.42 — three navbar extras, all through the
// real UI in LEFT mode as admin:
//   A. Row CLONE asks first (Figa's rule): clicking a navbar
//      folder's clone button opens EUConfirm naming the folder
//      and its subtree size; Cancel clones nothing; Clone makes
//      exactly one copy. A link row behaves the same.
//   B. Open all / Close all (#nav-expand-all): flips every
//      top-level tree section together, the label is state-aware
//      and follows manual toggles (v0.0.77: anything open means
//      the next click CLOSES all — one click minimizes on a
//      fresh load), and the control is hidden in
//      the collapsed rail and absent from a top-mode page.
//      B3 (v0.0.43): it shares the Toggle navbar row (left of
//      it), adds no head height, and degrades to icon-only at
//      narrow sidebar widths while staying fully functional.
//   C. The My Bookmarks separator (hr.side-sep): present between
//      the My Bookmarks section and the apps list, a 1px
//      border-colour rule, hidden in the collapsed rail.
//
// Run: node frontend/tests/nav-extras.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-navextras-"));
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
const countTitle = (nodes, title) =>
  (nodes ?? []).reduce((n, x) => n + (x.title === title ? 1 : 0) + countTitle(x.children, title), 0);
const countAll = (title) => {
  const d = readData();
  return countTitle(d.tree?.nodes, title) + countTitle(d.admin_tree?.nodes, title);
};

let browser;
try {
  await waitForServer();
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  const launchOpts = existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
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
  check("left nav mode", await page.evaluate(() => document.body.classList.contains("nav-left")));

  // ---- C. Separator ----
  const sep = await page.evaluate(() => {
    const hr = document.querySelector(".side-nav hr.side-sep");
    if (!hr) return null;
    const cs = getComputedStyle(hr);
    const apps = document.querySelector("nav.side-apps");
    const mine = document.querySelector('.side-nav details[data-tree-id="my-bookmarks"]');
    return {
      borderTopWidth: cs.borderTopWidth,
      zoom: parseFloat(getComputedStyle(document.documentElement).zoom) || 1,
      borderTopStyle: cs.borderTopStyle,
      beforeApps: !!apps && (hr.compareDocumentPosition(apps) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      afterMine: !!mine && (mine.compareDocumentPosition(hr) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      display: cs.display,
    };
  });
  check("separator exists after My Bookmarks, before the apps", !!sep && sep.afterMine && sep.beforeApps, JSON.stringify(sep));
  // v0.0.44: under the built-in html zoom (0.8), Chromium reports
  // computed border widths in visual space (1 layout px computes to
  // 1.25px). The rule is still a 1px layout border: computed * zoom
  // must be ~1.
  check("separator is a 1px solid rule", sep?.borderTopStyle === "solid" && Math.abs(parseFloat(sep?.borderTopWidth || "0") * (sep?.zoom || 1) - 1) < 0.1, `${sep?.borderTopWidth}/${sep?.borderTopStyle} zoom=${sep?.zoom}`);
  check("separator is visible in the expanded sidebar", sep?.display !== "none");

  // ---- B. Open all / Close all ----
  const expandState = () => page.evaluate(() => ({
    label: document.querySelector("#nav-expand-all .side-label")?.textContent?.trim(),
    states: [...document.querySelectorAll(".side-nav details.side-bookmarks")].map((d) => d.open),
  }));
  let st = await expandState();
  // v0.0.77: fresh load has Bookmarks open (the rest closed);
  // anything open -> label Close all, FIRST click minimizes.
  check("expand-all present, fresh load label is Close all (something open)", st.label === "Close all" && st.states.some(Boolean) && !st.states.every(Boolean), `label=${st.label} states=${st.states.join(",")}`);
  await page.click("#nav-expand-all");
  await sleep(300);
  st = await expandState();
  check("first click closes every tree section (one click minimizes)", st.states.every((s) => !s), st.states.join(","));
  check("label flips to Open all", st.label === "Open all", st.label);
  await page.click("#nav-expand-all");
  await sleep(300);
  st = await expandState();
  check("second click opens every tree section", st.states.every(Boolean), st.states.join(","));
  check("label flips back to Close all", st.label === "Close all", st.label);
  await page.click("#nav-expand-all");
  await sleep(300);
  st = await expandState();
  check("third click closes all again", st.states.every((s) => !s) && st.label === "Open all", `label=${st.label} states=${st.states.join(",")}`);
  // Manual toggle interplay: open ONE section by clicking its
  // summary LABEL. Hover first, THEN measure and click — the
  // hover reveals the header's action buttons and the label
  // settles to its final box, exactly what a user's click sees
  // (a blind centre-click on the summary can land on the +
  // button instead — measured the hard way).
  const labelPoint = await page.evaluate(() => {
    const s = document.querySelector('.side-nav details[data-tree-id="bookmarks"] > summary');
    const r = s.getBoundingClientRect();
    return { x: r.left + 40, y: r.top + r.height / 2 };
  });
  await page.mouse.move(labelPoint.x, labelPoint.y);
  await sleep(250);
  const labelPoint2 = await page.evaluate(() => {
    const s = document.querySelector('.side-nav details[data-tree-id="bookmarks"] > summary .side-label');
    const r = s.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(labelPoint2.x, labelPoint2.y);
  await page.mouse.down();
  await sleep(60);
  await page.mouse.up();
  await sleep(300);
  st = await expandState();
  check("a manual open flips the label to Close all (anything open)", st.label === "Close all" && st.states.filter(Boolean).length === 1, `label=${st.label} open=${st.states.filter(Boolean).length}`);
  // Collapsed rail hides the control (and the separator).
  await page.click(".side-collapse");
  await sleep(400);
  const rail = await page.evaluate(() => ({
    collapsed: document.body.classList.contains("sidebar-collapsed"),
    btn: getComputedStyle(document.getElementById("nav-expand-all")).display,
    sep: getComputedStyle(document.querySelector(".side-nav hr.side-sep")).display,
  }));
  check("collapsed rail hides Open all and the separator", rail.collapsed && rail.btn === "none" && rail.sep === "none", JSON.stringify(rail));
  await page.click(".side-collapse");
  await sleep(400);

  // ---- B3. v0.0.43: Open all SHARES the Toggle navbar row ----
  // (Figa: the v0.0.42 own row wasted a line. The pair now sits
  // on one flex row, Open all on the left; at narrow sidebar
  // widths Open all degrades to icon-only via a container query
  // on .side-head, and its chevron icon is state-aware.)
  const rowGeom = () => page.evaluate(() => {
    const ex = document.getElementById("nav-expand-all");
    const tg = document.getElementById("nav-toggle");
    const head = document.querySelector(".side-head");
    const er = ex.getBoundingClientRect(), tr = tg.getBoundingClientRect();
    const tl = tg.querySelector(".side-label");
    return {
      sameRow: Math.abs(er.top - tr.top) <= 1 && Math.abs(er.height - tr.height) <= 1,
      leftOf: er.right <= tr.left + 1,
      headH: head.getBoundingClientRect().height,
      exLabel: getComputedStyle(ex.querySelector(".side-label")).display,
      exW: Math.round(er.width),
      tgLabelTrunc: tl ? tl.scrollWidth > tl.clientWidth + 1 : null,
    };
  });
  let g = await rowGeom();
  check("v0.0.43: Open all and Toggle navbar share one row, Open all on the left", g.sameRow && g.leftOf, JSON.stringify(g));
  const headHWithout = await page.evaluate(() => {
    const ex = document.getElementById("nav-expand-all");
    const prev = ex.style.display;
    ex.style.display = "none";
    const h = document.querySelector(".side-head").getBoundingClientRect().height;
    ex.style.display = prev;
    return h;
  });
  check("v0.0.43: the shared row adds no head height vs the toggle row alone", Math.abs(g.headH - headHWithout) <= 1, `with=${g.headH} without=${headHWithout}`);
  // Narrow sidebar (200px): icon-only Open all, Toggle keeps
  // its full label, and the icon button still does the job.
  await page.evaluate(() => { localStorage.setItem("eu_sidebar_width", "200"); document.body.style.setProperty("--sidebar-width", "200px"); });
  await sleep(300);
  g = await rowGeom();
  check("v0.0.43: narrow sidebar — Open all icon-only, same row, Toggle label intact", g.exLabel === "none" && g.sameRow && g.tgLabelTrunc === false, JSON.stringify(g));
  // v0.0.77 rule: something is open (Bookmarks, manually),
  // so the icon-only click CLOSES all first.
  await page.click("#nav-expand-all");
  await sleep(400);
  st = await expandState();
  check("v0.0.77: icon-only button still flips every section (closes first)", st.states.every((x) => !x) && st.label === "Open all", `label=${st.label} states=${st.states.join(",")}`);
  check("v0.0.77: no .all-open while nothing is open",
    await page.evaluate(() => !document.getElementById("nav-expand-all").classList.contains("all-open")));
  await page.click("#nav-expand-all");
  await sleep(400);
  st = await expandState();
  check("v0.0.43: next click opens every section", st.states.every(Boolean) && st.label === "Close all", `label=${st.label} states=${st.states.join(",")}`);
  check("v0.0.43: button carries .all-open while everything is open",
    await page.evaluate(() => document.getElementById("nav-expand-all").classList.contains("all-open")));
  await page.click("#nav-expand-all");
  await sleep(400);
  // Wide sidebar (320px): the label returns.
  await page.evaluate(() => { localStorage.setItem("eu_sidebar_width", "320"); document.body.style.setProperty("--sidebar-width", "320px"); });
  await sleep(300);
  g = await rowGeom();
  check("v0.0.43: wide sidebar — the Open all label returns", g.exLabel !== "none" && g.exW > 60, JSON.stringify(g));
  // Restore the default width and the exact section state the
  // sections below inherited (only Bookmarks open).
  await page.evaluate(() => {
    localStorage.removeItem("eu_sidebar_width");
    document.body.style.removeProperty("--sidebar-width");
    const d = document.querySelector('.side-nav details[data-tree-id="bookmarks"]');
    if (d && !d.open) { d.open = true; d.dispatchEvent(new Event("toggle")); }
  });
  await sleep(300);

  // ---- A. Row clone confirm ----
  const folder = await page.evaluate(() => {
    const li = document.querySelector('.side-nav details[data-tree-id="bookmarks"] li.tree-node.has-sub[data-node-title]');
    return li ? { title: li.dataset.nodeTitle, id: li.dataset.id } : null;
  });
  check("a navbar folder row exists", !!folder, JSON.stringify(folder));
  const copiesBefore = countAll(`${folder.title} (copy)`);
  const totalBefore = countAll(folder.title);
  // v0.0.54 (item 2): the row clone button for a FOLDER lives
  // in the flyout's action row now, not in a hover cluster —
  // hover the row, wait for its flyout (and its action row),
  // then click the clone at its centre with a real mouse path.
  const clickRowClone = async () => {
    const rowSel = `.side-nav li.tree-node[data-id="${folder.id}"] > .tree-row`;
    await page.hover(rowSel).catch(() => {});
    await page.waitForFunction(() => !!document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-clone"), { timeout: 5000 });
    const pt = await page.evaluate(() => {
      const r = document.querySelector(".tree-flyout.open .tree-flyout-actions .nav-clone").getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(pt.x, pt.y, { steps: 6 });
    await page.mouse.click(pt.x, pt.y);
  };
  await clickRowClone();
  await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
  const modalText = await page.evaluate(() => ({
    open: document.getElementById("confirm-modal")?.open === true,
    title: document.getElementById("confirm-title")?.textContent ?? "",
    msg: document.getElementById("confirm-message")?.textContent ?? "",
  }));
  check("folder clone asks first (EUConfirm)", modalText.open && modalText.title.includes(folder.title), modalText.title);
  check("the message names the whole subtree", /everything inside it/.test(modalText.msg), modalText.msg.slice(0, 90));
  await page.evaluate(() => document.getElementById("confirm-cancel").click());
  await sleep(600);
  check("Cancel clones nothing", countAll(`${folder.title} (copy)`) === copiesBefore && countAll(folder.title) === totalBefore);
  await clickRowClone();
  await page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 5000 }).catch(() => {});
  await page.evaluate(() => document.getElementById("confirm-ok").click());
  await sleep(1200);
  check("confirm clones exactly once", countAll(`${folder.title} (copy)`) === copiesBefore + 1,
    `copies before=${copiesBefore} after=${countAll(`${folder.title} (copy)`)}`);

  // ---- B2. Top mode: hidden after the client toggle, and not
  // rendered at all when the SITE renders top mode ----
  await page.click("#nav-toggle");
  await sleep(600);
  const clientTop = await page.evaluate(() => {
    const b = document.getElementById("nav-expand-all");
    return {
      navTop: document.body.classList.contains("nav-top"),
      visible: !!b && b.getClientRects().length > 0 && getComputedStyle(b).display !== "none",
    };
  });
  check("client top mode: body is nav-top and the control is not visible", clientTop.navTop && !clientTop.visible, JSON.stringify(clientTop));
  // Server-rendered top mode: set the logged-in navbar position
  // in Manage (real radio + real save), then reload.
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  await page.click('input[name="navbar_position_user"][value="top"]');
  const siteForm = await page.evaluate(() => {
    const radio = document.querySelector('input[name="navbar_position_user"][value="top"]');
    const form = radio?.closest("form");
    const submit = form?.querySelector('button[type="submit"]');
    if (submit) { submit.click(); return true; }
    return false;
  });
  check("site settings saved with top navbar for logged-in users", siteForm);
  // v0.0.44 harness repair: the Manage save schedules its own
  // location.reload() 900 ms after the response (pre-existing
  // design). Sleeping exactly 900 ms and then navigating races
  // that reload — under the larger v0.0.44 bundle the reload now
  // wins and aborts this goto (net::ERR_ABORTED). Wait for the
  // app's reload to land first, THEN navigate.
  await page.waitForNavigation({ waitUntil: "networkidle0", timeout: 5000 }).catch(() => {});
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  const top = await page.evaluate(() => ({
    navTop: document.body.classList.contains("nav-top"),
    btn: !!document.getElementById("nav-expand-all"),
  }));
  check("server-rendered top mode has no Open-all control in the DOM", top.navTop && !top.btn, JSON.stringify(top));
} catch (e) {
  console.log(`FAIL  harness error — ${e.message}`);
  failures++;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill("SIGTERM");
  await sleep(400);
}
console.log(failures === 0 ? "nav-extras: all passed" : `nav-extras: ${failures} failure(s)`);
process.exit(failures === 0 ? 0 : 1);


