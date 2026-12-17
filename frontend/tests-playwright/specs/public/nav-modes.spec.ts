

// Nav modes + sidebar state (public project, anonymous).
//
// Nav position (top/left) lives in localStorage `ad4_nav_position`;
// collapse in `eu_sidebar_collapsed`; tree open state in
// `eu_sidebar_open` — all restored on every load (v0.0.27/28).
// The collapsed-rail login icon is W1's (v0.0.29): the last test
// is a tripwire until it lands.
import { test, expect } from "../../fixtures";

test("the default nav is the left sidebar", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#sidebar")).toBeVisible();
  await expect(page.locator("body")).toHaveClass(/nav-left/);
  await expect(page.locator("header.topbar")).toHaveCount(0);
});

test("#nav-toggle switches to top nav and it persists across reload", async ({ page }) => {
  await page.goto("/");
  await page.locator("#nav-toggle").click();
  await expect(page.locator("body")).toHaveClass(/nav-top/);
  await expect(page.locator("header.topbar")).toBeVisible();
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/nav-top/);
  expect(await page.evaluate(() => localStorage.getItem("ad4_nav_position"))).toBe("top");
  // Switch back so later tests start from the default.
  await page.locator("#nav-toggle").click();
  await expect(page.locator("body")).toHaveClass(/nav-left/);
});

test("top mode keeps the search slot in the top bar", async ({ page }) => {
  await page.goto("/");
  await page.locator("#nav-toggle").click();
  await expect(page.locator("body")).toHaveClass(/nav-top/);
  await expect(page.locator("#topbar-search-slot #q")).toBeVisible();
  await page.locator("#nav-toggle").click();
  await expect(page.locator("body")).toHaveClass(/nav-left/);
});

test("collapsing the sidebar persists across reload", async ({ page }) => {
  await page.goto("/");
  await page.locator(".side-collapse").click();
  await expect(page.locator("body")).toHaveClass(/sidebar-collapsed/);
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/sidebar-collapsed/);
  expect(await page.evaluate(() => localStorage.getItem("eu_sidebar_collapsed"))).toBe("1");
  // Expand again for later tests.
  await page.locator(".side-collapse").click();
  await expect(page.locator("body")).not.toHaveClass(/sidebar-collapsed/);
});

test("expanding a tree persists its open state across reload", async ({ page }) => {
  await page.goto("/");
  const bookmarks = page.locator(".side-nav details, #sidebar details").filter({
    has: page.locator("summary", { hasText: "Bookmarks" }),
  }).first();
  await expect(bookmarks).toHaveCount(1);
  const summary = bookmarks.locator("summary").first();
  // Start closed, then open (click only if it is not already open).
  const wasOpen = await bookmarks.evaluate((el: HTMLDetailsElement) => el.open);
  if (wasOpen) await summary.click();
  await expect(bookmarks).not.toHaveJSProperty("open", true);
  await summary.click();
  await expect(bookmarks).toHaveJSProperty("open", true);
  await page.reload();
  const after = page.locator(".side-nav details, #sidebar details").filter({
    has: page.locator("summary", { hasText: "Bookmarks" }),
  }).first();
  await expect(after).toHaveJSProperty("open", true);
});

test("collapsed rail offers a login toggle", async ({ page }) => {
  // v0.0.29 W1: the chevron-collapsed left navbar has a login-modal
  // toggle icon — it landed, so this is asserted live now.
  await page.goto("/");
  await page.locator(".side-collapse").click();
  await expect(page.locator("body")).toHaveClass(/sidebar-collapsed/);
  const railLogin = page.locator(".sidebar .rail-login, #sidebar [data-action='open-login'], #sidebar .side-login-toggle");
  await expect(railLogin.first()).toBeVisible({ timeout: 5_000 });
  await railLogin.first().click();
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
});




