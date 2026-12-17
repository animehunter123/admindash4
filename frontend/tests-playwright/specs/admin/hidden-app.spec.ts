

// Hidden-app redirect as a logged-in admin (admin project) —
// v0.0.29 §3 (W1). Turning ALL of an app's visibility boxes off
// hides it even for admins: the server answers 303 to
// `/?denied=<app-id>&reason=disabled`, and the home page toasts
// "X is disabled — enable it in Manage" (no login modal —
// logging in again cannot help). Both halves have landed, so
// everything below is asserted live.
import { test, expect } from "../../fixtures";
import { setAppVisibility } from "../../fixtures";

test.afterEach(async ({ adminRequest }) => {
  await setAppVisibility(adminRequest, "remoteshell", { home: false, navAnon: false, navLoggedIn: true });
});

test("admin, RemoteShell all-off → 303 reason=disabled", async ({ page, adminRequest }) => {
  await setAppVisibility(adminRequest, "remoteshell", { home: false, navAnon: false, navLoggedIn: false });
  const res = await page.request.get("/remoteshell", { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toBe("/?denied=remoteshell&reason=disabled");
});

test("admin visiting all-off RemoteShell lands home with a disabled toast", async ({
  page,
  adminRequest,
}) => {
  await setAppVisibility(adminRequest, "remoteshell", { home: false, navAnon: false, navLoggedIn: false });
  await page.goto("/remoteshell");
  // handleDeniedRedirect strips the ?denied=… query with
  // replaceState FIRST — the URL is the bare home page; the toast
  // (and NO login modal) are the checks.
  expect(await page.evaluate(() => location.pathname + location.search)).toBe("/");
  await expect(page.locator("#toasts")).toContainText(/RemoteShell/i);
  await expect(page.locator("#toasts")).toContainText(/disabled/i);
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
});

test("editor, RemoteShell all-off → 303 reason=disabled (not login)", async ({
  page,
  adminRequest,
  editorRequest,
}) => {
  await setAppVisibility(adminRequest, "remoteshell", { home: false, navAnon: false, navLoggedIn: false });
  const res = await editorRequest.get("/remoteshell", { maxRedirects: 0 });
  expect(res.status()).toBe(303);
  expect(res.headers().location).toBe("/?denied=remoteshell&reason=disabled");
  // Sanity: the admin page itself is still logged in.
  await page.goto("/");
  await expect(page.locator(".user-menu")).toBeVisible();
});




