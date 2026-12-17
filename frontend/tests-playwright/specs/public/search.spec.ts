

// Search (public project, anonymous + a logged-in check via a
// fresh admin context).
//
// The listbox must open on typing, ArrowDown/Up move the
// selection, Enter opens the row, and after coming back from a
// result the listbox is OPEN on the same selection with the query
// text fully selected (v0.0.27 §4 — re-reported, then fixed).
//
// NOTE: the search index is embedded in the home page, so nodes
// are seeded BEFORE the page loads. And no result can open in the
// same tab today (pages.rs never emits `w: 0`), so Enter always
// opens a new tab — the same-tab return is driven synthetically
// (location.assign + history Back), exactly like the node harness.
import { test, expect } from "../../fixtures";
import { seedNode, uid } from "../../fixtures";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Seeded per test (beforeEach runs in the same worker process as
// the test, so a module-level variable carries the tag).
let TAG = "";

async function typeQuery(
  page: import("@playwright/test").Page,
  q: string,
  opts: { expectVisible?: boolean } = {},
): Promise<void> {
  await page.click("#q");
  await page.evaluate(() => {
    const input = document.getElementById("q") as HTMLInputElement;
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.type("#q", q, { delay: 20 });
  // With zero matches the listbox stays hidden (no rows), so the
  // no-results caller skips the visibility wait and lets the
  // search settle instead.
  if (opts.expectVisible === false) await sleep(300);
  else await expect(page.locator("#results")).toBeVisible({ timeout: 10_000 });
}

async function rowTitles(page: import("@playwright/test").Page): Promise<string[]> {
  return page.locator("#results .res").evaluateAll((els) => els.map((e) => (e.textContent ?? "").trim()));
}

test.beforeEach(async ({ adminRequest }) => {
  // Seeded before any page loads (embedded index). Unique titles
  // so parallel runs / leftovers can never collide.
  // v0.0.56 (item 1): the URLs are unique per test too — node
  // URLs are unique by value among siblings, so re-seeding a
  // bare "/board" in every test is now refused with a 400.
  // The query param keeps each seed an internal /board or
  // /kanban link while staying unique.
  TAG = uid("pwsearch");
  await seedNode(adminRequest, { title: `${TAG} Alpha`, url: `/board?seed=${TAG}` });
  await seedNode(adminRequest, { title: `${TAG} Beta`, url: `/kanban?seed=${TAG}`, newWindow: true });
  await seedNode(adminRequest, { title: `${TAG} AdminOnly`, url: `/board?seed=${TAG}-admin`, tree: "admin" });
});

function tag(): string {
  return TAG;
}

test("typing opens the listbox with matching rows", async ({ page }) => {
  await page.goto("/");
  await typeQuery(page, tag());
  const rows = await rowTitles(page);
  expect(rows.some((r) => r.includes(`${tag()} Alpha`))).toBe(true);
  expect(rows.some((r) => r.includes(`${tag()} Beta`))).toBe(true);
});

test("ArrowDown moves the selection, Enter opens the row in a new tab", async ({ page, context }) => {
  await page.goto("/");
  await typeQuery(page, tag());
  const before = await page.locator("#results .sel").textContent();
  expect(before).toContain(`${tag()} Alpha`);
  await page.keyboard.press("ArrowDown");
  await sleep(150);
  const after = await page.locator("#results .sel").textContent();
  expect(after).toContain(`${tag()} Beta`);
  const newPagePromise = context.waitForEvent("page");
  await page.keyboard.press("Enter");
  const newPage = await newPagePromise;
  await expect(newPage).toHaveURL(/\/kanban(\?|$)/);
  await newPage.close();
});

test("back-nav (new-tab result): listbox re-opens, same selection", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await typeQuery(page, tag());
  await page.keyboard.press("ArrowDown"); // select Beta (new-tab row)
  await sleep(150);
  const selBefore = await page.locator("#results .sel").textContent();
  const newPagePromise = context.waitForEvent("page");
  await page.keyboard.press("Enter");
  const newPage = await newPagePromise;
  await expect(newPage).toHaveURL(/\/kanban(\?|$)/);
  await newPage.close();
  await page.bringToFront();
  await sleep(600);
  await expect(page.locator("#results")).toBeVisible();
  const selAfter = await page.locator("#results .sel").textContent();
  expect(selAfter).toBe(selBefore);
  await expect(page.locator("#q")).toHaveValue(tag());
});

test("back-nav (new-tab result): query text fully selected", async ({ page, context }) => {
  // v0.0.29 §2 — fixed: the same-tab return selected the query
  // text, but the new-tab return restored the query with the
  // cursor at the END (selectionStart 23, end len). Root causes,
  // two of them: the browser restores the caret to the end when
  // the window / input regains focus, AFTER the visibilitychange
  // / window-focus handlers run — and in this headless flow NO
  // focus/visibility event fires at all around a tab switch, so
  // the event-based re-select never runs. The fix is two layers
  // in search.ts: reassertSelection() re-asserts on the next
  // frame + 60ms later, and opening a result in a new tab arms
  // a requestAnimationFrame loop (armReturnSelect) that keeps
  // re-asserting while armed — rAF pauses while hidden and
  // resumes on the first frame after the return. This test was a
  // test.fail() tripwire until the fix landed; it now asserts the
  // fixed behaviour.
  await page.goto("/");
  await typeQuery(page, tag());
  await page.keyboard.press("ArrowDown"); // select Beta (new-tab row)
  await sleep(150);
  const newPagePromise = context.waitForEvent("page");
  await page.keyboard.press("Enter");
  const newPage = await newPagePromise;
  await expect(newPage).toHaveURL(/\/kanban(\?|$)/);
  await newPage.close();
  await page.bringToFront();
  await sleep(600);
  const sel = await page.evaluate(() => {
    const input = document.getElementById("q") as HTMLInputElement;
    return { start: input.selectionStart, end: input.selectionEnd, len: input.value.length, focused: document.activeElement === input };
  });
  expect(sel.focused).toBe(true);
  expect(sel.start).toBe(0);
  expect(sel.end).toBe(sel.len);
  expect(sel.len).toBeGreaterThan(0);
});

test("back-nav (same-tab result): query restored, listbox open, text selected", async ({ page }) => {
  await page.goto("/");
  await typeQuery(page, tag());
  const selBefore = await page.locator("#results .sel").textContent();
  await page.evaluate(() => location.assign("/board"));
  await expect(page).toHaveURL(/\/board$/);
  await page.goBack({ waitUntil: "domcontentloaded" });
  await sleep(800);
  await expect(page.locator("#q")).toHaveValue(tag());
  await expect(page.locator("#results")).toBeVisible();
  const selAfter = await page.locator("#results .sel").textContent();
  expect(selAfter).toBe(selBefore);
  const sel = await page.evaluate(() => {
    const input = document.getElementById("q") as HTMLInputElement;
    return { start: input.selectionStart, end: input.selectionEnd, len: input.value.length, focused: document.activeElement === input };
  });
  expect(sel.focused).toBe(true);
  expect(sel.start).toBe(0);
  expect(sel.end).toBe(sel.len);
});

test("default scope is Bookmarks: an Administrative-tree node is not searchable", async ({
  page,
  browser,
}) => {
  // Anonymous: the AdminOnly node must not appear. With zero
  // matches the listbox stays hidden, so type without waiting for
  // it to open.
  await page.goto("/");
  await typeQuery(page, `${tag()} AdminOnly`, { expectVisible: false });
  await expect(page.locator("#results .res")).toHaveCount(0);
  // Logged-in admin, same default scope (search_scope_user is
  // "bookmarks" in the seed): also no AdminOnly row — but the
  // Bookmarks-tree node IS found.
  const adminCtx = await browser.newContext({ storageState: "tests-playwright/.auth/admin.json" });
  const adminPage = await adminCtx.newPage();
  try {
    await adminPage.goto("/");
    await typeQuery(adminPage, `${tag()} AdminOnly`, { expectVisible: false });
    await expect(adminPage.locator("#results .res")).toHaveCount(0);
    await typeQuery(adminPage, `${tag()} Alpha`);
    const rows = await rowTitles(adminPage);
    expect(rows.some((r) => r.includes(`${tag()} Alpha`))).toBe(true);
  } finally {
    await adminCtx.close();
  }
});




