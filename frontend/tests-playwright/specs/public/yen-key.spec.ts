

// v0.0.29 — ¥ (U+00A5) behaves exactly like backslash, in a real
// browser. Part of the shared Playwright suite (public project);
// the suite's webServer provides the server and `baseURL`.
//
// Why the ¥ presses go through CDP, not keyboard.press("¥"):
// Playwright's keyboard maps keys through a US layout, which has
// no ¥ key — press("¥") is an unknown key. A Japanese Mac
// keyboard delivers a real, trusted keydown with key "¥" and code
// "IntlBackslash" for that physical key, so the spec sends exactly
// that via Input.dispatchKeyEvent — a genuine trusted event, not a
// synthetic dispatchEvent. The backslash regression cases use the
// real key (keyboard.press("Backslash")). Literal-¥ typing uses
// keyboard.type("¥"), which is real text input.
import { test, expect } from "@playwright/test";

async function pressYen(page) {
  const cdp = await page.context().newCDPSession(page);
  for (const type of ["keyDown", "keyUp"]) {
    await cdp.send("Input.dispatchKeyEvent", {
      type,
      key: "¥",
      code: "IntlBackslash",
      text: type === "keyDown" ? "¥" : undefined,
      windowsVirtualKeyCode: 220,
      nativeVirtualKeyCode: 220,
    });
  }
}

async function loginAsAdmin(page, baseURL) {
  await page.goto(`${baseURL}/login`, { waitUntil: "domcontentloaded" });
  await page.fill('input[name="username"]', "admin");
  await page.fill('input[name="password"]', "admin");
  await Promise.all([
    page.waitForNavigation({ waitUntil: "domcontentloaded" }),
    page.keyboard.press("Enter"),
  ]);
}

test.describe("¥ key (Japanese Mac keyboard)", () => {
  test("¥ logged out opens the login modal, ¥ again fronts it, ¥ closes it", async ({ page, baseURL }) => {
    await page.goto(baseURL!, { waitUntil: "domcontentloaded" });
    await expect(page.locator("#login-modal")).toBeHidden();
    await pressYen(page);
    await expect(page.locator("#login-modal")).toBeVisible();
    await pressYen(page);
    await expect(page.locator("#login-modal")).toBeVisible();
    await pressYen(page);
    await expect(page.locator("#login-modal")).toBeHidden();
  });

  test("\\ still toggles the login modal exactly as before", async ({ page, baseURL }) => {
    await page.goto(baseURL!, { waitUntil: "domcontentloaded" });
    await page.keyboard.press("Backslash");
    await expect(page.locator("#login-modal")).toBeVisible();
    await page.keyboard.press("Backslash");
    await expect(page.locator("#login-modal")).toBeVisible();
    await page.keyboard.press("Backslash");
    await expect(page.locator("#login-modal")).toBeHidden();
  });

  test("¥ as the first character in the empty search box opens login, not a ¥ in the box", async ({ page, baseURL }) => {
    await page.goto(baseURL!, { waitUntil: "domcontentloaded" });
    await page.locator("#q").click();
    await expect(page.locator("#q")).toHaveValue("");
    await pressYen(page);
    await expect(page.locator("#login-modal")).toBeVisible();
    await expect(page.locator("#q")).toHaveValue("");
    await page.keyboard.press("Escape");
  });

  test("¥ logged in opens the account menu with Log out focused", async ({ page, baseURL }) => {
    await loginAsAdmin(page, baseURL);
    await page.goto(baseURL!, { waitUntil: "domcontentloaded" });
    await pressYen(page);
    const menu = page.locator(".user-menu[open]").first();
    await expect(menu).toBeVisible();
    await expect(menu.locator(".user-menu-body button[type='submit']")).toBeFocused();
  });

  test("a literal ¥ still types in a MessageBoard post body", async ({ page, baseURL }) => {
    await loginAsAdmin(page, baseURL);
    await page.goto(`${baseURL}/board`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /new post/i }).click();
    // The post body is a Tiptap contenteditable (.tt-content), not
    // a <textarea> — see the v0.0.29 smoke notes.
    const body = page.locator("#composer .tt-content").first();
    await body.click();
    await page.keyboard.type("hello ¥ world");
    await expect(body).toContainText("hello ¥ world");
    await expect(page.locator("#login-modal")).toBeHidden();
  });

  test("a literal ¥ still types in the search box mid-text", async ({ page, baseURL }) => {
    await page.goto(baseURL!, { waitUntil: "domcontentloaded" });
    await page.locator("#q").click();
    await page.keyboard.type("ab");
    await page.keyboard.type("¥");
    await expect(page.locator("#q")).toHaveValue("ab¥");
    await expect(page.locator("#login-modal")).toBeHidden();
  });

  test("the shortcuts table shows both \\ and ¥ for the login row", async ({ page, baseURL }) => {
    await page.goto(`${baseURL}/help`, { waitUntil: "domcontentloaded" });
    // The row's label is the long action text (the short "Open /
    // close the login dialog" is only the registry default in
    // app.ts), so find the row by the ¥ sentence in its label.
    const row = page.locator("table.history tr", { hasText: "Japanese Mac keyboard" });
    await expect(row).toContainText("¥");
    await expect(row).toContainText("\\");
  });
});




