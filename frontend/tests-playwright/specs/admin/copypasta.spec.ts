

// CopyPasta as admin (admin project).
//
// New card via the `n` key + Ctrl+Enter save, and the favourite
// star (gold card, survives reload, unfavourites again).
import { test, expect } from "../../fixtures";
import { cpCard, createCopyNote, uid } from "../../fixtures";

test("n opens the New Item modal; Ctrl+Enter saves the card", async ({ page }) => {
  const title = uid("PW CP Note");
  await page.goto("/copypasta");
  await page.keyboard.press("n");
  await expect(page.locator("#cp-new-modal")).toBeVisible();
  await page.fill("#cp-new-title", title);
  await page.fill("#cp-new-content", "saved with Ctrl+Enter");
  await page.keyboard.press("Control+Enter");
  await expect(page.locator("#cp-new-modal")).not.toBeVisible();
  // Saving reloads the page (saveNew does location.reload() on
  // success), so the card appears after the navigation.
  await expect(cpCard(page, title)).toHaveCount(1);
  await page.reload();
  await expect(cpCard(page, title)).toHaveCount(1);
});

test("New Item button + Save button also creates the card", async ({ page }) => {
  const title = uid("PW CP Button");
  await page.goto("/copypasta");
  await page.click("#cp-new-btn");
  await expect(page.locator("#cp-new-modal")).toBeVisible();
  await page.fill("#cp-new-title", title);
  await page.fill("#cp-new-content", "saved with the Save button");
  await page.click("#cp-new-save");
  await expect(cpCard(page, title)).toHaveCount(1);
});

test("favourite star pins the card gold and survives reload", async ({ page, adminRequest }) => {
  const title = uid("PW CP Star");
  await createCopyNote(adminRequest, { title, content: "star me" });
  await page.goto("/copypasta");
  const card = cpCard(page, title);
  await expect(card).toHaveCount(1);
  const star = card.locator("[data-cp-fav]");
  await star.click();
  await expect(card).toHaveClass(/favorite-card/);
  await expect(star).toHaveClass(/is-favorite/);
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  const cardAfter = cpCard(page, title);
  await expect(cardAfter).toHaveClass(/favorite-card/);
  // Unfavourite again.
  await cardAfter.locator("[data-cp-fav]").click();
  await expect(cardAfter).not.toHaveClass(/favorite-card/);
});

test("copy button copies the content and toasts", async ({ page, adminRequest }) => {
  const title = uid("PW CP Copy");
  await createCopyNote(adminRequest, { title, content: "copy-this-content" });
  await page.goto("/copypasta");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const card = cpCard(page, title);
  await card.locator("[data-cp-copy]").click();
  await expect(page.locator("#toasts")).toContainText(/copied to clipboard/i, { timeout: 10_000 });
});




