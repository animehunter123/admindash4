

// Manage page (admin project).
//
// Navigation between Manage sections, the shortcut-add form
// (v0.0.9 regression: a <select name="action"> shadows
// form.action), the nav theme picker, and the AD/DNS master
// switch checkbox (v0.0.29 §1). Reset-to-defaults is W3's —
// deliberately not covered here.
import { test, expect } from "../../fixtures";
import { setMasterSwitch, setSiteCheckbox } from "../../fixtures";

test("Manage loads with all admin sections", async ({ page }) => {
  await page.goto("/admin/tree");
  for (const section of ["manage-pages", "manage-tree", "manage-site", "manage-users", "manage-backup", "manage-disk"]) {
    await expect(page.locator(`[data-manage-nav="${section}"]`)).toHaveCount(1);
  }
  await expect(page.locator("#shortcut-add-form")).toHaveCount(1);
  await expect(page.locator("#manage-site-form")).toHaveCount(1);
});

test("shortcut add posts to /admin/shortcuts, not /admin/[object HTMLSelectElement] (v0.0.9)", async ({
  page,
}) => {
  await page.goto("/admin/tree");
  const form = page.locator("#shortcut-add-form");
  await expect(form).toBeVisible();
  // The regression's cause is still in the DOM: a <select
  // named "action" shadows form.action in the submit handler's
  // view. The fix reads form.getAttribute("action") instead.
  await expect(form.locator('select[name="action"]')).toHaveCount(1);
  expect(await form.getAttribute("action")).toBe("/admin/shortcuts");

  const actionOptions = await form.locator('select[name="action"] option').evaluateAll((els) =>
    els.map((e) => (e as HTMLOptionElement).value),
  );
  const action = actionOptions.includes("go-board") ? "go-board" : actionOptions.find((v) => v.startsWith("go-"))!;
  expect(action, "a go-* action option").toBeTruthy();

  const requests: string[] = [];
  const statuses: number[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/admin/")) requests.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  page.on("response", (r) => {
    if (r.url().includes("/admin/")) statuses.push(r.status());
  });
  await form.locator('input[name="key"]').fill("Z");
  await form.locator('select[name="action"]').selectOption(action);
  await form.locator('input[name="label"]').fill("PW Board Shortcut");
  await form.locator('button[type="submit"]').click();
  // The new shortcut appears in the registry…
  await expect
    .poll(async () => {
      const res = await page.request.get("/api/shortcuts");
      const list = (await res.json()) as Array<{ key: string; action: string }>;
      return list.find((s) => s.key === "Z")?.action;
    }, { timeout: 10_000 })
    .toBe(action);
  // …the POST went to the right URL (never the shadowed one)…
  expect(requests).toContain("POST /admin/shortcuts");
  expect(requests.some((r) => r.includes("[object%20HTMLSelectElement]"))).toBe(false);
  // …and nothing 404'd while saving.
  expect(statuses).not.toContain(404);
});

test("nav theme picker applies immediately, and persists once saving is allowed", async ({
  page,
  adminRequest,
}) => {
  // The seed has allow_saved_theme OFF, so a picked theme applies
  // for the page only and a reload follows the OS again (light in
  // headless Chrome) — that is the designed behaviour, not a bug
  // (app.ts setTheme/initTheme). Persistence is tested with saving
  // enabled via the Site form, then restored.
  await page.goto("/");
  await page.locator("details.nav-theme > summary").first().click();
  await page.locator(".nav-theme-option", { hasText: "dark" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  // Now allow saved themes and check the choice survives a reload.
  await setSiteCheckbox(adminRequest, "allow_saved_theme", true);
  await page.goto("/");
  await page.locator("details.nav-theme > summary").first().click();
  await page.locator(".nav-theme-option", { hasText: "dark" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  // Restore the seed defaults (saving off, light theme).
  await setSiteCheckbox(adminRequest, "allow_saved_theme", false);
  await page.goto("/");
  await page.locator("details.nav-theme > summary").first().click();
  await page.locator(".nav-theme-option", { hasText: "light" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("the AD / DNS master switch lives on the Site form", async ({ page, adminRequest }) => {
  // Explicit precondition: the box starts off. (Earlier this test
  // assumed a fresh server, but the cleaner specs toggle the
  // switch — a failed restore upstream left it on.)
  await setMasterSwitch(adminRequest, false);
  await page.goto("/admin/tree");
  const box = page.locator('#manage-site-form input[name="ad_tools_enabled"]');
  await expect(box).toHaveCount(1);
  await expect(page.locator("#manage-site-form")).toContainText("Active Directory / DNS tools");
  // Off by default: the box starts unchecked on a fresh server.
  await expect(box).not.toBeChecked();
  // Checking it + saving unlocks the cleaner page.
  await box.check();
  await page.locator('#manage-site-form button[type="submit"]').click();
  await expect(page.locator("#toasts")).toContainText(/saved/i, { timeout: 10_000 });
  const res = await page.request.get("/dns-dhcp-cleaner");
  expect(res.status()).toBe(200);
  // Restore the default (off) for the other specs.
  await setMasterSwitch(adminRequest, false);
});




