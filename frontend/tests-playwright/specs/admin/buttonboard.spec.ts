

// ButtonBoard page (admin project).
//
// /buttonboard is the Administrative tree as big buttons. Clicking
// a FOLDER button opens the #bb-modal dialog with one metadata row
// per child (Title / Url / Comments / secret-or-key, v0.0.27 §8);
// the pencil on a button opens the shared node edit modal.
//
// NOTE: the stale-state regression (an edit that saves but does
// not show until F5) is W5's — see buttonboard-stale-state.spec.ts.
// The edit test here deliberately asserts persistence ACROSS a
// reload, not the immediate refresh.
import { test, expect } from "../../fixtures";
import { seedNode, uid } from "../../fixtures";

test("buttonboard loads logged in with buttons from the Administrative tree", async ({
  page,
  adminRequest,
}) => {
  const title = uid("PW BB Leaf");
  await seedNode(adminRequest, { title, url: "https://example.com/pw-bb-leaf", tree: "admin" });
  await page.goto("/buttonboard");
  await expect(page.locator(".bb-btn-label")).not.toHaveCount(0);
  await expect(page.locator(".bb-btn", { hasText: title })).toHaveCount(1);
  // Logged in: the search box is in the top-bar slot (top mode) or
  // the hero (left mode) — either way #q exists on this page.
  await expect(page.locator("#q")).toHaveCount(1);
});

test("folder modal shows Title / Url / Comments / secret rows", async ({ page, adminRequest }) => {
  const folder = uid("PW BB Folder");
  const folderId = await seedNode(adminRequest, { title: folder, url: "", tree: "admin" });
  expect(folderId, "folder id").not.toBe("");
  const leafTitle = uid("PW BB Child");
  await seedNode(adminRequest, {
    title: leafTitle,
    url: "https://example.com/pw-bb-child",
    parent: folderId,
    comments: "a comment for the modal",
    secret: "s3cr3t-value",
    tree: "admin",
  });
  await page.goto("/buttonboard");
  await page.locator(".bb-btn", { hasText: folder }).first().click();
  const modal = page.locator("#bb-modal");
  await expect(modal).toHaveJSProperty("open", true);
  await expect(modal.locator("#bb-modal-body")).toContainText(leafTitle);
  await expect(modal.locator("#bb-modal-body")).toContainText("https://example.com/pw-bb-child");
  await expect(modal.locator("#bb-modal-body")).toContainText("a comment for the modal");
  // Logged in: the secret itself is shown (not just the 🔑 key).
  await expect(modal.locator("#bb-modal-body")).toContainText("s3cr3t-value");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveJSProperty("open", false);
});

test("editing an item's comment persists across a reload", async ({ page, adminRequest }) => {
  const folder = uid("PW BB EditFolder");
  const folderId = await seedNode(adminRequest, { title: folder, url: "", tree: "admin" });
  const leafTitle = uid("PW BB EditChild");
  const childId = await seedNode(adminRequest, {
    title: leafTitle,
    url: "https://example.com/pw-bb-edit",
    parent: folderId,
    comments: "before edit",
    tree: "admin",
  });
  await page.goto("/buttonboard");
  // The pencil on the child's row inside the folder modal opens the
  // shared edit modal. It is a `button[title='Edit']` in the row —
  // NOT `.bb-edit` (that class lives on the board-page buttons only).
  await page.locator(".bb-btn", { hasText: folder }).first().click();
  await expect(page.locator("#bb-modal")).toHaveJSProperty("open", true);
  await page
    .locator(`#bb-modal .bb-modal-row[data-bb-tile="${childId}"] button[title='Edit']`)
    .click();
  await expect(page.locator("#modal")).toHaveJSProperty("open", true);
  const commentBox = page.locator("#modal-body textarea[name='comments']");
  await expect(commentBox).toBeVisible();
  await commentBox.fill("after edit via playwright");
  await page.locator("#modal-body button[type='submit']").click();
  // A successful save closes the edit modal.
  await expect(page.locator("#modal")).toHaveJSProperty("open", false, { timeout: 10_000 });
  // Persistence, checked the durable way: reload and reopen.
  await page.reload();
  await page.locator(".bb-btn", { hasText: folder }).first().click();
  await expect(page.locator("#bb-modal-body")).toContainText("after edit via playwright");
});

test("anonymous /buttonboard shows Bookmarks only; secrets hide behind 🔑", async ({
  browser,
  adminRequest,
}) => {
  // The folder lives in the BOOKMARKS tree on purpose: the
  // Administrative section is rendered only when logged in
  // (buttonboard mod.rs: `@if v.logged_in()`), so an admin-tree
  // folder is not on the anon page at all — the earlier version
  // of this test seeded it in the admin tree and timed out
  // waiting for a button that never renders. (A curl probe that
  // "proved" otherwise had sent tree=admin as a form field
  // instead of ?tree=admin, so the folder landed in Bookmarks.)
  const folder = uid("PW BB AnonFolder");
  const folderId = await seedNode(adminRequest, { title: folder, url: "" });
  await seedNode(adminRequest, {
    title: uid("PW BB AnonChild"),
    url: "https://example.com/pw-bb-anon",
    parent: folderId,
    secret: "anon-secret-value",
  });
  // A bare `browser.newContext()` INHERITS the admin storage
  // state (measured: user-menu=1) — anonymous needs
  // `storageState: undefined` to clear it.
  const ctx = await browser.newContext({ storageState: undefined });
  const page = await ctx.newPage();
  try {
    const res = await page.request.get("/buttonboard");
    expect(res.status()).toBe(200);
    await page.goto("/buttonboard");
    await expect(page.locator('[data-bb-section="admin"]')).toHaveCount(0);
    await expect(page.locator('[data-bb-section="bookmarks"]')).toHaveCount(1);
    await page.locator(".bb-btn", { hasText: folder }).first().click();
    await expect(page.locator("#bb-modal")).toHaveJSProperty("open", true);
    // Logged out: the server blanks the secret before serialising
    // the tree, so the row shows 🔑 (the has-secret flag) and
    // never the value itself (v0.0.27 §8).
    await expect(page.locator("#bb-modal-body")).toContainText("🔑");
    await expect(page.locator("#bb-modal-body")).not.toContainText("anon-secret-value");
  } finally {
    await ctx.close();
  }
});




