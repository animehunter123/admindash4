

// Login modal — backslash key (public project, anonymous).
//
// The `\` key toggles the login modal everywhere (v0.0.15): from
// anywhere on the page, and as the FIRST character typed into the
// search box. A `\` inside text (C:\…) still types. The ¥ key
// (Japanese Mac) is the same behaviour — see yen-login.spec.ts.
import { test, expect } from "../../fixtures";
import { loginViaModal } from "../../fixtures";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#login-modal")).toHaveCount(1);
});

test("\\ opens the login modal and focuses the username field", async ({ page }) => {
  await page.keyboard.press("\\");
  const modal = page.locator("#login-modal");
  await expect(modal).toHaveJSProperty("open", true);
  await expect(page.locator("#login-modal input[name='username']")).toBeFocused();
});

test("\\ while open brings it to the front, a second \\ closes it", async ({ page }) => {
  const modal = page.locator("#login-modal");
  await page.keyboard.press("\\");
  await expect(modal).toHaveJSProperty("open", true);
  // Second \: still open (brought to the front — the Dioxus rule).
  await page.keyboard.press("\\");
  await expect(modal).toHaveJSProperty("open", true);
  // Third \: closed.
  await page.keyboard.press("\\");
  await expect(modal).toHaveJSProperty("open", false);
});

test("Escape closes the login modal", async ({ page }) => {
  await page.keyboard.press("\\");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
  await page.keyboard.press("Escape");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
});

test("the sidebar Login button opens the login modal", async ({ page }) => {
  await page.locator(".sidebar .side-user a.btn").click();
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
  await expect(page.locator("#login-modal input[name='username']")).toBeFocused();
});

test("logging in through the modal works", async ({ page }) => {
  await loginViaModal(page, "admin", "admin");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
  await expect(page.locator(".user-menu")).toBeVisible();
});

test("a wrong password shows the login page with an error", async ({ page }) => {
  await page.keyboard.press("\\");
  await page.fill("#login-modal input[name='username']", "admin");
  await page.fill("#login-modal input[name='password']", "not-the-password");
  await page.keyboard.press("Enter");
  // POST /login answers 401 with the login page (not the modal).
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator("text=Invalid username or password.")).toBeVisible();
});

test("\\ as the first character in the search box opens the login modal", async ({ page }) => {
  await page.click("#q");
  await page.keyboard.press("\\");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
});

test("\\ after other text in the search box types a backslash, no modal", async ({ page }) => {
  await page.click("#q");
  await page.type("#q", "ab", { delay: 20 });
  await page.keyboard.press("\\");
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
  await expect(page.locator("#q")).toHaveValue("ab\\");
});




