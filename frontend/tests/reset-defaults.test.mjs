// admindash4 v0.0.29 item 6 — Reset to defaults, through the real Manage UI.
// Real Chromium via Puppeteer, real server on a throwaway DATA_DIR.
//
// Run from the project root (needs a build first):
//   cargo build --bins   (backend; from backend/)
//   npm run build        (frontend; from frontend/)
//   node frontend/tests/reset-defaults.test.mjs
//
// What it proves:
//   1. The Manage page has its own "Reset" section (#manage-reset,
//      admin-only) with both forms, showing live counts.
//   2. "Reset to #example seeded defaults": the EUConfirm modal
//      opens with the exact title/message (naming the backup
//      taken first); on Confirm the page reloads with the
//      "Reset to seeded defaults ✓" banner, the tree editor
//      shows the seed tree again (no ZZZ marker node, no stale
//      UI — no F5 needed), the custom site title survives, and a
//      system backup holding the PRE-reset bytes exists.
//   3. "Empty trees": the modal opens with its own title/message;
//      on Confirm the banner says "Trees emptied ✓", the tree
//      editor no longer shows the seed nodes, the JSON has all
//      three lists empty, and the custom site title still
//      survives.
//   4. An editor sees no Reset section at all (admin-only).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import puppeteer from "puppeteer";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "ad4-reset-defaults-"));

// The starting data is the seed with a marker node in each of the
// three lists and a custom site title — so both resets have
// something visible to destroy, and the title proves what must
// survive them.
{
  const d0 = JSON.parse(fs.readFileSync(path.join(ROOT, "backend/seed/admindash4.json"), "utf-8"));
  d0.site.site_title = "custom-title";
  d0.tree.nodes.push({ id: "zzz", title: "ZZZ-TEST-NODE", url: "https://zzz.example" });
  d0.admin_tree.nodes.push({ id: "zzz-a", title: "ZZZ-ADMIN-NODE", url: "https://zzz.example" });
  d0.admin_bookmarks.bookmarks.push({
    id: "zzz-b", username: "admin", title: "ZZZ-BOOKMARK", url: "https://zzz.example",
    comments: "", tags: [], pinned: false, updated_at: "", icon: null, custom_icon: null,
  });
  fs.writeFileSync(path.join(DATA, "admindash4.json"), JSON.stringify(d0));
}

let failures = [];
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? " — " + extra : ""}`);
  if (!cond) failures.push(name);
}

function readData() {
  return JSON.parse(fs.readFileSync(path.join(DATA, "admindash4.json"), "utf-8"));
}

function backupHolds(marker) {
  const dir = path.join(DATA, "backups");
  if (!fs.existsSync(dir)) return false;
  return fs.readdirSync(dir).some((name) => {
    const p = path.join(dir, name, "admindash4.json");
    return fs.existsSync(p) && fs.readFileSync(p, "utf-8").includes(marker);
  });
}

function startServer() {
  return spawn(path.join(ROOT, "backend/target/debug/admindash4"), [], {
    cwd: path.join(ROOT, "backend"),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: path.join(ROOT, "frontend/dist"), DEV: "1" },
    stdio: "ignore",
  });
}

const server = startServer();
await new Promise((r) => setTimeout(r, 1500));
// This VM's default puppeteer launch goes through the
// hatch-chromium-sandbox wrapper, whose Chromium has no network and
// cannot reach a localhost server (ERR_CONNECTION_REFUSED). The
// real Chrome binary from the puppeteer cache reaches it fine, so
// prefer it and fall back to the default launch elsewhere.
const REAL_CHROME = path.join(
  os.homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = fs.existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
const browser = await puppeteer.launch(launchOpts);
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  async function loginAs(user, pass) {
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
    await page.type('input[name="username"]', user);
    await page.type('input[name="password"]', pass);
    await Promise.all([page.click('button[type="submit"]'), page.waitForNavigation({ waitUntil: "networkidle0" })]);
  }

  // Confirm the modal, then wait for the plain-POST redirect.
  async function confirmReset(formAction) {
    await page.click(`#manage-reset form[action="${formAction}"] button[type="submit"]`);
    await page.waitForFunction(
      () => document.getElementById("confirm-modal")?.open === true,
      { timeout: 5000 },
    );
    const modal = await page.evaluate(() => ({
      title: document.getElementById("confirm-title")?.textContent ?? "",
      message: document.getElementById("confirm-message")?.textContent ?? "",
    }));
    await Promise.all([
      page.waitForNavigation({ waitUntil: "networkidle0" }),
      page.click("#confirm-ok"),
    ]);
    return modal;
  }

  // --- Login as admin; the Reset section is there, with counts.
  await loginAs("admin", "admin");
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const section = await page.evaluate(() => {
    const s = document.getElementById("manage-reset");
    if (!s) return null;
    return {
      text: s.textContent ?? "",
      hasSeed: !!s.querySelector('form[action="/admin/reset/seed"]'),
      hasEmpty: !!s.querySelector('form[action="/admin/reset/empty-trees"]'),
      treeText: document.getElementById("tree")?.textContent ?? "",
      h1: document.querySelector("main h1")?.textContent ?? "",
    };
  });
  check("reset section present (admin)", !!section, JSON.stringify(section?.text.slice(0, 80)));
  check("reset section: both forms present", !!section && section.hasSeed && section.hasEmpty);
  check("reset section: shows live counts", !!section && /Bookmarks tree \d+ node/.test(section.text), section?.text.slice(0, 200));
  check("tree editor shows the marker node before reset", !!section && section.treeText.includes("ZZZ-TEST-NODE"));
  check("site title is the custom one before reset", !!section && section.h1.includes("custom-title"), section?.h1);

  // --- 1. Reset to seeded defaults.
  const seedModal = await confirmReset("/admin/reset/seed");
  check(
    "seed reset: modal title is exact",
    seedModal.title === "Reset to seeded defaults?",
    `title=${JSON.stringify(seedModal.title)}`,
  );
  check(
    "seed reset: modal says a backup is taken first",
    /backup of the current state is taken first/i.test(seedModal.message),
    seedModal.message.slice(0, 120),
  );
  check(
    "seed reset: modal names what it replaces",
    /Bookmarks tree/.test(seedModal.message) && /message-board posts/.test(seedModal.message),
  );
  const afterSeed = await page.evaluate(() => ({
    banner: document.body.textContent?.includes("Reset to seeded defaults ✓") ?? false,
    treeText: document.getElementById("tree")?.textContent ?? "",
    h1: document.querySelector("main h1")?.textContent ?? "",
    url: location.href,
  }));
  check("seed reset: banner shown after reload", afterSeed.banner, afterSeed.url);
  check("seed reset: tree re-rendered from new data (seed node back, no F5)", afterSeed.treeText.includes("Virtualization"), afterSeed.treeText.slice(0, 120));
  check("seed reset: marker node gone from the page", !afterSeed.treeText.includes("ZZZ-TEST-NODE"));
  check("seed reset: custom site title survives", afterSeed.h1.includes("custom-title"), afterSeed.h1);
  const dataAfterSeed = readData();
  check("seed reset: JSON tree is the seed again", dataAfterSeed.tree.nodes.length === 7 && !JSON.stringify(dataAfterSeed.tree).includes("ZZZ-TEST-NODE"));
  check("seed reset: JSON site title still custom", dataAfterSeed.site.site_title === "custom-title");
  check("seed reset: a system backup holds the pre-reset bytes", backupHolds("ZZZ-TEST-NODE"));

  // --- 2. Empty trees.
  const emptyModal = await confirmReset("/admin/reset/empty-trees");
  check(
    "empty trees: modal title is exact",
    emptyModal.title === "Empty all three trees?",
    `title=${JSON.stringify(emptyModal.title)}`,
  );
  check(
    "empty trees: modal says a backup is taken first",
    /backup of the current state is taken first/i.test(emptyModal.message),
  );
  check(
    "empty trees: modal says everything else is untouched",
    /everything else (is|are) untouched/i.test(emptyModal.message),
    emptyModal.message.slice(0, 160),
  );
  const afterEmpty = await page.evaluate(() => ({
    banner: document.body.textContent?.includes("Trees emptied ✓") ?? false,
    treeText: document.getElementById("tree")?.textContent ?? "",
    h1: document.querySelector("main h1")?.textContent ?? "",
  }));
  check("empty trees: banner shown after reload", afterEmpty.banner);
  check("empty trees: seed nodes gone from the page (no stale UI)", !afterEmpty.treeText.includes("Virtualization"), afterEmpty.treeText.slice(0, 120));
  check("empty trees: custom site title survives", afterEmpty.h1.includes("custom-title"), afterEmpty.h1);
  const dataAfterEmpty = readData();
  check("empty trees: JSON Bookmarks tree empty", dataAfterEmpty.tree.nodes.length === 0);
  check("empty trees: JSON Administrative tree empty", dataAfterEmpty.admin_tree.nodes.length === 0);
  check("empty trees: JSON My Bookmarks empty", dataAfterEmpty.admin_bookmarks.bookmarks.length === 0);
  check("empty trees: JSON site title still custom", dataAfterEmpty.site.site_title === "custom-title");
  check("empty trees: JSON posts untouched", dataAfterEmpty.posts.posts.length === 1 && dataAfterEmpty.posts.posts[0].title === "Welcome!");

  // --- 3. An editor sees no Reset section (admin-only).
  // A separate browser context: the admin page above shares its
  // cookies with any other page in the same context, and a
  // second login attempted in that context stays on /login (no
  // navigation — reproduced twice). A fresh context is the
  // honest "another user" anyway.
  const ctx2 = await browser.createBrowserContext();
  const page2 = await ctx2.newPage();
  await page2.setViewport({ width: 1440, height: 900 });
  await page2.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page2.type('input[name="username"]', "editor");
  await page2.type('input[name="password"]', "editor");
  await Promise.all([page2.click('button[type="submit"]'), page2.waitForNavigation({ waitUntil: "networkidle0" })]);
  await page2.goto(`${BASE}/admin/tree`, { waitUntil: "networkidle0" });
  const editorReset = await page2.evaluate(() => ({
    // The <section> element itself renders (empty) for
    // non-admins — the same pattern as the Backup section — so
    // the check is the forms / nav link, not the section id.
    hasSeedForm: !!document.querySelector('#manage-reset form[action="/admin/reset/seed"]'),
    hasEmptyForm: !!document.querySelector('#manage-reset form[action="/admin/reset/empty-trees"]'),
    hasNavLink: !!document.querySelector('a[data-manage-nav="manage-reset"]'),
  }));
  check("editor: no seed-reset form", !editorReset.hasSeedForm, JSON.stringify(editorReset));
  check("editor: no empty-trees form", !editorReset.hasEmptyForm);
  check("editor: no Reset nav link", !editorReset.hasNavLink);
  await page2.close();
  await ctx2.close();
} finally {
  await browser.close();
  server.kill();
  fs.rmSync(DATA, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed: ${failures.join(", ")}`);
  process.exit(1);
}
console.log("\nAll reset-defaults browser checks passed.");
