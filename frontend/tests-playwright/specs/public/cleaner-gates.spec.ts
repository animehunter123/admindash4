

// Cleaner gates as an anonymous visitor (public project) — v0.0.29 §1/§3.
//
// The page gate order is master → apps row → per-viewer rule → AD
// switch → own switch; an anonymous viewer always gets
// reason=login with the `why` slug of the gate that fired. Each
// test sets its precondition explicitly and restores the seed
// defaults (master off, everything else on) afterwards, so tests
// never depend on run order.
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
  // last (see the admin spec for the 404s the other orders got).
  await setMasterSwitch(adminRequest, true);
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: false, navLoggedIn: true });
  await setAdCleanerSwitch(adminRequest, true);
  await setCleanerOwnSwitch(adminRequest, true);
  await setMasterSwitch(adminRequest, false);
});

async function anonGet(page: import("@playwright/test").Page, url: string): Promise<{ status: number; location: string | undefined }> {
  const res = await page.request.get(url, { maxRedirects: 0 });
  return { status: res.status(), location: res.headers().location };
}

test("anon, master off → login + why=master", async ({ page }) => {
  const r = await anonGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=login&why=master");
});

test("anon, master on + apps row all off → login + why=apps", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: false, navLoggedIn: false });
  const r = await anonGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=login&why=apps");
});

test("anon, master on + AD switch off → login + why=ad-switch", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  // Anon must pass the per-viewer rule first: with the seed apps
  // row (anon not allowed) the gate fires there with NO why, and
  // the AD switch is never consulted. Opening the row to anon
  // lets the request reach the AD-switch check.
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: true, navLoggedIn: true });
  await setAdCleanerSwitch(adminRequest, false);
  const r = await anonGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=login&why=ad-switch");
});

test("anon, master on + own switch off → login + why=own-switch", async ({ page, adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: true, navLoggedIn: true });
  await setCleanerOwnSwitch(adminRequest, false);
  const r = await anonGet(page, "/dns-dhcp-cleaner");
  expect(r.status).toBe(303);
  expect(r.location).toBe("/?denied=dns-dhcp-cleaner&reason=login&why=own-switch");
});




