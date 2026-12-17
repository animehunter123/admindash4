

// DNS/DHCP Cleaner — enabled flow (admin project).
//
// W6 reorganised the page for sysadmin beginners (v0.0.29): a
// Manage-style mini-navbar, Step 0 — Connect with the required
// fields first, then Fetch DNS / Fetch DHCP load the baseline,
// and the 11 steps unlock as their prerequisites are met.
//
// Status: both halves have landed — the backend (new DOM, new
// /api/fetch endpoint, prereq enforcement in /api/run) and W6's
// dnsdhcp.js driving #ddc-connect-form, the fetch buttons and the
// step buttons. So the static DOM assertions, the UI
// click-throughs AND the full flow through the API all run live
// below (the flow through the API uses the same endpoints the UI
// calls, under the fake WinRM executor).
import { test, expect } from "../../fixtures";
import {
  fetchBaseline,
  runCleanerStep,
  setAdCleanerSwitch,
  setAppVisibility,
  setCleanerOwnSwitch,
  setMasterSwitch,
  step3DryRun,
  step3Execute,
} from "../../fixtures";

test.beforeAll(async ({ adminRequest }) => {
  await setMasterSwitch(adminRequest, true);
  await setAppVisibility(adminRequest, "dns-dhcp-cleaner", { home: false, navAnon: false, navLoggedIn: true });
  await setAdCleanerSwitch(adminRequest, true);
  await setCleanerOwnSwitch(adminRequest, true);
});

test.afterAll(async ({ adminRequest }) => {
  await setMasterSwitch(adminRequest, false);
});

test("cleaner page renders the mini-navbar and all 11 steps", async ({ page }) => {
  await page.goto("/dns-dhcp-cleaner");
  const nav = page.locator("nav.manage-nav");
  await expect(nav).toBeVisible();
  for (const label of ["Step 0 · Connect", "Fetch data", "Steps", "Run history", "Settings"]) {
    await expect(nav).toContainText(label);
  }
  await expect(page.locator("[data-step]")).toHaveCount(11);
  await expect(page.locator('[data-step="3"]')).toContainText(/mutating/i);
  await expect(page.locator('[data-step="11"] [data-run-step]')).toHaveCount(0);
});

test("steps start disabled with a prereq reason; Step 0 must come first", async ({ page }) => {
  await page.goto("/dns-dhcp-cleaner");
  await expect(page.locator("#ddc-connect")).toContainText("fill these in first");
  await expect(page.locator("#ddc-fetch-dns")).toBeVisible();
  await expect(page.locator("#ddc-fetch-dhcp")).toBeVisible();
  // v0.0.35: the AD service account box is UNCHECKED by default,
  // so on a fresh install Fetch starts disabled (no creds at all)
  // until the box is checked (or override creds are typed).
  await expect(page.locator("#ddc-fetch-dns")).toBeDisabled();
  await expect(page.locator("#ddc-fetch-dhcp")).toBeDisabled();
  await expect(page.locator("#ddc-run-1")).toBeDisabled();
  await expect(page.locator("#ddc-prereq-1")).toContainText(/needs fetched DNS/i);
  await expect(page.locator("#ddc-dryrun-3")).toBeDisabled();
  await expect(page.locator("#ddc-prereq-3")).toContainText(/fetched DNS/i);
});

test("UI: Fetch DNS unlocks step 1", async ({ page }) => {
  // W6's dnsdhcp.js landed — the fetch button drives the API and
  // unlocks the step (this was a tripwire until then).
  // v0.0.35: check the AD service account box first — it is
  // unchecked by default, and Fetch stays disabled without creds.
  await page.goto("/dns-dhcp-cleaner");
  await page.check("#ddc-c-use-ad");
  await expect(page.locator("#ddc-fetch-dns")).toBeEnabled();
  await page.click("#ddc-fetch-dns");
  await expect(page.locator("#ddc-run-1")).toBeEnabled({ timeout: 5_000 });
  await expect(page.locator("#ddc-fetch-dns-status")).not.toContainText("Not fetched yet");
});

test("UI: Fetch DHCP unlocks the step-3 dry-run", async ({ page }) => {
  await page.goto("/dns-dhcp-cleaner");
  await page.check("#ddc-c-use-ad");
  await expect(page.locator("#ddc-fetch-dhcp")).toBeEnabled();
  await page.click("#ddc-fetch-dhcp");
  await expect(page.locator("#ddc-dryrun-3")).toBeEnabled({ timeout: 5_000 });
});

test("API: fetch both halves, run step 1, dry-run + execute step 3", async ({ adminRequest }) => {
  const dns = await fetchBaseline(adminRequest, "dns");
  expect(dns).toBeTruthy();
  const dhcp = await fetchBaseline(adminRequest, "dhcp");
  expect(dhcp).toBeTruthy();

  const job = await runCleanerStep(adminRequest, 1);
  expect(job.status).toBe("done");

  const dry = await step3DryRun(adminRequest);
  const planned = dry.planned as Array<{ scope: string; result?: string }>;
  expect(planned.length).toBeGreaterThanOrEqual(1);
  const scopes = [...new Set(planned.map((p) => p.scope))];
  expect(scopes.length, "one scope to type").toBe(1);
  const executed = await step3Execute(adminRequest, dry.dry_run_id as string, scopes[0]);
  expect(executed).toBeTruthy();

  const runsRes = await adminRequest.get("/dns-dhcp-cleaner/api/runs");
  expect(runsRes.status()).toBe(200);
  const runs = (await runsRes.json()) as Array<{
    step: number;
    status: string;
    planned?: Array<{ result?: string }>;
  }>;
  const step3 = runs.find((r) => r.step === 3 && r.status === "done");
  expect(step3, "step-3 done record in run history").toBeTruthy();
  expect(step3!.planned!.length).toBe(planned.length);
  expect(step3!.planned!.every((p) => p.result === "created")).toBe(true);
});

test("API: step 11 and step 3 refuse to run from /api/run", async ({ adminRequest }) => {
  const r11 = await adminRequest.post("/dns-dhcp-cleaner/api/run", { data: { step: 11 } });
  expect(r11.status()).toBe(400);
  expect(await r11.text()).toContain("information only");
  const r3 = await adminRequest.post("/dns-dhcp-cleaner/api/run", { data: { step: 3 } });
  expect(r3.status()).toBe(400);
  expect(await r3.text()).toContain("dry-run");
});




