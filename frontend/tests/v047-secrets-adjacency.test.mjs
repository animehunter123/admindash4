
// admindash4 v0.0.47 (items 4 + 5) — secrets sit RIGHT against
// their key icon, and the Proxmox Backup Server seed carries
// its new comment + secret.
//
// Item 4: Figa's annotated screenshot of the SEARCH DROPDOWN
// showed 🔑, then a visible GAP, then the secret pill. The gap
// was the .res flex row's .6rem column gap landing between the
// key chip and the code.secret pill (two separate flex items).
// The pair now rides in ONE flex item (.secret-pair, gap 0).
// The audit of the other v0.0.46 surfaces found a literal
// space in the ButtonBoard row template (removed) and the
// Links page already adjacent (maud emits no whitespace there
// and .ic has no horizontal margins). This suite MEASURES all
// three surfaces: the distance from the key icon's right edge
// to the secret pill's left edge (search) / the secret text's
// left edge (ButtonBoard, Links — those render bare text, no
// pill) must be <= 2 px. What is asserted is icon-to-pill
// adjacency in search — the pill keeps its own internal
// padding, which is inside the pill and was never the gap in
// Figa's photo.
//
// Item 5: the seeded "Proxmox Backup Server" node now carries
// comment "testcomment01" and secret
// "secretusername01/secretpassword01" (fresh data — this suite
// boots a fresh DATA_DIR, so it reads the seed exactly as a
// new install / Reset-to-defaults would produce it).
//
// Run: node frontend/tests/v047-secrets-adjacency.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v047secret-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;
const SECRET = "secretusername01/secretpassword01";
const COMMENT = "testcomment01";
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
// Distance from an icon element's right edge to the secret
// text inside `wrap`: a bare text node's first glyph
// (ButtonBoard), or the <code> element's left edge when the
// text rides in one (Links — the same pill-edge measure as
// the search assertion).
const ICON_TO_TEXT = (wrap) => {
  const icon = wrap.querySelector("svg");
  if (!icon) return null;
  const ir = icon.getBoundingClientRect();
  const node = [...wrap.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
  if (node) {
    const range = document.createRange();
    range.selectNodeContents(node);
    return { gap: range.getBoundingClientRect().left - ir.right, text: node.textContent };
  }
  const code = wrap.querySelector("code");
  if (code) return { gap: code.getBoundingClientRect().left - ir.right, text: code.textContent };
  return null;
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
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);

  // --- Search dropdown: seed values + adjacency -----------------
  await page.goto(`${BASE}/`, { waitUntil: "networkidle0" });
  await sleep(400);
  await page.click("#q");
  await page.type("#q", "prox");
  await sleep(1200);
  const search = await page.evaluate((secret, comment) => {
    const res = [...document.querySelectorAll("#results li")]
      .find((li) => li.textContent.includes("Proxmox Backup Server"));
    if (!res) return null;
    const pair = res.querySelector(".secret-pair");
    const chip = pair?.querySelector(".chip");
    const code = pair?.querySelector("code.secret");
    const commentEl = res.querySelector(".res-c");
    let gap = null;
    if (chip && code) gap = code.getBoundingClientRect().left - chip.getBoundingClientRect().right;
    return {
      hasPair: !!pair,
      codeText: code?.textContent ?? "",
      comment: commentEl?.textContent ?? "",
      gap,
      rowText: res.textContent,
    };
  }, SECRET, COMMENT);
  check("search: PBS result renders the key+secret as one pair", !!search?.hasPair, JSON.stringify(search));
  check("search: the seeded secret is the NEW value", search?.codeText === SECRET, search?.codeText);
  check("search: the seeded comment shows as testcomment01", (search?.comment ?? "").includes(COMMENT), search?.comment);
  check("search: key icon to secret pill gap <= 2px", search !== null && search.gap !== null && search.gap <= 2,
    `gap=${search?.gap}`);

  // --- ButtonBoard modal row: seed secret + adjacency -----------
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "networkidle0" });
  await sleep(500);
  const opened = await page.evaluate(() => {
    const tile = [...document.querySelectorAll("[data-bb-open]")].find((b) => b.getAttribute("data-bb-title") === "Virtualization");
    if (!tile) return false;
    tile.click();
    return true;
  });
  check("buttonboard: Virtualization tile clicked", opened);
  await sleep(900);
  const bb = await page.evaluate((measureSrc, secret) => {
    const measure = eval(`(${measureSrc})`);
    const row = [...document.querySelectorAll(".bb-modal-row")].find((r) => r.textContent.includes("Proxmox Backup Server"));
    if (!row) return null;
    const sec = row.querySelector(".bb-row-secret");
    if (!sec) return { hasSecret: false };
    const m = measure(sec);
    return { hasSecret: true, gap: m?.gap, text: m?.text, rowText: row.textContent };
  }, ICON_TO_TEXT.toString(), SECRET);
  check("buttonboard: PBS row shows the secret span", bb?.hasSecret === true, JSON.stringify(bb));
  check("buttonboard: the seeded secret is the NEW value", (bb?.text ?? "").includes(SECRET), bb?.text);
  check("buttonboard: key icon to secret text gap <= 2px", bb !== null && bb.gap !== null && bb.gap !== undefined && bb.gap <= 2,
    `gap=${bb?.gap}`);
  await page.keyboard.press("Escape");
  await sleep(300);

  // --- Links page: adjacency (already tight — regression pin) ---
  await page.goto(`${BASE}/links`, { waitUntil: "networkidle0" });
  const links = await page.evaluate((measureSrc, secret) => {
    const measure = eval(`(${measureSrc})`);
    const rows = [...document.querySelectorAll("li")].filter((li) => li.textContent.includes("Proxmox Backup Server"));
    const row = rows[rows.length - 1];
    if (!row) return null;
    const wrap = row.querySelector(".secret-revealed");
    if (!wrap) return { hasWrap: false };
    const m = measure(wrap);
    return { hasWrap: true, gap: m?.gap, text: m?.text };
  }, ICON_TO_TEXT.toString(), SECRET);
  check("links: PBS row reveals its secret", links?.hasWrap === true, JSON.stringify(links));
  check("links: the seeded secret is the NEW value", (links?.text ?? "").includes(SECRET), links?.text);
  check("links: key icon to secret text gap <= 2px", links !== null && links.gap !== null && links.gap !== undefined && links.gap <= 2,
    `gap=${links?.gap}`);
} finally {
  if (browser) await browser.close();
  server.kill();
}
console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);


