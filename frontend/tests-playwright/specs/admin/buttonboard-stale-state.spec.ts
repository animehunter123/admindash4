

// ButtonBoard stale-state regression (v0.0.29 §8).
//
// Editing an item (e.g. Virtualization) saved a comment/secret
// but it did not show until F5. The fix makes the updated value
// show IMMEDIATELY (no reload). These tests were skipped until
// the fix landed; they are enabled now that it has (the node
// harness frontend/tests/buttonboard-stale.test.mjs covers the
// same scenarios in puppeteer, 16/16).
import { test, expect } from "../../fixtures";
import { seedNode, uid } from "../../fixtures";

test("edited comment shows in the folder modal immediately, no F5", async ({
  page,
  adminRequest,
}) => {
  const folder = uid("PW BB StaleFolder");
  const folderId = await seedNode(adminRequest, { title: folder, url: "", tree: "admin" });
  const leafTitle = uid("PW BB StaleChild");
  await seedNode(adminRequest, {
    title: leafTitle,
    url: "https://example.com/pw-bb-stale",
    parent: folderId,
    comments: "stale before",
    tree: "admin",
  });
  await page.goto("/buttonboard");
  await page.locator(".bb-btn", { hasText: folder }).first().click();
  await expect(page.locator("#bb-modal")).toHaveJSProperty("open", true);
  // Folder-modal rows carry .bb-modal-row with a button[title="Edit"]
  // pencil (the top-level tiles use button.bb-edit instead — the
  // sketch used #bb-modal-body .bb-edit, which matches nothing in
  // the modal; the node harness buttonboard-stale.test.mjs uses the
  // selector below).
  await page.locator("#bb-modal-body .bb-modal-row button[title='Edit']").first().click();
  await expect(page.locator("#modal")).toHaveJSProperty("open", true);
  await page.locator("#modal-body textarea[name='comments']").fill("fresh after edit");
  await page.locator("#modal-body button[type='submit']").click();
  await expect(page.locator("#modal")).toHaveJSProperty("open", false, { timeout: 10_000 });
  // NO reload here: the folder modal must already show the new
  // comment (this is the regression — before the fix it still
  // showed "stale before" until F5).
  await expect(page.locator("#bb-modal-body")).toContainText("fresh after edit");
});

test("edited secret shows in the folder modal immediately, no F5", async ({
  page,
  adminRequest,
}) => {
  const folder = uid("PW BB StaleSecretFolder");
  const folderId = await seedNode(adminRequest, { title: folder, url: "", tree: "admin" });
  await seedNode(adminRequest, {
    title: uid("PW BB StaleSecretChild"),
    url: "https://example.com/pw-bb-stale-secret",
    parent: folderId,
    secret: "old-secret",
    tree: "admin",
  });
  await page.goto("/buttonboard");
  await page.locator(".bb-btn", { hasText: folder }).first().click();
  await expect(page.locator("#bb-modal")).toHaveJSProperty("open", true);
  await page.locator("#bb-modal-body .bb-modal-row button[title='Edit']").first().click();
  await page.locator("#modal-body input[name='secret']").fill("new-secret-value");
  await page.locator("#modal-body button[type='submit']").click();
  await expect(page.locator("#modal")).toHaveJSProperty("open", false, { timeout: 10_000 });
  await expect(page.locator("#bb-modal-body")).toContainText("new-secret-value");
});




