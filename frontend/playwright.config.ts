

// Playwright config for admindash4 (v0.0.29).
//
// Run:  cd frontend && npm run test:playwright        (headless, this VM)
//       cd frontend && npm run test:playwright:headed  (headed, needs a display)
//       npx playwright test specs/admin/board.spec.ts   (one file)
//       npx playwright test --grep "login modal"       (one area)
//
// The suite is SELF-CONTAINED: it starts its own server per run
// (see tests-playwright/start-server.mjs) on a random port, with a
// fresh temp DATA_DIR seeded from backend/seed/admindash4.json, and
// kills it afterwards. Set AD4_BASE_URL to point the suite at an
// already-running server instead (the webServer is then skipped —
// only do that against a scratch server: the tests CREATE posts,
// nodes, shortcuts and toggle global switches).
//
// Browser binary: `npx playwright install chromium` cannot reach
// the Playwright CDN from this VM (npm works, the browser download
// does not), so the config reuses the real Chrome from the
// puppeteer cache — the same binary the node harnesses in
// frontend/tests/ launch — falling back to the cached Playwright
// headless shell. See tests-playwright/README.md.
import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// The suite's port is FIXED (10099) on purpose. Playwright
// evaluates this config twice per run and a per-evaluation random
// port diverges (measured: the webServer listened on 10780 while
// the tests used 10535). A fixed port cannot diverge; the
// start-server script owns the stale-server hazard instead (it
// probes the port first and kills an orphaned suite server, or
// fails loudly if something else holds it). AD4_TEST_PORT pins a
// different port for a concurrent run.
const PORT = Number(process.env.AD4_TEST_PORT ?? 10099);
const BASE_URL = process.env.AD4_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const EXTERNAL_SERVER = Boolean(process.env.AD4_BASE_URL);

// npx playwright install cannot download here, so reuse a cached
// Chromium. Prefer the full Chrome from the puppeteer cache (it
// supports headed mode too); the Playwright headless shell is the
// fallback (headless only). Undefined = Playwright's default
// lookup (works on a machine where `npx playwright install` ran).
function pickChromium(): string | undefined {
  const candidates = [
    join(homedir(), ".cache/puppeteer/chrome/linux-157.0.8103.78/chrome-linux64/chrome"),
    join(
      homedir(),
      ".cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
    ),
  ];
  return candidates.find((p) => existsSync(p));
}

export default defineConfig({
  testDir: "./tests-playwright",
  // One worker: every test shares ONE server and ONE data dir, and
  // several tests toggle GLOBAL switches (cleaner master/AD/own
  // switches, apps visibility). Parallel workers would race those
  // toggles against each other. Serial is slower but honest; if
  // the suite ever gets per-worker servers, raise this.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./tests-playwright/global.setup.ts",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: pickChromium(),
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  },
  // Self-contained by default; skipped when AD4_BASE_URL is set.
  webServer: EXTERNAL_SERVER
    ? undefined
    : {
        command: "node tests-playwright/start-server.mjs",
        url: `${BASE_URL}/`,
        reuseExistingServer: false,
        timeout: 60_000,
        env: { AD4_TEST_PORT: String(PORT) },
      },
  projects: [
    {
      name: "admin",
      testMatch: "specs/admin/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "tests-playwright/.auth/admin.json",
      },
    },
    {
      name: "editor",
      testMatch: "specs/editor/**/*.spec.ts",
      use: {
        ...devices["Desktop Chrome"],
        storageState: "tests-playwright/.auth/editor.json",
      },
    },
    {
      name: "public",
      testMatch: "specs/public/**/*.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});




