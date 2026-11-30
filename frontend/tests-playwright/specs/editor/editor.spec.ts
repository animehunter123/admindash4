// Editor role (editor project, editor/editor).
//
// Editors can edit content (board posts, nodes, shortcuts) but
// cannot touch admin-only Manage sections, the AD/DNS master
// switch, or admin-only buttons (board Delete).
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

test("editor editing a post sees no Delete button (admin-only)", async ({ page, editorRequest }) => {
  const title = uid("PW Editor NoDelete");
  await createBoardPost(editorRequest, { title, author: "editor" });
  await page.goto("/board");
  const row = page.locator("#board-list [data-post-id]", { hasText: title }).first();
  await row.locator("button[title='Edit this post']").click();
  await expect(page.locator("form.composer")).toBeVisible();
  await expect(page.locator("form.composer button[data-action='delete-item']")).toHaveCount(0);
  // Clone is still offered to editors.
  await expect(page.locator("form.composer button[data-action='clone-item']")).toHaveCount(1);
});

test("editor loads Manage but admin-only sections are absent", async ({ page }) => {
  await page.goto("/admin/tree");
  // Editors DO get the main sections…
  for (const section of ["manage-pages", "manage-tree", "manage-site", "manage-users"]) {
    await expect(page.locator(`[data-manage-nav="${section}"]`)).toHaveCount(1);
  }
  // …but not backup/disk, and not the shortcut-add form.
  await expect(page.locator('[data-manage-nav="manage-backup"]')).toHaveCount(0);
  await expect(page.locator('[data-manage-nav="manage-disk"]')).toHaveCount(0);
  await expect(page.locator("#shortcut-add-form")).toHaveCount(0);
});

test("editor cannot see the AD / DNS master switch", async ({ page }) => {
  await page.goto("/admin/tree");
  await expect(page.locator('#manage-site-form input[name="ad_tools_enabled"]')).toHaveCount(0);
});
