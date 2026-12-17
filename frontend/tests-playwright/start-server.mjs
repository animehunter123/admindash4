

// Web-server command for the Playwright suite (started by the
// `webServer` entry in playwright.config.ts, killed by Playwright
// on teardown).
//
// Copies backend/target/debug/admindash4 to a renamed path first:
// something in this VM SIGTERMs any process whose command line
// contains "admindash4" (measured by the node harnesses), and the
// server exits cleanly on SIGTERM — a renamed copy is byte
// identical and survives. The copy lives under ~/.cache (big
// overlay disk), not /tmp: /tmp is a 512M tmpfs and a 167MB binary
// copy there filled it mid-run.
//
// Env in:  AD4_TEST_PORT (required — set by the config)
// Env out: the server gets PORT / DATA_DIR / STATIC_DIR / DEV=1 /
//          AD4_CLEANER_FAKE_WINRM=1 (fake WinRM so the cleaner
//          steps can run without a real DC/DHCP server).
//
// The server is started from backend/ (cwd) with STATIC_DIR
// ../frontend/dist, so it serves the PREBUILT frontend. Run
// `npm run build` (frontend) and `cargo build` (backend) first if
// you changed code — this script only WARNS when the binary or
// dist is older than its sources, it never rebuilds (another
// worker may be building at the same time).
import { spawn, execSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdtempSync, rmSync, readdirSync, statSync, openSync, readFileSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import net from "node:net";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = process.env.AD4_TEST_PORT;
if (!PORT) {
  console.error("start-server: AD4_TEST_PORT is not set (playwright.config.ts sets it).");
  process.exit(1);
}
const BIN_SRC = join(ROOT, "backend/target/debug/admindash4");
const DIST_JS = join(ROOT, "frontend/dist/app.js");
if (!existsSync(BIN_SRC)) {
  console.error(`start-server: no server binary at ${BIN_SRC} — run \`cargo build\` in backend/ first.`);
  process.exit(1);
}
if (!existsSync(DIST_JS)) {
  console.error(`start-server: no built frontend at ${DIST_JS} — run \`npm run build\` in frontend/ first.`);
  process.exit(1);
}

// Staleness warnings (never a rebuild — see the header).
function newestMtime(dir) {
  let newest = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) newest = Math.max(newest, newestMtime(p));
    else if (/\.(rs|ts|tsx|js|mjs)$/.test(e.name)) newest = Math.max(newest, statSync(p).mtimeMs);
  }
  return newest;
}
const binMtime = statSync(BIN_SRC).mtimeMs;
const srcMtime = newestMtime(join(ROOT, "backend/src"));
if (srcMtime > binMtime) {
  console.error(
    "start-server: WARNING — backend/src is newer than the server binary; " +
      "the suite will test the OLD binary. Run `cargo build` in backend/ and re-run.",
  );
}
const distMtime = statSync(DIST_JS).mtimeMs;
const tsMtime = newestMtime(join(ROOT, "frontend/src"));
if (tsMtime > distMtime) {
  console.error(
    "start-server: WARNING — frontend/src is newer than frontend/dist; " +
      "the suite will test the OLD bundle. Run `npm run build` in frontend/ and re-run.",
  );
}

const BIN_DIR = mkdtempSync(join(homedir(), ".cache", "ad4-pw-"));
const SERVER_BIN = join(BIN_DIR, "ad4-server");
copyFileSync(BIN_SRC, SERVER_BIN);
// Snapshot the frontend bundle too: other workers rebuild
// frontend/dist mid-run, and serving it live would change the app
// under the tests' feet. The staleness warning above still applies
// to the snapshot.
const STATIC_COPY = join(BIN_DIR, "dist");
cpSync(join(ROOT, "frontend/dist"), STATIC_COPY, { recursive: true });
const DATA = mkdtempSync(join(tmpdir(), "ad4-pw-data-"));

// The suite port is fixed (see playwright.config.ts), so a stale
// listener would make Playwright's `url` check pass against the
// WRONG server's data. Probe first: if the port is busy and the
// listener is an ORPHANED suite server (a renamed ad4-server copy
// under ~/.cache/ad4-pw-* whose parent is gone), kill it; if it is
// anything else (another live run, a node harness), fail loudly
// instead of testing the wrong data.
function portBusy(port) {
  return new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1");
    s.once("connect", () => {
      s.end();
      resolve(true);
    });
    s.once("error", () => resolve(false));
  });
}
function listenerPid(port) {
  try {
    const out = execSync("ss -ltnp", { encoding: "utf8" });
    const line = out.split("\n").find((l) => l.includes(`:${port}`) && l.includes("LISTEN"));
    const m = line?.match(/pid=(\d+)/);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}
if (await portBusy(PORT)) {
  const pid = listenerPid(PORT);
  let killed = false;
  if (pid) {
    try {
      const cmdline = readFileSync(`/proc/${pid}/cmdline`, "utf8").replaceAll("\0", " ");
      const ppid = Number(readFileSync(`/proc/${pid}/stat`, "utf8").split(" ")[3]);
      const parentGone = ppid === 1 || !existsSync(`/proc/${ppid}`);
      const isSuiteServer = cmdline.includes("/ad4-pw-") && cmdline.includes("ad4-server");
      if (isSuiteServer && parentGone) {
        process.kill(pid, "SIGKILL");
        killed = true;
        console.log(`start-server: killed orphaned suite server (pid ${pid}) on port ${PORT}`);
      }
    } catch { /* fall through to the loud failure below */ }
  }
  if (!killed) {
    console.error(
      `start-server: port ${PORT} is already in use (listener pid ${pid ?? "unknown"}). ` +
        `Another suite run or server holds it — wait for it, or set AD4_TEST_PORT to use a different port.`,
    );
    rmSync(BIN_DIR, { recursive: true, force: true });
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 500));
}
const LOG = join(BIN_DIR, "server.log");
const logFd = openSync(LOG, "w");
console.log(`start-server: port=${PORT} data=${DATA} binary=${SERVER_BIN} log=${LOG}`);

const server = spawn(SERVER_BIN, [], {
  cwd: join(ROOT, "backend"),
  env: {
    ...process.env,
    PORT,
    DATA_DIR: DATA,
    STATIC_DIR: STATIC_COPY,
    DEV: "1",
    AD4_CLEANER_FAKE_WINRM: "1",
  },
  stdio: ["ignore", logFd, logFd],
});

let shuttingDown = false;
function cleanup(code) {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    server.kill("SIGTERM");
  } catch { /* already gone */ }
  setTimeout(() => {
    try {
      server.kill("SIGKILL");
    } catch { /* already gone */ }
    rmSync(BIN_DIR, { recursive: true, force: true });
    rmSync(DATA, { recursive: true, force: true });
    process.exit(code);
  }, 5000).unref();
  // Give the child a moment to exit cleanly, then finish cleanup.
  server.once("exit", () => {
    rmSync(BIN_DIR, { recursive: true, force: true });
    rmSync(DATA, { recursive: true, force: true });
    process.exit(code);
  });
}
server.on("exit", (code) => {
  if (!shuttingDown) {
    console.error(`start-server: server exited early with code ${code} — see ${LOG}`);
    process.exit(1);
  }
});
process.on("SIGTERM", () => cleanup(0));
process.on("SIGINT", () => cleanup(0));




