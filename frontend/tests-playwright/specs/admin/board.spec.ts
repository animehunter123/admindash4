

// Message Board as admin (admin project).
//
// New posts through the Tiptap composer, and drag reorder with the
// mouse (the v0.0.27 audit's cases, in Playwright form). Board
// order is server-side only — a reload must show the same order.
import { test, expect } from "../../fixtures";
import { createBoardPost, uid } from "../../fixtures";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postTitles(page: import("@playwright/test").Page): Promise<string[]> {
  return page.locator("#board-list [data-post-id] .post-title").evaluateAll((els) =>
    els.map((e) => (e.textContent ?? "").trim()),
  );
}

/** Mouse drag from one post's grip onto another post's row (node-harness style).
 *
 * The board is HTML5 DnD, and a drop ASKS FIRST (v0.0.24): the
 * shared confirm modal opens and the move only happens after
 * #confirm-ok. The harness parameters matter — 20 × 100ms, a
 * 100ms settle after mousedown, 150ms before mouseup — and the
 * drop point is the target row's top edge +5px ("before") or
 * bottom edge −5px ("after"), not the target grip's centre. A
 * plain mouse drag with no confirm left the order unchanged. */
async function dragPost(
  page: import("@playwright/test").Page,
  fromTitle: string,
  toTitle: string,
  opts: { position?: "before" | "after"; steps?: number; stepMs?: number } = {},
): Promise<void> {
  const { position = "before", steps = 20, stepMs = 100 } = opts;
  const row = (title: string) => page.locator("#board-list [data-post-id]", { hasText: title }).first();
  const gripBox = await row(fromTitle).locator(".post-drag").first().boundingBox();
  if (!gripBox) throw new Error(`no grip box for ${fromTitle}`);
  const from = { x: gripBox.x + gripBox.width / 2, y: gripBox.y + gripBox.height / 2 };
  const toRow = await row(toTitle).boundingBox();
  if (!toRow) throw new Error(`no row box for ${toTitle}`);
  const to =
    position === "before"
      ? { x: toRow.x + toRow.width / 2, y: toRow.y + 5 }
      : { x: toRow.x + toRow.width / 2, y: toRow.y + toRow.height - 5 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await sleep(100);
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await sleep(stepMs);
  }
  await sleep(150);
  await page.mouse.up();
  // The drop asks first — confirm the move if the modal opened.
  await sleep(300);
  const open = await page.evaluate(() => {
    const ok = document.getElementById("confirm-ok");
    const dlg = ok?.closest("dialog");
    return !!dlg && dlg.open;
  });
  if (open) {
    await page.click("#confirm-ok");
    await sleep(900);
  } else {
    await sleep(400);
  }
}

test("new post: composer → save → post appears and survives reload", async ({ page }) => {
  const title = uid("PW Board Post");
  await page.goto("/board");
  await page.locator("button", { hasText: "New post" }).click();
  await expect(page.locator("form.composer")).toBeVisible();
  // The editor is a lazy island: wait for Tiptap to replace it.
  await expect(page.locator(".editor .ProseMirror")).toBeVisible({ timeout: 10_000 });
  await page.fill("form.composer input[name='title']", title);
  await page.locator(".editor .ProseMirror").click();
  await page.keyboard.type("Body of the Playwright board post.");
  await page.locator("form.composer button[type='submit']").click();
  await expect(page.locator("#board-list .post-title", { hasText: title })).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#board-list .post-title", { hasText: title })).toHaveCount(1);
});

test("drag reorder: bottom post above the top, then a fast second drag", async ({
  page,
  adminRequest,
}) => {
  const a = uid("PW Drag A");
  const b = uid("PW Drag B");
  const c = uid("PW Drag C");
  await createBoardPost(adminRequest, { title: a });
  await createBoardPost(adminRequest, { title: b });
  await createBoardPost(adminRequest, { title: c });
  await page.goto("/board");
  await page.waitForSelector("#board-list [data-post-id]");
  // Newest first: C, B, A (+ the seeded Welcome post at the end).
  const before = await postTitles(page);
  expect(before.slice(0, 3)).toEqual([c, b, a]);
  // Drag 1 (slow): bottom of the three (A) above the top (C).
  await dragPost(page, a, c, { position: "before" });
  await expect
    .poll(async () => (await postTitles(page)).slice(0, 3), { timeout: 10_000 })
    .toEqual([a, c, b]);
  // Drag 2 (fast): A (now top) below B.
  await dragPost(page, a, b, { position: "after", steps: 5, stepMs: 20 });
  await expect
    .poll(async () => (await postTitles(page)).slice(0, 3), { timeout: 10_000 })
    .toEqual([c, b, a]);
  // Server-side order: a reload shows the same order.
  await page.reload();
  expect((await postTitles(page)).slice(0, 3)).toEqual([c, b, a]);
});

test("admin can delete their own post from the edit composer", async ({ page, adminRequest }) => {
  const title = uid("PW Delete Me");
  await createBoardPost(adminRequest, { title });
  await page.goto("/board");
  const row = page.locator("#board-list [data-post-id]", { hasText: title }).first();
  await row.locator("button[title='Edit this post']").click();
  await expect(page.locator("form.composer")).toBeVisible();
  await expect(page.locator("form.composer button[data-action='delete-item']")).toBeVisible();
  await page.locator("form.composer button[data-action='delete-item']").click();
  // Delete asks in the shared confirm modal.
  await expect(page.locator("#confirm-modal")).toHaveJSProperty("open", true);
  await page.locator("#confirm-ok").click();
  await expect(page.locator("#board-list .post-title", { hasText: title })).toHaveCount(0);
});




