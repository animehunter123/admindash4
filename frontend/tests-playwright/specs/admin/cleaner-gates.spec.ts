

// Cleaner gates as a logged-in admin (admin project) — v0.0.29 §1/§3.
//
// Same gate order as the public spec, but a logged-in viewer gets
// reason=disabled (logging in again cannot help) with the `why`
// slug naming the blocker. Each test sets its precondition
// explicitly and restores the seed defaults afterwards.
import { test, expect } from "../../fixtures";
import {
  setAdCleanerSwitch,
  setAppVisibility,
  setCleanerOwnSwitch,
  setMasterSwitch,
} from "../../fixtures";

test.afterEach(async ({ adminRequest }) => {
  // Restore the seed defaults. Order matters: the cleaner config
  // API and /admin/ad are gated on the master switch AND the apps
  // row, so the master goes ON first, the apps row is restored
  // next, then the AD + own switches, and the master goes OFF
  // last. Restoring the own switch before the apps row got a 404
  // from the config API; restoring it with the master off did
  // too. (An aborted afterEach also leaves the master ON, which
  // broke the Manage master-switch test downstream.)
  await setMasterSwitch(adminRequest, true);
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: false, navLoggedIn: true });
  await setAdCleanerSwitch(adminRequest, true);
  await setCleanerOwnSwitch(adminRequest, true);
  await setMasterSwitch(adminRequest, false);
});

async function adminGet(page: import("@playwright/test").Page, url: string): Promise<{ status: number; location: string | undefined }> {
  const res = await page.request.get(url, { maxRedirects: 0 });
  return { status: res.status(), location: res.headers().location };
}

test("admin, master off → disabled + why=master", async ({ page }) => {
  const r = await adminGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=disabled&why=master");
});

test("admin, master on + apps row all off → disabled + why=apps", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: false, navLoggedIn: false });
  const r = await adminGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=disabled&why=apps");
});

test("admin, master on + AD switch off → disabled + why=ad-switch", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  await setAdCleanerSwitch(adminRequest, false);
  const r = await adminGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=disabled&why=ad-switch");
});

test("admin, master on + own switch off → disabled + why=own-switch", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  await setCleanerOwnSwitch(adminRequest, false);
  const r = await adminGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=disabled&why=own-switch");
});

test("admin, all gates on → the page serves (200)", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  const r = await adminGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(200);
  expect(r.location).toBeUndefined();
});

test("admin visiting with master off lands home with a disabled toast", async ({ page }) => {
  // W1's frontend (handleDeniedRedirect) landed: the redirect
  // toasts and, for a logged-in viewer, opens NO login modal.
  // The handler strips the ?denied=… query with replaceState
  // FIRST, so the URL is the bare home page.
  await page.goto("/dns-dhcp-cleaner");
  expect(await page.evaluate(() => location.pathname + location.search)).toBe("/");
  await expect(page.locator("#toasts")).toContainText(/DNS\/DHCP Cleaner/i);
  await expect(page.locator("#toasts")).toContainText(/disabled/i);
  // Logged-in viewers get NO login modal for a disabled app.
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", false);
});




