

// Login modal while already logged in (admin project).
//
// `\` when logged in opens the account menu with the Log out
// button focused, so Enter logs out instantly (v3.1 §4). In top
// mode the TOP bar's menu is the live one (v0.0.16 fix).
import { test, expect } from "../../fixtures";

test("\\ while logged in opens the user menu with Log out focused", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("\\");
  const menu = page.locator("#sidebar .user-menu").first();
  await expect(menu).toHaveJSProperty("open", true);
  const logout = menu.locator(".user-menu-body button[type='submit']");
  await expect(logout).toBeFocused();
});

test("Enter on the focused Log out button logs out", async ({ browser }) => {
  // Runs in its OWN context with its OWN session: logging out
  // deletes the session token server-side, and every other admin
  // test reuses the shared token from the storage state — logging
  // out on the shared page killed the admin session for the whole
  // project (measured: Manage + top-mode menu tests failed after
  // this one). The throwaway context logs in through the page's own
  // request object, so its cookie jar is separate — and
  // `storageState: undefined` clears the inherited admin state
  // first (a bare newContext() inherits it).
  const ctx = await browser.newContext({ storageState: undefined });
  const page = await ctx.newPage();
  const login = await page.request.post("/login", {
    form: { username: "admin", password: "admin" },
  });
  expect(login.status()).toBeLessThan(400);
  await page.goto("/");
  await page.keyboard.press("\\");
  const logout = page.locator("#sidebar .user-menu .user-menu-body button[type='submit']").first();
  await expect(logout).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".user-menu")).toHaveCount(0);
  await expect(page.locator(".sidebar .side-user a.btn")).toBeVisible();
  await ctx.close();
});

test("\\ while logged in works in top nav mode too", async ({ page }) => {
  await page.goto("/");
  await page.locator("#nav-toggle").click();
  await expect(page.locator("body")).toHaveClass(/nav-top/);
  await page.keyboard.press("\\");
  const menu = page.locator("header.topbar .user-menu").first();
  await expect(menu).toHaveJSProperty("open", true);
  await expect(menu.locator(".user-menu-body button[type='submit']")).toBeFocused();
  await page.locator("#nav-toggle").click();
  await expect(page.locator("body")).toHaveClass(/nav-left/);
});




