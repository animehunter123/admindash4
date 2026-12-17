

// Login modal — ¥ key on Japanese Mac keyboards (public project).
//
// v0.0.29 (W4): on a Japanese Mac the physical backslash key
// produces ¥ (U+00A5), so `e.key` is "¥" and the app canonicalises
// it to backslash everywhere backslash works — including as the
// first character in the search box.
//
// How ¥ is driven here: Playwright cannot press ¥ through the real
// keyboard path in this VM (the Linux Chrome layout is US —
// keyboard.press("¥") and keyboard.press("IntlYen") both throw
// "Unknown key"). The tests therefore dispatch the DOM keydown a
// Japanese Mac produces — KeyboardEvent {key: "¥", code:
// "IntlYen"} — on the element a real keypress would target
// (document.activeElement). The app only reads e.key, so this is
// the meaningful level. A physical JP-Mac keyboard check is still
// untested here (see README).
import { test, expect } from "../../fixtures";

/** Dispatch the keydown a Japanese Mac's backslash key produces. */
async function pressYen(page: import("@playwright/test").Page): Promise<void> {
  await page.evaluate(() => {
    const target = document.activeElement ?? document.body;
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key: "¥", code: "IntlYen", bubbles: true, cancelable: true }),
    );
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#login-modal")).toHaveCount(1);
});

test("¥ opens the login modal and focuses the username field", async ({ page }) => {
  await pressYen(page);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
  await expect(page.locator("#login-modal input[name='username']")).toBeFocused();
});

test("¥ while open brings it to the front, a second ¥ closes it", async ({ page }) => {
  const modal = page.locator("#login-modal");
  await pressYen(page);
  await expect(modal).toHaveJSProperty("open", true);
  await pressYen(page);
  await expect(modal).toHaveJSProperty("open", true);
  await pressYen(page);
  await expect(modal).toHaveJSProperty("open", false);
});

test("¥ as the first character in the search box opens the login modal", async ({ page }) => {
  await page.click("#q");
  await pressYen(page);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
});

test("¥ after other text in the search box does not open the modal", async ({ page }) => {
  await page.click("#q");
  await page.type("#q", "ab", { delay: 20 });
  await pressYen(page);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
  // NOTE: a synthetic keydown has no default text insertion, so
  // the value stays "ab" — a real JP-Mac keypress WOULD type ¥
  // here (the backslash twin of this test proves the insertion
  // path with a real keypress). What this test proves is the
  // handler's half: ¥ mid-text does not open the modal.
  await expect(page.locator("#q")).toHaveValue("ab");
});

test("backslash still works after ¥ (the two keys are interchangeable)", async ({ page }) => {
  await pressYen(page);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
  await page.keyboard.press("\\");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
});




