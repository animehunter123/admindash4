

// Message Board as an anonymous visitor (public project).
//
// Posting needs a login since v0.0.16: the compose endpoint
// answers 401, and the New post button is not rendered for
// anonymous viewers at all.
import { test, expect } from "../../fixtures";

test("anonymous visitors see the seeded posts on /board", async ({ page }) => {
  await page.goto("/board");
  // The board is shared by the whole run — other tests create
  // posts in it — so assert the seeded post is present, not an
  // exact count.
  await expect(page.locator("#board-list [data-post-id]")).not.toHaveCount(0);
  await expect(page.locator("#board-list .post-title", { hasText: "Welcome!" })).toHaveCount(1);
});

test("anonymous visitors get no New post button", async ({ page }) => {
  await page.goto("/board");
  await expect(page.locator("#board-list [data-post-id]")).not.toHaveCount(0);
  await expect(page.locator('[hx-get="/panels/board/compose"]')).toHaveCount(0);
  await expect(page.locator("button", { hasText: "New post" })).toHaveCount(0);
});

test("anonymous compose is refused with 401", async ({ page }) => {
  const res = await page.request.get("/panels/board/compose", { maxRedirects: 0 });
  expect(res.status()).toBe(401);
});

test("anonymous post creation is refused with 401", async ({ page }) => {
  const res = await page.request.post("/panels/board/posts", {
    form: { author: "anon", title: "Should not exist", html: "<p>no</p>" },
  });
  expect(res.status()).toBe(401);
});




