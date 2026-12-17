// v0.0.72 items harness — DIVIDERnn prepopulated divider
// names (grey, select-all, plain vs labelled, every add
// path, clone/renumber) and the kind-change warning modal
// (every conversion direction, Cancel keeps edits, Confirm
// saves, Undo restores, no warning when unchanged or on
// create). Real Chromium + one real server process.
// Run: node tests/v072-items.test.mjs [BIN]
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, copyFileSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const BIN = process.argv[2] || join(ROOT, "backend/target/debug/admindash4");
const PORT = 19000 + Math.floor(Math.random() * 800);
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN, SERVER_BIN);

function seedData() {
  const seed = JSON.parse(readFileSync(join(ROOT, "backend/seed/admindash4.json"), "utf8"));
  const node = (id, title, kind = "link", children = [], extra = {}) => ({
    id, kind, title,
    ...(kind === "link" && !children.length ? { url: `https://example.invalid/${id}` } : {}),
    children, in_navbar: true, in_cards: true, ...extra,
  });
  const tree = (id, name, extra) => ({
    id, name, builtin: false, nodes_key: "", nodes: [],
    icon: "star", expand_by_default: false,
    show_in_navbar: true, show_in_buttonboard: true,
    autosort: true, admin_only: false, ...extra,
  });
  seed.tree = {
    nodes: [
      node("docs", "Docs", "link", [
        node("apple", "apple"),
        node("div1", "DIVIDER01", "divider"),
        node("zebra", "zebra"),
        node("divlegacy", "Divider", "divider"),
        node("divlabel", "Servers", "divider"),
      ]),
      node("plainlink", "Plain Link"),
      node("boardsec", "Board Section", "divider"),
      node("jsitem", "Js Item", "js", [], { html: "<p>hi</p>", js: "1+1" }),
    ],
    trees: [
      tree("bookmarks", "Bookmarks", { builtin: true, nodes_key: "tree", icon: "bookmark", expand_by_default: true }),
      tree("admin", "Administrative", { builtin: true, nodes_key: "admin_tree", icon: "shield", show_in_navbar: false, admin_only: true }),
    ],
  };
  seed.admin_tree = { nodes: [node("adm1", "Admin Link")] };
  seed.admin_bookmarks = {
    lists: [{
      id: "default", username: "admin", name: "My Bookmarks",
      nodes: [
        node("myfolder", "My Folder", "link", [node("mykid", "My Kid")]),
        node("mydiv", "DIVIDER01", "divider"),
        node("mylink", "My Link"),
      ],
      expand_by_default: true, show_in_navbar: true,
      show_in_buttonboard: true, autosort: true,
    }],
  };
  seed.apps = [
    ["buttonboard", "Button Board", "/buttonboard", 1],
    ["board", "Message Board", "/board", 2],
    ["links", "Links", "/links", 3],
  ].map(([id, name, route, order]) => ({
    id, name, route, order,
    visibility: { homepage_anon: true, homepage_user: true, navbar_anon: true, navbar_logged_in: true },
  }));
  return seed;
}

const DATA = mkdtempSync(join(tmpdir(), "ad4-v072-"));
writeFileSync(join(DATA, "admindash4.json"), JSON.stringify(seedData(), null, 2));
const proc = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: { ...process.env, PORT: String(PORT), DATA_DIR: DATA, STATIC_DIR: "../frontend/dist", DEV: "1" },
  stdio: "ignore",
});
const dataJson = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
function findNode(nodes, id) {
  for (const n of nodes ?? []) {
    if (n.id === id) return n;
    const hit = findNode(n.children, id);
    if (hit) return hit;
  }
  return null;
}
const treeNode = (id) => findNode(dataJson().tree.nodes, id);
const myNode = (id) => findNode(dataJson().admin_bookmarks.lists[0].nodes, id);
function allTitles(nodes, out = []) {
  for (const n of nodes ?? []) { out.push(n.title); allTitles(n.children, out); }
  return out;
}

let passed = 0, failed = 0;
function check(name, cond, extra = "") {
  if (cond) { passed++; console.log(`ok   ${name}`); }
  else { failed++; console.log(`FAIL ${name}${extra ? ` — ${extra}` : ""}`); }
}

let browser;
try {
  let up = false;
  for (let i = 0; i < 80 && !up; i++) {
    try { const r = await fetch(`${BASE}/healthz`); up = r.ok; } catch {}
    if (!up) await sleep(200);
  }
  check("server starts", up);
  const REAL_CHROME = join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome");
  browser = await puppeteer.launch(existsSync(REAL_CHROME)
    ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
    : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  page.on("dialog", (d) => void d.accept());
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: "admin", password: "admin" }),
    });
  });
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);

  const formState = () => page.evaluate(() => {
    const form = document.querySelector("#modal[open] form[data-node-form]");
    if (!form) return null;
    const title = form.querySelector('input[name="title"]');
    const url = form.querySelector('input[name="url"]');
    return {
      kind: form.querySelector('select[name="kind"]')?.value,
      title: title?.value,
      titleGrey: title?.classList.contains("divider-placeholder"),
      titleColor: title ? getComputedStyle(title).color : null,
      urlColor: url ? getComputedStyle(url).color : null,
      selStart: title?.selectionStart, selEnd: title?.selectionEnd,
      hintHidden: form.querySelector("[data-divider-hint]")?.hidden,
      nextDivider: form.dataset.nextDivider,
      editKind: form.dataset.editKind ?? null,
      childCount: form.dataset.childCount ?? null,
    };
  });
  const confirmState = () => page.evaluate(() => {
    const d = document.querySelector("#confirm-modal");
    return {
      open: !!d?.open,
      title: document.querySelector("#confirm-title")?.textContent ?? "",
      message: document.querySelector("#confirm-message")?.textContent ?? "",
      ok: document.querySelector("#confirm-ok")?.textContent ?? "",
      cancel: document.querySelector("#confirm-cancel")?.textContent ?? "",
    };
  });
  async function waitForm() {
    for (let i = 0; i < 40; i++) {
      if (await page.evaluate(() => !!document.querySelector("#modal[open] form[data-node-form]"))) return true;
      await sleep(150);
    }
    return false;
  }
  async function closeModal() {
    await page.evaluate(() => {
      const form = document.querySelector("#modal[open] form");
      form?.querySelector('[data-action="close-modal"], [data-action="close-dialog"]')?.click();
    });
    await sleep(400);
    // Dirty guard may ask Discard / Keep editing.
    const c = await confirmState();
    if (c.open) {
      await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
      await sleep(400);
    }
  }
  const clickHx = (match) => page.evaluate((m) => {
    const b = [...document.querySelectorAll("button[hx-get]")]
      .find((x) => (x.getAttribute("hx-get") ?? "").includes(m));
    b?.click();
    return !!b;
  }, match);
  const setKind = async (kind) => {
    await page.select('#modal form[data-node-form] select[name="kind"]', kind);
    await sleep(250);
  };
  const saveForm = async () => {
    await page.evaluate(() =>
      document.querySelector('#modal form[data-node-form] button[type="submit"]')?.click());
    await sleep(700);
  };

  // ---- item 1: navbar + add, choose Divider -> grey DIVIDER02 ----
  check("add path navbar: + opens the add form", await clickHx("/admin/nodes/new") && await waitForm());
  let st = await formState();
  check("add form stamps next divider DIVIDER02, no edit-kind (create never warns)",
    st.nextDivider === "DIVIDER02" && st.editKind === null, JSON.stringify(st));
  await setKind("divider");
  st = await formState();
  check("choose Divider: title prefilled DIVIDER02, grey, hint shown, selected",
    st.title === "DIVIDER02" && st.titleGrey && st.hintHidden === false
      && st.selStart === 0 && st.selEnd === "DIVIDER02".length,
    JSON.stringify(st));
  check("grey is the muted colour, not the normal text colour",
    st.titleColor !== st.urlColor, JSON.stringify(st));
  await saveForm();
  check("save: no kind-change warning on create", !(await confirmState()).open);
  check("saved DIVIDER02 in the tree, unique",
    allTitles(dataJson().tree.nodes).filter((t) => t === "DIVIDER02").length === 1);
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  const plainRows = await page.evaluate(() =>
    [...document.querySelectorAll("li.sep-node")].map((li) => ({
      title: li.dataset.nodeTitle,
      label: li.querySelector(".sep-label")?.textContent ?? null,
    })));
  check("DIVIDER01/DIVIDER02/legacy Divider render plain; Servers/Board Section labelled",
    plainRows.filter((r) => ["DIVIDER01", "DIVIDER02", "Divider"].includes(r.title))
        .every((r) => r.label === null)
      && plainRows.find((r) => r.title === "Servers")?.label === "Servers",
    JSON.stringify(plainRows));

  // ---- item 1: typing replaces the grey name with a label ----
  await clickHx("/admin/nodes/new");
  await waitForm();
  await setKind("divider");
  await page.keyboard.type("My Section");
  await sleep(250);
  st = await formState();
  check("typing replaces the selected grey name; label title is not grey",
    st.title === "My Section" && !st.titleGrey, JSON.stringify(st));
  await saveForm();
  check("labelled divider saved as typed",
    allTitles(dataJson().tree.nodes).includes("My Section"));

  // ---- item 1: switch away clears the untouched auto name ----
  await clickHx("/admin/nodes/new");
  await waitForm();
  await setKind("divider");
  st = await formState();
  const autoName = st.title;
  await setKind("folder");
  st = await formState();
  check("switching away from Divider clears the untouched auto name",
    st.title === "" && /^DIVIDER\d+$/.test(autoName), JSON.stringify(st));
  await setKind("divider");
  st = await formState();
  check("switching back prefills the same next number again",
    st.title === autoName && st.titleGrey, JSON.stringify(st));
  await closeModal();

  // ---- item 1: typed title first is kept as the label ----
  await clickHx("/admin/nodes/new");
  await waitForm();
  await page.evaluate(() => {
    const t = document.querySelector('#modal form[data-node-form] input[name="title"]');
    t.focus(); t.value = "Typed First";
    t.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await setKind("divider");
  st = await formState();
  check("a title typed before choosing Divider is kept (becomes the label)",
    st.title === "Typed First" && !st.titleGrey, JSON.stringify(st));
  await closeModal();

  // ---- item 1: flyout divider + path ----
  await page.evaluate(() =>
    document.querySelector('li[data-id="div1"] .nav-add')?.click());
  check("add path flyout: divider + opens the add form", await waitForm());
  await setKind("divider");
  st = await formState();
  check("flyout add prefills a fresh grey DIVIDERnn",
    /^DIVIDER\d+$/.test(st.title) && st.titleGrey, JSON.stringify(st));
  await saveForm();
  const titlesAfterFlyout = allTitles(dataJson().tree.nodes);
  check("flyout divider saved with a unique number",
    titlesAfterFlyout.filter((t) => t === st.title).length === 1, st.title);

  // ---- item 1: ButtonBoard add path ----
  await page.goto(`${BASE}/buttonboard`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  await page.evaluate(() => document.querySelector(".bb-section-add")?.click());
  check("add path ButtonBoard: section Add opens the form", await waitForm());
  await setKind("divider");
  st = await formState();
  check("ButtonBoard add prefills grey DIVIDERnn",
    /^DIVIDER\d+$/.test(st.title) && st.titleGrey, JSON.stringify(st));
  await saveForm();
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  const bbRows = await page.evaluate(() =>
    [...document.querySelectorAll(".bb-divider-row")].map((r) =>
      r.querySelector(".sep-label")?.textContent ?? null));
  check("ButtonBoard: plain divider rows have no label, Board Section does",
    bbRows.includes(null) && bbRows.includes("Board Section"), JSON.stringify(bbRows));

  // ---- item 1: Manage add path ----
  await page.goto(`${BASE}/admin/tree`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("add path Manage: add button opens the form",
    await clickHx("/admin/nodes/new") && await waitForm());
  await setKind("divider");
  st = await formState();
  check("Manage add prefills grey DIVIDERnn",
    /^DIVIDER\d+$/.test(st.title) && st.titleGrey, JSON.stringify(st));
  await saveForm();

  // ---- item 1: My Bookmarks add path (list-scoped numbering) ----
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  check("add path My Bookmarks: + opens the form",
    await clickHx("/bookmarks/new") && await waitForm());
  await setKind("divider");
  st = await formState();
  check("My Bookmarks numbering is list-scoped (DIVIDER02; list max was 01)",
    st.title === "DIVIDER02" && st.titleGrey, JSON.stringify(st));
  await saveForm();
  check("My Bookmarks divider saved",
    allTitles(dataJson().admin_bookmarks.lists[0].nodes).includes("DIVIDER02"));

  // ---- item 1: top-nav add path ----
  await page.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(700);
  const topClicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll(".topbar button[hx-get], .topnav-root button[hx-get]")]
      .find((x) => (x.getAttribute("hx-get") ?? "").startsWith("/admin/nodes/new"));
    b?.click();
    return !!b;
  });
  check("add path top-nav: + opens the form", topClicked && await waitForm());
  await setKind("divider");
  st = await formState();
  check("top-nav add prefills grey DIVIDERnn",
    /^DIVIDER\d+$/.test(st.title) && st.titleGrey, JSON.stringify(st));
  await closeModal();
  await page.evaluate(() => document.querySelector("#nav-toggle")?.click());
  await sleep(600);

  // ---- item 1: editing an existing DIVIDERnn shows grey ----
  await page.evaluate(() => window.EUEditNode?.("div1"));
  check("edit DIVIDER01 opens", await waitForm());
  st = await formState();
  check("existing DIVIDER01 title is grey with hint, edit-kind stamped",
    st.title === "DIVIDER01" && st.titleGrey && st.hintHidden === false
      && st.editKind === "divider",
    JSON.stringify(st));
  await closeModal();

  // ---- item 1: clone gets a fresh number; clone form suggests it ----
  const cloneForm = await page.evaluate(async () => {
    const r = await fetch("/admin/nodes/div1/clone");
    return r.text();
  });
  check("clone form suggests a fresh grey DIVIDERnn, not (copy)",
    /value="DIVIDER\d+"/.test(cloneForm) && cloneForm.includes("divider-placeholder")
      && !cloneForm.includes("DIVIDER01 (copy)"),
    cloneForm.slice(0, 200));
  await page.evaluate(async () => {
    await fetch("/admin/nodes/div1/clone", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({}),
    });
  });
  await sleep(400);
  const divTitles = allTitles(dataJson().tree.nodes).filter((t) => /^DIVIDER\d+$/.test(t));
  check("cloned divider renumbered fresh (no duplicate DIVIDERnn in tree)",
    new Set(divTitles).size === divTitles.length && divTitles.length >= 5,
    JSON.stringify(divTitles));

  // ---- item 1: server renumbers a colliding placeholder ----
  const before = allTitles(dataJson().tree.nodes).filter((t) => /^DIVIDER\d+$/.test(t)).length;
  await page.evaluate(async () => {
    await fetch("/admin/nodes", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ kind: "divider", title: "DIVIDER01", in_navbar: "on", in_cards: "on" }),
    });
  });
  await sleep(400);
  const afterTitles = allTitles(dataJson().tree.nodes).filter((t) => /^DIVIDER\d+$/.test(t));
  check("stale-form DIVIDER01 save renumbered, still unique",
    afterTitles.length === before + 1 && new Set(afterTitles).size === afterTitles.length,
    JSON.stringify(afterTitles));

  // ---- item 1: search never finds dividers ----
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  await page.evaluate(() => { const i = document.querySelector("#q"); i.focus(); i.select(); });
  await page.keyboard.type("DIVIDER");
  await sleep(500);
  const searchRows = await page.evaluate(() =>
    [...document.querySelectorAll("#results .res .res-t")].map((e) => e.textContent));
  check("search excludes divider names", !searchRows.some((t) => /DIVIDER/.test(t)),
    JSON.stringify(searchRows));
  await page.keyboard.press("Escape");

  // ---- item 1: grey in both themes ----
  for (const theme of ["light", "dark"]) {
    await page.evaluate((t) => localStorage.setItem("eu_theme", t), theme);
    await page.reload({ waitUntil: "domcontentloaded" });
    await sleep(600);
    await page.evaluate(() => window.EUEditNode?.("div1"));
    await waitForm();
    st = await formState();
    check(`grey placeholder differs from normal text in ${theme} theme`,
      st.titleGrey && st.titleColor !== st.urlColor, JSON.stringify(st));
    await closeModal();
  }
  await page.evaluate(() => localStorage.removeItem("eu_theme"));
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);

  // ---- item 2 helpers ----
  async function apiCreate(fields) {
    return page.evaluate(async (f) => {
      const r = await fetch("/admin/nodes", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(f),
      });
      return r.headers.get("x-eu-node-id");
    }, { in_navbar: "on", in_cards: "on", new_window: "on", ...fields });
  }
  async function openEdit(id) {
    await page.evaluate((i) => window.EUEditNode?.(i), id);
    return waitForm();
  }
  async function setTitle(title) {
    await page.evaluate((t) => {
      const input = document.querySelector('#modal form[data-node-form] input[name="title"]');
      input.focus(); input.select();
      document.execCommand("selectAll", false, null);
      input.value = t;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, title);
  }
  async function setUrl(url) {
    await page.evaluate((u) => {
      const input = document.querySelector('#modal form[data-node-form] input[name="url"]');
      input.disabled = false;
      input.value = u;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, url);
  }

  // Folder -> URL: warning, Cancel keeps edits, Confirm saves, children kept.
  const folderId = await apiCreate({ kind: "folder", title: "Conv Folder" });
  await apiCreate({ kind: "link", title: "Conv Kid 1", url: "https://example.invalid/k1", parent: folderId });
  await apiCreate({ kind: "link", title: "Conv Kid 2", url: "https://example.invalid/k2", parent: folderId });
  await openEdit(folderId);
  st = await formState();
  check("edit stamps original kind folder + child count 2",
    st.editKind === "folder" && st.childCount === "2", JSON.stringify(st));
  await setTitle("Conv Folder Renamed");
  await setKind("link");
  await setUrl("https://example.invalid/conv");
  await saveForm();
  let c = await confirmState();
  check("Folder->URL Save warns: title names from/to, bullets name children",
    c.open && /Folder/.test(c.title) && /URL/.test(c.title)
      && c.message.includes("Conv Folder Renamed")
      && /2 child/.test(c.message) && /submenu/.test(c.message),
    JSON.stringify(c));
  check("warning buttons are Change type and save / Keep editing",
    c.ok === "Change type and save" && c.cancel === "Keep editing", JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-cancel")?.click());
  await sleep(500);
  st = await formState();
  check("Cancel returns to edit modal with edits intact, nothing saved",
    st && st.title === "Conv Folder Renamed" && st.kind === "link"
      && treeNode(folderId)?.title === "Conv Folder" && !treeNode(folderId)?.url,
    JSON.stringify(st));
  await saveForm();
  c = await confirmState();
  check("saving again warns again", c.open, JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  const convFolder = treeNode(folderId);
  check("Confirm saves Folder->URL; children kept stored",
    convFolder?.url === "https://example.invalid/conv"
      && convFolder?.children?.length === 2,
    JSON.stringify(convFolder));
  // Undo restores the folder.
  const undoClicked = await page.evaluate(() => {
    // Newest toast is last in the stack; older Undo buttons
    // from earlier saves may still be in the DOM.
    const bs = [...document.querySelectorAll("button")].filter((x) => x.textContent.trim() === "Undo");
    const b = bs[bs.length - 1];
    if (b) { b.click(); return true; }
    return false;
  });
  await sleep(500);
  c = await confirmState();
  if (c.open) await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  for (let i = 0; i < 30 && treeNode(folderId)?.url; i++) await sleep(300);
  check("Undo toast restores the pre-conversion folder",
    undoClicked && treeNode(folderId)?.title === "Conv Folder"
      && !treeNode(folderId)?.url && treeNode(folderId)?.children?.length === 2,
    JSON.stringify(treeNode(folderId)));

  // URL -> Folder: URL removal named.
  const linkId = await apiCreate({ kind: "link", title: "Conv Link", url: "https://example.invalid/cl" });
  await openEdit(linkId);
  await setKind("folder");
  await saveForm();
  c = await confirmState();
  check("URL->Folder warns and names the removed URL",
    c.open && c.message.includes("https://example.invalid/cl"), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  check("URL->Folder saved, URL gone",
    treeNode(linkId)?.kind === "link" && !treeNode(linkId)?.url,
    JSON.stringify(treeNode(linkId)));

  // Folder -> Divider (label kept) and Divider -> Folder.
  await openEdit(linkId); // now a folder
  await setKind("divider");
  await saveForm();
  c = await confirmState();
  check("Folder->Divider warns, labelled line named",
    c.open && /labeled “Conv Link”/.test(c.message), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  check("Folder->Divider saved as labelled divider",
    treeNode(linkId)?.kind === "divider" && treeNode(linkId)?.title === "Conv Link");
  await openEdit(linkId);
  await setKind("folder");
  await saveForm();
  c = await confirmState();
  check("Divider->Folder warns (stops being a separator)",
    c.open && /stop being a separator/.test(c.message), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  check("Divider->Folder saved", treeNode(linkId)?.kind === "link" && !treeNode(linkId)?.url);

  // URL -> Divider and Divider -> URL.
  const link2 = await apiCreate({ kind: "link", title: "Conv Link 2", url: "https://example.invalid/cl2" });
  await openEdit(link2);
  await setKind("divider");
  await saveForm();
  c = await confirmState();
  check("URL->Divider warns, URL removal named",
    c.open && c.message.includes("https://example.invalid/cl2"), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  check("URL->Divider saved, URL gone",
    treeNode(link2)?.kind === "divider" && !treeNode(link2)?.url);
  await openEdit(link2);
  await setKind("link");
  await setUrl("https://example.invalid/cl2-back");
  await saveForm();
  c = await confirmState();
  check("Divider->URL warns", c.open && /Divider/.test(c.title) && /URL/.test(c.title),
    JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  check("Divider->URL saved with the typed URL",
    treeNode(link2)?.kind === "link" && treeNode(link2)?.url === "https://example.invalid/cl2-back");

  // Folder -> JavaScript and JavaScript -> URL.
  const folder2 = await apiCreate({ kind: "folder", title: "Conv Folder 2" });
  await openEdit(folder2);
  await setKind("js");
  await saveForm();
  c = await confirmState();
  check("Folder->JavaScript warns (modal code, empty-code note)",
    c.open && /JavaScript/.test(c.title) && /empty modal/.test(c.message), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  check("Folder->JavaScript saved", treeNode(folder2)?.kind === "js");
  await openEdit("jsitem");
  await setKind("link");
  await setUrl("https://example.invalid/js-back");
  await saveForm();
  c = await confirmState();
  check("JavaScript->URL warns, code-kept-inactive named",
    c.open && /code stays stored/.test(c.message), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  const jsBack = treeNode("jsitem");
  check("JavaScript->URL saved; code still stored",
    jsBack?.kind === "link" && jsBack?.url === "https://example.invalid/js-back"
      && (jsBack?.html ?? "").includes("hi"),
    JSON.stringify(jsBack));

  // No warning when the type is unchanged.
  await openEdit("plainlink");
  await setTitle("Plain Link Renamed");
  await saveForm();
  check("unchanged type: no warning, save lands",
    !(await confirmState()).open && treeNode("plainlink")?.title === "Plain Link Renamed");

  // My Bookmarks Folder -> URL: warns, children kept (v0.0.72 alignment).
  await page.reload({ waitUntil: "domcontentloaded" });
  await sleep(600);
  await page.evaluate(() =>
    document.querySelector('li[data-id="myfolder"] .nav-edit')?.click());
  check("My Bookmarks edit opens", await waitForm());
  st = await formState();
  check("My Bookmarks edit stamps folder + 1 child",
    st.editKind === "folder" && st.childCount === "1", JSON.stringify(st));
  await setKind("link");
  await setUrl("https://example.invalid/myfolder");
  await saveForm();
  c = await confirmState();
  check("My Bookmarks Folder->URL warns", c.open && /Folder/.test(c.title), JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-ok")?.click());
  await sleep(900);
  const myFolder = myNode("myfolder");
  check("My Bookmarks children kept after Folder->URL",
    myFolder?.url === "https://example.invalid/myfolder" && myFolder?.children?.length === 1,
    JSON.stringify(myFolder));

  // Links page pencil: same warning gate.
  await page.goto(`${BASE}/links`, { waitUntil: "domcontentloaded" });
  await sleep(600);
  const linksClicked = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button[hx-get]")]
      .find((x) => (x.getAttribute("hx-get") ?? "").includes("/admin/nodes/plainlink/edit"));
    b?.click();
    return !!b;
  });
  check("Links pencil opens the editor", linksClicked && await waitForm());
  await setKind("divider");
  await saveForm();
  c = await confirmState();
  check("Links URL->Divider warns", c.open, JSON.stringify(c));
  await page.evaluate(() => document.querySelector("#confirm-cancel")?.click());
  await sleep(500);
  check("Links Cancel keeps the item a URL",
    treeNode("plainlink")?.kind === "link" && !!treeNode("plainlink")?.url);
  await closeModal();
} catch (err) {
  failed++;
  console.log(`FAIL harness error — ${err?.stack ?? err}`);
} finally {
  if (browser) await browser.close().catch(() => {});
  proc.kill();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
