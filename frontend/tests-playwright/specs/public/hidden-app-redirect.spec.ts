

// Hidden-app redirect (public project, anonymous) — v0.0.29 §3 (W1).
//
// A webapp marked as not shown to the public redirects to the home
// page instead of a bare 404: the server answers 303 to
// `/?denied=<app-id>&reason=login`, and the home page turns that
// into a toast naming the app ("requires a login") + the login
// modal. Both halves have landed (backend + app.ts
// `handleDeniedRedirect`), so everything below is asserted live.
import { test, expect } from "../../fixtures";
import { setMasterSwitch } from "../../fixtures";

test("anon GET /remoteshell answers 303 to home with reason=login", async ({ page }) => {
  const res = await page.request.get("/remoteshell", { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toBe("/?denied=remoteshell&reason=login");
});

test("anon visiting /remoteshell lands home with a toast + the login modal", async ({ page }) => {
  await page.goto("/remoteshell");
  // handleDeniedRedirect strips the ?denied=… query with
  // replaceState FIRST (a refresh must never re-toast), so the
  // URL is the bare home page — the toast + modal are the checks.
  // The 303 + Location half is asserted live in the test above.
  expect(await page.evaluate(() => location.pathname + location.search)).toBe("/");
  await expect(page.locator("#toasts")).toContainText(/RemoteShell/i);
  await expect(page.locator("#toasts")).toContainText(/login/i);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
});

test("anon GET /dns-dhcp-cleaner answers 303 with reason=login, why=master", async ({
  page,
  adminRequest,
}) => {
  // Master switch off (the fresh-seed default) hides the cleaner
  // entirely — make the precondition explicit so this test does
  // not depend on whatever another file left behind.
  await setMasterSwitch(adminRequest, false);
  const res = await page.request.get("/dns-dhcp-cleaner", { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toBe("/?denied=dns-dhcp-cleaner&reason=login&why=master");
});

test("anon visiting /dns-dhcp-cleaner lands home with a toast + the login modal", async ({
  page,
  adminRequest,
}) => {
  await setMasterSwitch(adminRequest, false);
  await page.goto("/dns-dhcp-cleaner");
  // handleDeniedRedirect strips the ?denied=… query with
  // replaceState FIRST — the URL is the bare home page (see the
  // remoteshell test); the toast + modal are the checks.
  expect(await page.evaluate(() => location.pathname + location.search)).toBe("/");
  await expect(page.locator("#toasts")).toContainText(/DNS\/DHCP Cleaner/i);
  await expect(page.locator("#toasts")).toContainText(/login/i);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
});




