

// Editor role (editor project, editor/editor).
//
// v0.0.74: editor is in the power group, whose default is
// read/write Message Board + Kanban ONLY. Editors can still
// write board posts, but Manage (and navbar/tree editing) is
// read-only for them by default — /admin/tree bounces to
// login. An admin can tick power -> Manage in the matrix to
// restore the old reach. v0.0.75: board read/write is full
// board admin — editor sees every icon incl. Delete/protect.
import { test, expect } from "../../fixtures";
import { createBoardPost, uid } from "../../fixtures";

test("editor sees the nav and the user menu on home", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#sidebar")).toBeVisible();
  await expect(page.locator(".user-menu")).toBeVisible();
  // The home board is shared by the whole run — other tests create
  // posts in it — so assert the seeded post is present, not an
  // exact count.
  await expect(page.locator("#board-list [data-post-id]")).not.toHaveCount(0);
  await expect(page.locator("#board-list .post-title", { hasText: "Welcome!" })).toHaveCount(1);
});

test("editor can create a board post through the UI", async ({ page }) => {
  const title = uid("PW Editor Post");
  await page.goto("/board");
  await page.locator("button", { hasText: "New post" }).click();
  await expect(page.locator("form.composer")).toBeVisible();
  await expect(page.locator(".editor .ProseMirror")).toBeVisible({ timeout: 10_000 });
  await page.fill("form.composer input[name='title']", title);
  await page.locator(".editor .ProseMirror").click();
  await page.keyboard.type("Written by the editor role.");
  await page.locator("form.composer button[type='submit']").click();
  await expect(page.locator("#board-list .post-title", { hasText: title })).toHaveCount(1);
});

test("editor editing a post sees Delete (board read/write = board admin, v0.0.75)", async ({ page, editorRequest }) => {
  const title = uid("PW Editor Delete");
  await createBoardPost(editorRequest, { title, author: "editor" });
  await page.goto("/board");
  const row = page.locator("#board-list [data-post-id]", { hasText: title }).first();
  await row.locator("button[title='Edit this post']").click();
  await expect(page.locator("form.composer")).toBeVisible();
  await expect(page.locator("form.composer button[data-action='delete-item']")).toHaveCount(1);
  // The row X delete shows too, and Clone is still offered.
  await expect(page.locator("form.composer button[data-action='clone-item']")).toHaveCount(1);
});

test("editor (power) cannot load Manage by default", async ({ page }) => {
  await page.goto("/admin/tree");
  // Power is Manage read-only since v0.0.74: bounced to login,
  // no Manage sections at all.
  await expect(page).toHaveURL(/\/login/);
  await expect(page.locator("[data-manage-nav]")).toHaveCount(0);
  await expect(page.locator("#shortcut-add-form")).toHaveCount(0);
});

test("editor cannot see the AD / DNS master switch", async ({ page }) => {
  await page.goto("/admin/tree");
  await expect(page.locator('#manage-site-form input[name="ad_tools_enabled"]')).toHaveCount(0);
});




