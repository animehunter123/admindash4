

// Global setup: runs once per suite run, AFTER the webServer is
// up (Playwright starts webServer before globalSetup). Logs in as
// admin + editor through the real POST /login and saves the
// sessions as storage states, so the admin/editor projects start
// already logged in. The seeded users come from
// backend/seed/admindash4.json: admin/admin (admin),
// editor/editor (editor).
import { request } from "@playwright/test";
import type { FullConfig } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AUTH_DIR = join(dirname(fileURLToPath(import.meta.url)), ".auth");

async function waitForServer(baseURL: string) {
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      const r = await fetch(`${baseURL}/`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    if (Date.now() > deadline) throw new Error(`global.setup: server never came up at ${baseURL}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}

async function loginAs(baseURL: string, username: string, password: string, file: string) {
  const ctx = await request.newContext({ baseURL });
  try {
    const res = await ctx.post("/login", { form: { username, password } });
    if (res.status() !== 200 && res.status() !== 303) {
      throw new Error(`global.setup: login as ${username} failed with ${res.status()}`);
    }
    // Prove the session works: the logged-in home page has a Log out button.
    const home = await ctx.get("/");
    const body = await home.text();
    if (!body.includes("Log out")) {
      throw new Error(`global.setup: login as ${username} got no session (home has no Log out button)`);
    }
    await ctx.storageState({ path: file });
  } finally {
    await ctx.dispose();
  }
}

export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL as string;
  await waitForServer(baseURL);
  mkdirSync(AUTH_DIR, { recursive: true });
  await loginAs(baseURL, "admin", "admin", join(AUTH_DIR, "admin.json"));
  await loginAs(baseURL, "editor", "editor", join(AUTH_DIR, "editor.json"));
}




