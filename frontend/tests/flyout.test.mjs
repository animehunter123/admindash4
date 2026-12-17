

// Headless test for the flyout positioning decision (v0.0.3 §2).
//
// No jsdom, no browser: the test reads the REAL decision out of
// frontend/src/app.ts — the `const downward = ...` expression inside
// openFlyout — and evaluates it against tiny fake rows/panels, so a
// regression in the source fails this test instead of silently
// shipping a nested flyout that drops downward.
//
// Run from the repo root (no build needed, it reads the source):
//   node frontend/tests/flyout.test.mjs
//
// The bug (v0.0.2): openFlyout marked a flyout `data-downward` when
// its home row was in the top navbar OR when ANY ancestor panel
// already dropped downward. So in TOP mode a NESTED flyout
// (System Bookmarks > Virtualization > Proxmox > node01/node02)
// inherited `data-downward` from its parent and dropped DOWNWARD
// instead of rightward, and node01/node02 landed top-left.
// The rule after the fix: ONLY the root dropdown (home row in the
// top navbar) drops downward; EVERY nested submenu opens RIGHTWARD
// from its own row in BOTH modes.
//
// What it proves:
//   1. Root dropdown in TOP mode -> downward (true).
//   2. Nested submenu in TOP mode -> NOT downward (false).
//      This is the case that FAILED before the fix.
//   3. Nested submenu in LEFT mode -> NOT downward (false).
//   4. Root row in LEFT mode (sidebar) -> NOT downward (false).
//   5. positionFlyout positions from the row's own rect only:
//      its source contains row.getBoundingClientRect() and no
//      closest(".tree-flyout") rect read (the v3.4 (8,8) bug: a
//      flyout positioned from a hidden parent panel's rect — all
//      zeros — lands at top-left).
//   6. Geometry simulation: a nested flyout in TOP mode sits
//      RIGHT of its row (left = row.right + 8, top = row.top),
//      clamped/flipped left only when there is no room on the right.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC = readFileSync(join(ROOT, "..", "src", "app.ts"), "utf8");

let pass = 0;
let fail = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — got ${JSON.stringify(actual)}, want ${JSON.stringify(expected)}`);
}

// ---- extract the real `downward` decision from app.ts ----------
// openFlyout contains: const downward = !!row.closest(".topnav")
//   || [...ancestorFlyouts(node)].some((f) => f.dataset.downward === "1");
// (before the fix) — or just the .topnav test (after the fix).
const m = SRC.match(/const downward =([\s\S]*?);\n/);
if (!m) {
  console.log("FAIL  could not find `const downward = ...` in app.ts — the decision moved; update this harness");
  fail++;
} else {
  console.log(`decision extracted from app.ts: const downward =${m[1].trim()}`);
}
const decide = m
  ? new Function("row", "ancestorFlyouts", "node", `return (${m[1].trim()});`)
  : null;

// ---- tiny fakes -------------------------------------------------
// row.closest(".topnav") is truthy only for a row that lives in the
// top navbar. ancestorFlyouts(node) returns the open panels the row
// sits inside (each with a dataset.downward marker when it dropped).
function fakeRow(inTopnav) {
  return { closest: (sel) => (sel === ".topnav" && inTopnav ? {} : null) };
}
function fakePanel(downward) {
  return { dataset: downward ? { downward: "1" } : {} };
}

if (decide) {
  // 1. Root dropdown, TOP mode: home row is in .topnav -> downward.
  check(
    "root dropdown in TOP mode drops downward",
    decide(fakeRow(true), () => new Set(), {}),
    true,
  );
  // 2. Nested submenu, TOP mode: its row is inside the parent
  //    flyout panel (not .topnav), and that parent dropped downward.
  //    It must still open RIGHTWARD.
  check(
    "nested submenu in TOP mode opens rightward (not downward)",
    decide(fakeRow(false), () => new Set([fakePanel(true)]), {}),
    false,
  );
  // 3. Nested submenu, LEFT mode: no downward ancestor at all.
  check(
    "nested submenu in LEFT mode opens rightward",
    decide(fakeRow(false), () => new Set([fakePanel(false)]), {}),
    false,
  );
  // 4. Root row in LEFT mode (sidebar): not in .topnav -> rightward.
  check(
    "sidebar root row in LEFT mode opens rightward",
    decide(fakeRow(false), () => new Set(), {}),
    false,
  );
}

// ---- positionFlyout reads ONLY the row's own rect ---------------
const posFn = SRC.match(/function positionFlyout[\s\S]*?\n\}/);
if (!posFn) {
  console.log("FAIL  could not find function positionFlyout in app.ts");
  fail++;
} else {
  const body = posFn[0];
  check(
    "positionFlyout measures the row's own rect",
    body.includes("row.getBoundingClientRect()"),
    true,
  );
  check(
    "positionFlyout never reads a parent panel's rect",
    body.includes('closest(".tree-flyout")'),
    false,
  );
}

// ---- geometry simulation (rightward + flip) ---------------------
// Mirrors positionFlyout's branches: downward -> below the row;
// otherwise right of the row, flipped left when there is no room.
function place({ downward, row, panel, vw, vh }) {
  const GAP = 8;
  let left = downward ? row.left : row.right + GAP;
  let top = downward ? row.bottom + GAP : row.top;
  if (top + panel.h > vh - GAP) top = Math.max(GAP, vh - panel.h - GAP);
  if (left + panel.w > vw - GAP) {
    if (downward) left = Math.max(GAP, row.right - panel.w);
    else {
      const flipped = row.left - panel.w - GAP;
      left = flipped >= GAP ? flipped : Math.max(GAP, vw - panel.w - GAP);
    }
  }
  if (left < GAP) left = GAP;
  if (top < GAP) top = GAP;
  return { left, top };
}
const row = { left: 220, right: 300, top: 100, bottom: 130 };
const panel = { w: 260, h: 400 };
const at = place({ downward: false, row, panel, vw: 1280, vh: 800 });
check("nested flyout sits right of its row", at.left, 308);
check("nested flyout aligns with its row top", at.top, 100);
const cramped = place({
  downward: false,
  row: { left: 1000, right: 1200, top: 100, bottom: 130 },
  panel,
  vw: 1280,
  vh: 800,
});
check("no room on the right flips the flyout left", cramped.left, 732);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);








