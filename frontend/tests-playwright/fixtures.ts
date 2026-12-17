

// Shared fixtures + helpers for the Playwright suite.
//
// `test` here is the base test with three API fixtures:
//   - adminRequest  — APIRequestContext logged in as admin/admin
//   - editorRequest — APIRequestContext logged in as editor/editor
//   - anonRequest   — APIRequestContext with no session
// `page` itself is already the project's role (admin/editor/public
// storage state from global.setup.ts), so `page.request` is authed
// as that role too. Use the *Request fixtures when a test needs a
// DIFFERENT role than its project (e.g. a public test seeding data
// as admin).
import { test as baseTest, expect } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";

export { expect };

type Role = "admin" | "editor";

async function loginRequest(
  baseURL: string | undefined,
  username: string,
  password: string,
): Promise<APIRequestContext> {
  const { request } = await import("@playwright/test");
  const ctx = await request.newContext({ baseURL });
  const res = await ctx.post("/login", { form: { username, password } });
  if (res.status() !== 200 && res.status() !== 303) {
    throw new Error(`fixtures: login as ${username} failed (${res.status()})`);
  }
  return ctx;
}

export const test = baseTest.extend<{
  adminRequest: APIRequestContext;
  editorRequest: APIRequestContext;
  anonRequest: APIRequestContext;
}>({
  adminRequest: async ({ baseURL }, use) => {
    const ctx = await loginRequest(baseURL, "admin", "admin");
    await use(ctx);
    await ctx.dispose();
  },
  editorRequest: async ({ baseURL }, use) => {
    const ctx = await loginRequest(baseURL, "editor", "editor");
    await use(ctx);
    await ctx.dispose();
  },
  anonRequest: async ({ baseURL }, use) => {
    const { request } = await import("@playwright/test");
    const ctx = await request.newContext({ baseURL });
    await use(ctx);
    await ctx.dispose();
  },
});

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** Unique suffix so tests never collide on titles/keys. */
export function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Read the text of the most recent toast (empty string if none). */
export async function toastText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const toasts = [...document.querySelectorAll("#toasts .toast")];
    return toasts.length ? (toasts[toasts.length - 1].textContent ?? "") : "";
  });
}

/** Wait until a toast matching `re` appears. */
export async function expectToast(page: Page, re: RegExp, timeout = 10_000): Promise<void> {
  await expect
    .poll(async () => toastText(page), { timeout })
    .toMatch(re);
}

// ---------------------------------------------------------------------------
// Login / logout through the UI
// ---------------------------------------------------------------------------

/** Open the login modal with `\`, fill it, submit, wait for the user menu. */
export async function loginViaModal(page: Page, username: string, password: string): Promise<void> {
  await page.keyboard.press("\\");
  await expect(page.locator("#login-modal")).toBeVisible();
  await expect(page.locator("#login-modal")).toHaveJSProperty("open", true);
  await page.fill("#login-modal input[name='username']", username);
  await page.fill("#login-modal input[name='password']", password);
  await page.keyboard.press("Enter");
  await expect(page.locator(".user-menu")).toBeVisible({ timeout: 10_000 });
}

/** Log out via the user menu (top bar in top mode, sidebar in left mode). */
export async function logoutViaMenu(page: Page): Promise<void> {
  const inTop = await page.evaluate(() => document.body.classList.contains("nav-top"));
  const menu = page.locator(inTop ? "header.topbar .user-menu" : "#sidebar .user-menu").first();
  await menu.evaluate((el: HTMLDetailsElement) => {
    el.open = true;
  });
  const logoutBtn = menu.locator(".user-menu-body button[type='submit']");
  await logoutBtn.click();
  await expect(page.locator(".user-menu")).toHaveCount(0);
}

// ---------------------------------------------------------------------------
// Seeding through the API (each call asserts its own success)
// ---------------------------------------------------------------------------

export interface SeedNodeOpts {
  title: string;
  url: string;
  /** "bookmarks" (default) or "admin" (the Administrative tree). */
  tree?: "bookmarks" | "admin";
  newWindow?: boolean;
  /** Parent node id (to nest under a folder). */
  parent?: string;
  comments?: string;
  secret?: string;
}

/**
 * Create a nav node via POST /admin/nodes (needs an editor-or-better
 * context). Returns the new node's id (X-EU-Node-Id header).
 */
export async function seedNode(req: APIRequestContext, opts: SeedNodeOpts): Promise<string> {
  const form: Record<string, string> = {
    title: opts.title,
    url: opts.url,
    in_navbar: "on",
    in_cards: "on",
  };
  if (opts.newWindow) form.new_window = "on";
  if (opts.parent) form.parent = opts.parent;
  if (opts.comments) form.comments = opts.comments;
  if (opts.secret) form.secret = opts.secret;
  const q = opts.tree === "admin" ? "?tree=admin" : "";
  const res = await req.post(`/admin/nodes${q}`, { form });
  expect(res.status(), `seedNode ${opts.title}`).toBeLessThan(300);
  return res.headers()["x-eu-node-id"] ?? "";
}

/** Create a Message Board post via POST /panels/board/posts. */
export async function createBoardPost(
  req: APIRequestContext,
  opts: { title: string; author?: string; html?: string },
): Promise<void> {
  const res = await req.post("/panels/board/posts", {
    form: {
      author: opts.author ?? "pw-admin",
      title: opts.title,
      html: opts.html ?? `<p>Body for ${opts.title}.</p>`,
    },
  });
  expect(res.status(), `createBoardPost ${opts.title}`).toBeLessThan(300);
}

/** Create a CopyPasta note via POST /copypasta/notes. */
export async function createCopyNote(
  req: APIRequestContext,
  opts: { title: string; content: string },
): Promise<string> {
  const res = await req.post("/copypasta/notes", {
    form: { title: opts.title, content: opts.content, language: "plaintext", expires_hours: "0" },
  });
  expect(res.status(), `createCopyNote ${opts.title}`).toBeLessThan(300);
  // The list endpoint is not public; the id is read back from the page.
  return opts.title;
}

/** The CopyPasta card for a note, matched by its full title.
 *
 * The card's visible name is `trunc_name(title, 25)`, so matching
 * by visible text (`hasText`) silently fails for any title longer
 * than 25 characters — the anon test's "PW Anon Note-…" (27 chars)
 * never matched, while the admin tests passed by luck (exactly 25).
 * `data-cp-title` carries the full title. */
export function cpCard(page: Page, title: string) {
  return page.locator(`.cp-item[data-cp-title="${title}"]`);
}

// ---------------------------------------------------------------------------
// Manage forms through the API (parse the live form, re-POST it)
//
// update_site / update_apps rewrite from the submitted fields, so a
// partial POST would silently turn everything else OFF. These helpers
// GET /admin/tree, take the form's current values, change ONE thing
// and POST the whole form back — the same round-trip a browser does.
// ---------------------------------------------------------------------------

/** Parse one <form action="..."> out of Manage HTML into name → value. */
export function parseManageForm(html: string, action: string): Record<string, string> {
  const formRe = new RegExp(`<form[^>]*action="${action.replace("/", "\\/")}"[^>]*>([\\s\\S]*?)</form>`);
  const m = html.match(formRe);
  if (!m) throw new Error(`fixtures: no form with action ${action} in Manage HTML`);
  const body = m[1];
  const fields: Record<string, string> = {};
  for (const inp of body.matchAll(/<input[^>]*>/g)) {
    const tag = inp[0];
    const name = /name="([^"]+)"/.exec(tag)?.[1];
    if (!name) continue;
    const type = /type="([^"]+)"/.exec(tag)?.[1] ?? "text";
    const value = /value="([^"]*)"/.exec(tag)?.[1] ?? "";
    if (type === "checkbox" || type === "radio") {
      // Only the checked one submits. A present-but-empty value is
      // a REAL value (the navbar-position radio's "" = "same as
      // visitors") — never default it to "1". A checkbox with no
      // value attribute at all submits "on" (the browser default).
      if (/\bchecked\b/.test(tag)) fields[name] = /value=/.test(tag) ? value : "on";
    } else {
      fields[name] = value;
    }
  }
  for (const sel of body.matchAll(/<select[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const selected = /<option[^>]*selected[^>]*value="([^"]*)"/.exec(sel[2]);
    const first = /<option[^>]*value="([^"]*)"/.exec(sel[2]);
    fields[sel[1]] = selected?.[1] ?? first?.[1] ?? "";
  }
  for (const ta of body.matchAll(/<textarea[^>]*name="([^"]+)"[^>]*>([\s\S]*?)<\/textarea>/g)) {
    fields[ta[1]] = ta[2];
  }
  return fields;
}

async function manageHtml(req: APIRequestContext): Promise<string> {
  const res = await req.get("/admin/tree");
  expect(res.status(), "GET /admin/tree").toBe(200);
  return res.text();
}

/**
 * The v0.0.29 §1 master switch (ad.ad_tools_enabled). Lives in the
 * `ad` section but its checkbox is on the Manage Site form
 * (POST /admin/site). Off by default on a fresh install; while off,
 * /admin/ad and /dns-dhcp-cleaner are hidden entirely, even for admins.
 */
export async function setMasterSwitch(req: APIRequestContext, on: boolean): Promise<void> {
  const fields = parseManageForm(await manageHtml(req), "/admin/site");
  if (on) fields.ad_tools_enabled = "1";
  else delete fields.ad_tools_enabled;
  const res = await req.post("/admin/site", { form: fields });
  expect(res.status(), "POST /admin/site (master switch)").toBeLessThan(300);
}

/** Any other Site-form checkbox, by name — same whole-form
 * round-trip as setMasterSwitch (e.g. `allow_saved_theme`). */
export async function setSiteCheckbox(
  req: APIRequestContext,
  name: string,
  on: boolean,
): Promise<void> {
  const fields = parseManageForm(await manageHtml(req), "/admin/site");
  if (on) fields[name] = "1";
  else delete fields[name];
  const res = await req.post("/admin/site", { form: fields });
  expect(res.status(), `POST /admin/site (${name})`).toBeLessThan(300);
}

/** The AD page's own "Enable DNS/DHCP Cleaner" switch (POST /admin/ad). */
export async function setAdCleanerSwitch(req: APIRequestContext, on: boolean): Promise<void> {
  const form: Record<string, string> = {
    domain: "example.local",
    username: "",
    password: "",
    enabled: "on",
  };
  if (on) form.cleaner_enabled = "on";
  const res = await req.post("/admin/ad", { form });
  expect(res.status(), "POST /admin/ad (cleaner switch)").toBeLessThan(300);
}

/** The cleaner's own "Enable cleaner" switch (POST its Settings API). */
export async function setCleanerOwnSwitch(req: APIRequestContext, on: boolean): Promise<void> {
  const cfgRes = await req.get("/dns-dhcp-cleaner/api/config");
  expect(cfgRes.status(), "GET cleaner config").toBe(200);
  const cfg = await cfgRes.json();
  cfg.enabled = on;
  const res = await req.post("/dns-dhcp-cleaner/api/config", {
    data: cfg,
    headers: { "Content-Type": "application/json" },
  });
  expect(res.status(), "POST cleaner config").toBeLessThan(300);
}

/**
 * Turn an app's three visibility boxes on/off (POST /admin/apps).
 * Every other app's boxes are preserved from the live form.
 */
export async function setAppVisibility(
  req: APIRequestContext,
  appId: string,
  vis: { home: boolean; navAnon: boolean; navLoggedIn: boolean },
): Promise<void> {
  const fields = parseManageForm(await manageHtml(req), "/admin/apps");
  const keys = { home: `home_${appId}`, navAnon: `nav_anon_${appId}`, navLoggedIn: `nav_loggedin_${appId}` };
  for (const [want, key] of [
    [vis.home, keys.home],
    [vis.navAnon, keys.navAnon],
    [vis.navLoggedIn, keys.navLoggedIn],
  ] as const) {
    if (want) fields[key] = "1";
    else delete fields[key];
  }
  const res = await req.post("/admin/apps", { form: fields });
  expect(res.status(), `POST /admin/apps (${appId})`).toBeLessThan(300);
}

// ---------------------------------------------------------------------------
// Cleaner API (v0.0.29 flow: fetch baseline halves, then run steps)
// ---------------------------------------------------------------------------

/** POST /dns-dhcp-cleaner/api/fetch {kind} — one baseline half. */
export async function fetchBaseline(req: APIRequestContext, kind: "dns" | "dhcp"): Promise<Record<string, unknown>> {
  const res = await req.post("/dns-dhcp-cleaner/api/fetch", { data: { kind } });
  expect(res.status(), `fetch baseline ${kind}`).toBe(200);
  return res.json();
}

/** POST /api/run {step} and poll the job until it finishes. */
export async function runCleanerStep(req: APIRequestContext, step: number): Promise<Record<string, unknown>> {
  const res = await req.post("/dns-dhcp-cleaner/api/run", { data: { step } });
  expect(res.status(), `run cleaner step ${step}`).toBe(200);
  const { job_id: jobId } = await res.json();
  expect(jobId, "job_id").toBeTruthy();
  const deadline = Date.now() + 60_000;
  for (;;) {
    const jobRes = await req.get(`/dns-dhcp-cleaner/api/jobs/${jobId}`);
    expect(jobRes.status(), "poll cleaner job").toBe(200);
    const job = await jobRes.json();
    if (job.status === "done" || job.status === "failed" || job.status === "error") return job;
    if (Date.now() > deadline) throw new Error(`cleaner step ${step} job ${jobId} never finished`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Step 3 dry-run → {dry_run_id, planned[], counts}. */
export async function step3DryRun(req: APIRequestContext): Promise<Record<string, any>> {
  const res = await req.post("/dns-dhcp-cleaner/api/step3/dry-run", { data: {} });
  expect(res.status(), "step 3 dry-run").toBe(200);
  return res.json();
}

/** Step 3 execute — typed_scope is the distinct planned scopes joined with ", ". */
export async function step3Execute(
  req: APIRequestContext,
  dryRunId: string,
  typedScope: string,
): Promise<Record<string, any>> {
  const res = await req.post("/dns-dhcp-cleaner/api/step3/execute", {
    data: { dry_run_id: dryRunId, typed_scope: typedScope, backup_confirmed: true },
  });
  expect(res.status(), "step 3 execute").toBe(200);
  return res.json();
}




