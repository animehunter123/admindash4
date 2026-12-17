

// CopyPasta as an anonymous visitor (public project).
//
// CopyPasta is visible to visitors (navbar_anon on in the seed).
// Creating notes needs no login; Protect is editors-only, so the
// protect button is not even rendered for anonymous viewers.
import { test, expect } from "../../fixtures";
import { cpCard, createCopyNote, uid } from "../../fixtures";

test("anonymous visitors can open CopyPasta", async ({ page }) => {
  await page.goto("/copypasta");
  await expect(page.locator("#cp-new-btn")).toBeVisible();
  await expect(page.locator("#cp-list")).toBeVisible();
});

test("anonymous visitors can create a note through the UI", async ({ page }) => {
  const title = uid("PW Anon Note");
  await page.goto("/copypasta");
  await page.click("#cp-new-btn");
  await expect(page.locator("#cp-new-modal")).toBeVisible();
  await page.fill("#cp-new-title", title);
  await page.fill("#cp-new-content", "written without logging in");
  await expect(page.locator("#cp-new-save")).toBeEnabled();
  await page.click("#cp-new-save");
  // Saving reloads the page (saveNew does location.reload() on
  // success); the card is server-rendered after the navigation.
  // (Earlier this test matched the card by visible text and failed:
  // the card name is truncated to 25 chars, so the 27-char title
  // never matched — see cpCard in fixtures.ts.)
  await expect(cpCard(page, title)).toHaveCount(1);
  await page.reload();
  await expect(cpCard(page, title)).toHaveCount(1);
});

test("anonymous visitors see no protect button on a card", async ({ page, adminRequest }) => {
  const title = uid("PW NoProtect");
  await createCopyNote(adminRequest, { title, content: "protect is editors-only" });
  await page.goto("/copypasta");
  await expect(cpCard(page, title)).toHaveCount(1);
  await expect(cpCard(page, title).locator("[data-cp-protect]")).toHaveCount(0);
  // The favourite star IS rendered for everyone.
  await expect(cpCard(page, title).locator("[data-cp-fav]")).toHaveCount(1);
});




