
// admindash4 v0.0.50 (item 1) — the RemoteShell saved-command
// list as a real library surface, driven through the REAL UI in
// headless Chromium (admin login):
//   A. The section is renamed "Previously saved commands and
//      scripts", says it can be opened or skipped, and has the
//      live filter input.
//   B. Three commands saved through the dialog land newest-first
//      (stored array order IS display order) as slim cards with
//      grip + Load/Run/Edit/Clone/Delete and the saved stamp.
//   C. Edit opens the FULL record (label, text, target,
//      username, password, tags), saves in place (no move, no
//      saved_at restamp), and Load restores the edited fields.
//   D. Clone opens the dialog with "<label> (copy)" selected,
//      lands directly below the original with a fresh id, and
//      its Undo removes only the copy.
//   E. A REAL-MOUSE grip drag reorders: drop line while
//      dragging, EUConfirm naming the move, new order in the
//      data file + DOM + after reload, a plain-language History
//      description, and Undo restores the old order.
//   F. The text filter narrows by script text and by target,
//      shows the no-matches line, and clearing restores all.
//   G. Delete asks the shared EUConfirm modal naming the item;
//      Undo brings it back in its old slot.
//   H. Backup -> reorder -> Restore folder round-trips the
//      order and every field.
//
// Run: node frontend/tests/v050-remoteshell-saved-list.test.mjs
import puppeteer from "puppeteer";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, copyFileSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const DATA = mkdtempSync(join(tmpdir(), "ad4-v050rs-"));
const PORT = 10000 + Math.floor(Math.random() * 900);
const BASE = `http://127.0.0.1:${PORT}`;

// Renamed server copy — see board-drag-multi.test.mjs.
const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-harness-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(join(ROOT, "backend/target/debug/admindash4"), SERVER_BIN);

const REAL_CHROME = join(
  homedir(),
  ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome",
);
const launchOpts = existsSync(REAL_CHROME)
  ? { headless: true, pipe: true, executablePath: REAL_CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] }
  : { headless: true, pipe: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };

const server = spawn(SERVER_BIN, [], {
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

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (cond) passed++; else failed++;
}
const readData = () => JSON.parse(readFileSync(join(DATA, "admindash4.json"), "utf8"));
const dataCmds = () => readData().remoteshell.saved_commands;
const byLabel = (label) => dataCmds().find((c) => c.label === label);

let browser;
try {
  await waitForServer();
  browser = await puppeteer.launch(launchOpts);
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000 });
  // v0.0.56 (item 4): the RemoteShell steps page now guards
  // navigation with a native beforeunload prompt when the run
  // form is dirty — and this suite Loads commands into the run
  // form, then reloads the page with gotoRs(). Accept the
  // native prompt so the reload proceeds (the snapshot restores
  // the loaded command afterwards, as designed).
  page.on("dialog", async (d) => { await d.accept(); });
  const ev = (fn, ...args) => page.evaluate(fn, ...args);

  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.type('input[name="username"]', "admin");
  await page.type('input[name="password"]', "admin");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.keyboard.press("Enter")]);

  const gotoRs = async () => {
    await page.goto(`${BASE}/remoteshell`, { waitUntil: "domcontentloaded" });
    await sleep(900);
    await ev(() => { const d = document.getElementById("rs-details-commands"); if (d) d.open = true; });
    await sleep(250);
  };
  const cards = () => ev(() => Array.from(document.querySelectorAll("#rs-cmd-list .rs-cmd-card")).map((c) => ({
    id: c.dataset.rsCmdId ?? "",
    label: c.querySelector(".rs-cmd-main strong")?.textContent ?? "",
    hidden: c.hidden,
    text: c.textContent ?? "",
    hasGrip: !!c.querySelector("[data-rs-cmd-grip]"),
    hasClone: !!c.querySelector("[data-rs-clone-cmd]"),
    hasEdit: !!c.querySelector("[data-rs-edit-cmd]"),
    hasDelete: !!c.querySelector("[data-rs-delete-cmd]"),
  })));
  const createdOrder = async () => (await cards()).map((c) => c.label).filter((l) => l.startsWith("v050 "));
  const waitConfirm = () => page.waitForFunction(() => document.getElementById("confirm-modal")?.open === true, { timeout: 8000 });
  const confirmText = () => ev(() => ({
    title: document.getElementById("confirm-title")?.textContent ?? "",
    message: document.getElementById("confirm-message")?.textContent ?? "",
  }));
  const confirmOkAndReload = async () => {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
      page.click("#confirm-ok"),
    ]);
    await sleep(900);
    await ev(() => { const d = document.getElementById("rs-details-commands"); if (d) d.open = true; });
    await sleep(200);
  };
  const waitUndoToast = (label = "") => page.waitForFunction((want) => {
    const toasts = Array.from(document.querySelectorAll(".toast.undo"));
    return want
      ? toasts.some((t) => (t.textContent ?? "").includes(want) && t.querySelector(".undo-btn"))
      : toasts.some((t) => t.querySelector(".undo-btn"));
  }, { timeout: 10000 }, label);
  const clickUndo = async (label = "") => {
    // Several pending undos can be stacked after a reload (one
    // per recent mutation); click the toast NAMING this flow's
    // item, never just the first button in the stack.
    await waitUndoToast(label);
    const clicked = await ev((want) => {
      const toasts = Array.from(document.querySelectorAll(".toast.undo"));
      // The stack is chronological: an item can have an older
      // create toast AND this flow's newer toast. The LAST
      // match is this flow's.
      const matches = want
        ? toasts.filter((t) => (t.textContent ?? "").includes(want) && t.querySelector(".undo-btn"))
        : toasts.filter((t) => t.querySelector(".undo-btn"));
      const toast = matches[matches.length - 1];
      toast?.querySelector(".undo-btn")?.click();
      return !!toast;
    }, label);
    if (!clicked) throw new Error(`undo toast not found for ${label || "(any)"}`);
    await waitConfirm();
    await confirmOkAndReload();
  };
  const dialogState = () => ev(() => ({
    open: document.getElementById("rs-cmd-dialog")?.open ?? false,
    id: document.getElementById("rs-cmd-id")?.value ?? "",
    cloneId: document.getElementById("rs-cmd-clone-id")?.value ?? "",
    label: document.getElementById("rs-cmd-label")?.value ?? "",
    selStart: document.getElementById("rs-cmd-label")?.selectionStart ?? -1,
    selEnd: document.getElementById("rs-cmd-label")?.selectionEnd ?? -1,
    active: document.activeElement?.id ?? "",
    target: document.getElementById("rs-cmd-target")?.value ?? "",
    username: document.getElementById("rs-cmd-username")?.value ?? "",
    password: document.getElementById("rs-cmd-password")?.value ?? "",
    text: document.getElementById("rs-cmd-text")?.value ?? "",
    tags: document.getElementById("rs-cmd-tags")?.value ?? "",
    method: document.getElementById("rs-cmd-method")?.value ?? "",
    isScript: document.getElementById("rs-cmd-is-script")?.checked ?? null,
  }));
  const setField = async (selector, value) => {
    await page.click(selector, { clickCount: 3 }).catch(() => {});
    await page.keyboard.down("Control");
    await page.keyboard.press("KeyA");
    await page.keyboard.up("Control");
    await page.keyboard.press("Backspace");
    if (value) await page.type(selector, value);
  };
  const saveDialog = async () => {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => null),
      page.click('#rs-cmd-form button[type="submit"]'),
    ]);
    await sleep(900);
    await ev(() => { const d = document.getElementById("rs-details-commands"); if (d) d.open = true; });
    await sleep(200);
  };

  // ---------- A. renamed section + filter ----------
  await gotoRs();
  const section = await ev(() => ({
    summary: document.querySelector("#rs-details-commands > summary")?.textContent ?? "",
    heading: document.querySelector("#rs-details-commands h2")?.textContent ?? "",
    filter: !!document.getElementById("rs-cmd-filter"),
    placeholder: document.getElementById("rs-cmd-filter")?.getAttribute("placeholder") ?? "",
    nomatchHidden: document.getElementById("rs-cmd-nomatch")?.hidden ?? null,
  }));
  check("A1 section summary renamed to 'Previously saved commands and scripts'", section.summary.startsWith("Previously saved commands and scripts"), section.summary);
  check("A2 summary tells the user they may just start typing below", section.summary.includes("click to open, or just start typing below"), section.summary);
  check("A3 panel heading matches the new name", section.heading === "Previously saved commands and scripts", section.heading);
  check("A4 live filter input present with its placeholder", section.filter && section.placeholder === "Filter saved commands…", section.placeholder);
  check("A5 no-matches line starts hidden", section.nomatchHidden === true);

  // ---------- B. save three through the dialog ----------
  const mk = async ({ label, command, target, username, password, tags }) => {
    await page.click("#rs-add-cmd-btn");
    await page.waitForFunction(() => document.getElementById("rs-cmd-dialog")?.open === true, { timeout: 8000 });
    await sleep(250);
    // The Add flow pre-fills + selects a generated label; typing
    // replaces the selection, like a user overtyping it.
    await page.keyboard.type(label);
    await setField("#rs-cmd-text", command);
    await setField("#rs-cmd-target", target);
    await setField("#rs-cmd-username", username);
    await setField("#rs-cmd-password", password);
    await setField("#rs-cmd-tags", tags);
    await page.select("#rs-cmd-method", "bash").catch(() => {});
    await ev(() => { const cb = document.getElementById("rs-cmd-is-script"); if (cb && !cb.checked) cb.click(); });
    await saveDialog();
  };
  await mk({ label: "v050 alpha", command: "echo alpha-unique-token\nuptime", target: "alpha.lan", username: "alphauser", password: "alphapass", tags: "#v050alpha #ops" });
  await mk({ label: "v050 bravo", command: "echo bravo-script-token", target: "bravo.lan", username: "bravouser", password: "bravopass", tags: "#v050bravo #ops" });
  await mk({ label: "v050 charlie", command: "echo charlie-script-token", target: "charlie.lan", username: "charlieuser", password: "charliepass", tags: "#v050charlie #ops" });

  let order = await createdOrder();
  check("B1 new saves insert at the top (newest first)", JSON.stringify(order) === JSON.stringify(["v050 charlie", "v050 bravo", "v050 alpha"]), order.join(" | "));
  check("B2 stored array order is the display order", JSON.stringify(dataCmds().slice(0, 3).map((c) => c.label)) === JSON.stringify(["v050 charlie", "v050 bravo", "v050 alpha"]), dataCmds().slice(0, 3).map((c) => c.label).join(" | "));
  const bravo = byLabel("v050 bravo");
  check("B3 saved record carries target/username/password/tags", !!bravo && bravo.target === "bravo.lan" && bravo.username === "bravouser" && bravo.password === "bravopass" && bravo.tags.includes("v050bravo"), JSON.stringify(bravo && { t: bravo.target, u: bravo.username, tags: bravo.tags }));
  const cardList = await cards();
  const bravoCard = cardList.find((c) => c.label === "v050 bravo");
  check("B4 slim card has grip + Edit + Clone + Delete", !!bravoCard && bravoCard.hasGrip && bravoCard.hasEdit && bravoCard.hasClone && bravoCard.hasDelete, JSON.stringify(bravoCard));
  check("B5 card meta shows target + saved stamp + tags", !!bravoCard && bravoCard.text.includes("Target: bravo.lan") && bravoCard.text.includes(bravo.saved_at) && bravoCard.text.includes("#v050bravo"), bravoCard?.text.slice(0, 160));

  // ---------- C. full-record edit ----------
  const bravoSavedAt = bravo.saved_at;
  await page.click(`[data-rs-edit-cmd="${bravo.id}"]`);
  await page.waitForFunction(() => document.getElementById("rs-cmd-dialog")?.open === true, { timeout: 8000 });
  await sleep(250);
  let ds = await dialogState();
  check("C1 Edit opens the full record (connection fields visible)", ds.id === bravo.id && ds.cloneId === "" && ds.target === "bravo.lan" && ds.username === "bravouser" && ds.password === "bravopass", JSON.stringify({ t: ds.target, u: ds.username, p: ds.password }));
  check("C2 Edit shows label/text/tags/method/script-mode", ds.label === "v050 bravo" && ds.text === "echo bravo-script-token" && ds.tags.includes("#v050bravo") && ds.method === "bash" && ds.isScript === true, JSON.stringify(ds));
  await setField("#rs-cmd-label", "v050 bravo edited");
  await setField("#rs-cmd-target", "bravo2.lan");
  await setField("#rs-cmd-password", "bravo-new-pass");
  await setField("#rs-cmd-text", "echo bravo-script-token\necho bravo-edited-line");
  await saveDialog();
  const bravoEdited = byLabel("v050 bravo edited");
  check("C3 edit saved label/target/password/text", !!bravoEdited && bravoEdited.target === "bravo2.lan" && bravoEdited.password === "bravo-new-pass" && bravoEdited.command.includes("bravo-edited-line"), JSON.stringify(bravoEdited && { t: bravoEdited.target, p: bravoEdited.password }));
  check("C4 edit neither moves the record nor restamps saved_at", !!bravoEdited && bravoEdited.id === bravo.id && bravoEdited.saved_at === bravoSavedAt && dataCmds()[1].id === bravo.id, `idx=${dataCmds().findIndex((c) => c.id === bravo.id)}`);
  await page.click(`[data-rs-load-cmd="${bravo.id}"]`);
  await sleep(600);
  const loaded = await ev(() => ({
    target: document.getElementById("rs-target")?.value ?? "",
    username: document.getElementById("rs-username")?.value ?? "",
    password: document.getElementById("rs-password")?.value ?? "",
    script: document.getElementById("rs-script-text")?.value ?? "",
  }));
  check("C5 Load restores the EDITED target/password/script", loaded.target === "bravo2.lan" && loaded.password === "bravo-new-pass" && loaded.script.includes("bravo-edited-line"), JSON.stringify(loaded));
  await gotoRs();

  // ---------- D. clone ----------
  await page.click(`[data-rs-clone-cmd="${bravo.id}"]`);
  await page.waitForFunction(() => document.getElementById("rs-cmd-dialog")?.open === true, { timeout: 8000 });
  await sleep(300);
  ds = await dialogState();
  check("D1 Clone prefills '<label> (copy)' fully selected", ds.label === "v050 bravo edited (copy)" && ds.selStart === 0 && ds.selEnd === ds.label.length && ds.active === "rs-cmd-label", JSON.stringify(ds));
  check("D2 Clone mode marks the original, not an edit", ds.cloneId === bravo.id && ds.id === "", JSON.stringify({ cloneId: ds.cloneId, id: ds.id }));
  await saveDialog();
  const copy = byLabel("v050 bravo edited (copy)");
  const origIdx = dataCmds().findIndex((c) => c.id === bravo.id);
  const copyIdx = dataCmds().findIndex((c) => c.id === copy?.id);
  check("D3 copy lands directly below the original", !!copy && copyIdx === origIdx + 1, `orig=${origIdx} copy=${copyIdx}`);
  check("D4 copy has a fresh id + fresh saved_at, same fields", !!copy && copy.id !== bravo.id && typeof copy.saved_at === "string" && copy.saved_at >= bravoSavedAt && copy.target === "bravo2.lan" && copy.password === "bravo-new-pass" && copy.command === bravoEdited.command, JSON.stringify(copy && { id: copy.id, at: copy.saved_at }));
  order = await createdOrder();
  check("D5 DOM shows the copy under the original", JSON.stringify(order) === JSON.stringify(["v050 charlie", "v050 bravo edited", "v050 bravo edited (copy)", "v050 alpha"]), order.join(" | "));
  await clickUndo("v050 bravo edited (copy)");
  check("D6 Undo removes only the copy", !byLabel("v050 bravo edited (copy)") && !!byLabel("v050 bravo edited"), dataCmds().map((c) => c.label).join(" | "));

  // ---------- E. real-mouse drag reorder ----------
  const alpha = byLabel("v050 alpha");
  const charlie = byLabel("v050 charlie");
  // Centre the target card: with the list scrolled to the very
  // top, the first card sits under the sticky bars and the
  // pointer's final position lands on chrome, not the card.
  await ev((dstId) => document.querySelector(`.rs-cmd-card[data-rs-cmd-id="${dstId}"]`)?.scrollIntoView({ block: "center" }), charlie.id);
  await sleep(300);
  const dragPts = await ev((srcId, dstId) => {
    const src = document.querySelector(`.rs-cmd-card[data-rs-cmd-id="${srcId}"]`);
    const dst = document.querySelector(`.rs-cmd-card[data-rs-cmd-id="${dstId}"]`);
    const grip = src?.querySelector("[data-rs-cmd-grip]");
    if (!src || !dst || !grip) return null;
    const g = grip.getBoundingClientRect();
    const d = dst.getBoundingClientRect();
    return { sx: g.left + g.width / 2, sy: g.top + g.height / 2, tx: d.left + 24, ty: d.top + 4 };
  }, alpha.id, charlie.id);
  check("E1 drag source grip + target card found", !!dragPts, JSON.stringify(dragPts));
  if (dragPts) {
    await page.mouse.move(dragPts.sx, dragPts.sy);
    await page.mouse.down();
    await sleep(150);
    for (let i = 1; i <= 20; i++) {
      await page.mouse.move(dragPts.sx + ((dragPts.tx - dragPts.sx) * i) / 20, dragPts.sy + ((dragPts.ty - dragPts.sy) * i) / 20);
      await sleep(40);
    }
    await sleep(350);
    const marks = await ev(() => ({
      before: document.querySelectorAll(".rs-cmd-card.rs-drop-before").length,
      after: document.querySelectorAll(".rs-cmd-card.rs-drop-after").length,
      dragging: document.querySelectorAll(".rs-cmd-card.dragging").length,
    }));
    check("E2 drop line shows above the target while dragging", marks.before === 1 && marks.dragging === 1, JSON.stringify(marks));
    await page.mouse.up();
    await waitConfirm();
    const ct = await confirmText();
    check("E3 drop asks EUConfirm naming the move", ct.title === "Move saved command?" && ct.message.includes("Move “v050 alpha” above “v050 charlie”?"), JSON.stringify(ct));
    await confirmOkAndReload();
    order = await createdOrder();
    check("E4 drag persists in DOM + data order", JSON.stringify(order) === JSON.stringify(["v050 alpha", "v050 charlie", "v050 bravo edited"]) && JSON.stringify(dataCmds().slice(0, 3).map((c) => c.label)) === JSON.stringify(["v050 alpha", "v050 charlie", "v050 bravo edited"]), order.join(" | "));
    await gotoRs();
    order = await createdOrder();
    check("E5 dragged order survives a fresh page load", JSON.stringify(order) === JSON.stringify(["v050 alpha", "v050 charlie", "v050 bravo edited"]), order.join(" | "));
    await page.goto(`${BASE}/admin/history`, { waitUntil: "domcontentloaded" });
    await sleep(700);
    const histText = await ev(() => document.body.textContent ?? "");
    check("E6 History describes the drag in plain language", histText.includes("Moved the RemoteShell command “v050 alpha” above “v050 charlie”."), histText.slice(0, 200));
    await gotoRs();
    // The drag's undo toast rides the reload; if the History
    // trip dropped it, re-drag back is overkill — the toast is
    // re-shown from the pending-undo store on the RS page.
    await clickUndo("v050 alpha");
    order = await createdOrder();
    check("E7 Undo restores the pre-drag order", JSON.stringify(order) === JSON.stringify(["v050 charlie", "v050 bravo edited", "v050 alpha"]), order.join(" | "));
  }

  // ---------- F. live filter ----------
  await gotoRs();
  const visibleLabels = async () => (await cards()).filter((c) => !c.hidden).map((c) => c.label);
  await page.click("#rs-cmd-filter");
  await page.type("#rs-cmd-filter", "alpha-unique");
  await sleep(300);
  let vis = await visibleLabels();
  check("F1 filter matches script text", vis.includes("v050 alpha") && !vis.includes("v050 bravo edited") && !vis.includes("v050 charlie"), vis.join(" | "));
  await setField("#rs-cmd-filter", "bravo2.lan");
  await sleep(300);
  vis = await visibleLabels();
  check("F2 filter matches the typed target", vis.includes("v050 bravo edited") && !vis.includes("v050 alpha") && !vis.includes("v050 charlie"), vis.join(" | "));
  await setField("#rs-cmd-filter", "zzzz-no-match-v050");
  await sleep(300);
  const noMatch = await ev(() => ({
    visible: Array.from(document.querySelectorAll("#rs-cmd-list .rs-cmd-card")).filter((c) => !c.hidden).length,
    nomatchHidden: document.getElementById("rs-cmd-nomatch")?.hidden ?? null,
    nomatchText: document.getElementById("rs-cmd-nomatch")?.textContent ?? "",
  }));
  check("F3 no matches -> friendly line, zero cards", noMatch.visible === 0 && noMatch.nomatchHidden === false && noMatch.nomatchText.includes("No saved commands match"), JSON.stringify(noMatch));
  await setField("#rs-cmd-filter", "");
  await sleep(300);
  vis = await visibleLabels();
  check("F4 clearing the filter restores every card", ["v050 alpha", "v050 bravo edited", "v050 charlie"].every((l) => vis.includes(l)) && (await ev(() => document.getElementById("rs-cmd-nomatch")?.hidden)) === true, vis.join(" | "));

  // ---------- G. delete + undo ----------
  const charlieNow = byLabel("v050 charlie");
  const charlieIdx = dataCmds().findIndex((c) => c.id === charlieNow.id);
  await page.click(`[data-rs-delete-cmd="${charlieNow.id}"]`);
  await waitConfirm();
  const dct = await confirmText();
  check("G1 Delete asks the shared modal naming the item", dct.title === "Delete saved command?" && dct.message.includes("v050 charlie"), JSON.stringify(dct));
  await confirmOkAndReload();
  check("G2 delete removes the record", !byLabel("v050 charlie"), dataCmds().map((c) => c.label).join(" | "));
  await clickUndo("v050 charlie");
  const charlieBack = byLabel("v050 charlie");
  check("G3 Undo restores it in its old slot with its fields", !!charlieBack && charlieBack.id === charlieNow.id && dataCmds().findIndex((c) => c.id === charlieBack.id) === charlieIdx && charlieBack.password === "charliepass", `idx=${dataCmds().findIndex((c) => c.id === charlieBack?.id)} want=${charlieIdx}`);

  // ---------- H. backup -> reorder -> restore ----------
  const backupName = await ev(async () => {
    const r = await fetch("/admin/backups/now", { method: "POST", headers: { "X-Requested-With": "fetch" } });
    const j = await r.json().catch(() => ({}));
    return j.name ?? "";
  });
  check("H1 Backup now returns a snapshot name", typeof backupName === "string" && backupName.length > 0, backupName);
  const orderAtBackup = dataCmds().map((c) => c.id);
  const fieldsAtBackup = JSON.stringify(dataCmds());
  const reorderStatus = await ev(async (ids) => {
    const r = await fetch("/api/remoteshell/commands/reorder", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, moved_id: ids[ids.length - 1] }),
    });
    return r.status;
  }, [...orderAtBackup.slice(1), orderAtBackup[0]]);
  check("H2 post-backup reorder accepted", reorderStatus >= 200 && reorderStatus < 300, `HTTP ${reorderStatus}`);
  check("H3 order really changed after the backup", JSON.stringify(dataCmds().map((c) => c.id)) !== JSON.stringify(orderAtBackup));
  const restoreStatus = await ev(async (name) => {
    const fd = new URLSearchParams();
    fd.set("name", name);
    const r = await fetch("/admin/history/restore-backup", { method: "POST", body: fd });
    return r.status;
  }, backupName);
  await sleep(400);
  check("H4 Restore folder accepted", restoreStatus >= 200 && restoreStatus < 400, `HTTP ${restoreStatus}`);
  check("H5 restore brings back the backup-time order + every field", JSON.stringify(dataCmds()) === fieldsAtBackup, dataCmds().map((c) => c.label).join(" | "));
  await gotoRs();
  order = await createdOrder();
  check("H6 restored order renders on the page", JSON.stringify(order) === JSON.stringify(["v050 charlie", "v050 bravo edited", "v050 alpha"]), order.join(" | "));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  rmSync(DATA, { recursive: true, force: true });
  rmSync(BIN_DIR, { recursive: true, force: true });
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);


