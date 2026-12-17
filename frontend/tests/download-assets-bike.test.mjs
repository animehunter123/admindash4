

// download-assets + check-icons — the "bike" failure (v0.0.36).
//
// Lock pasted a download-assets.sh run that FAILED on "bike" while
// every other icon downloaded fine, then kept the old 186-symbol
// sprite and warned about an "offline run with no icon files?" —
// even though the run was not offline at all.
//
// Root cause (verified against Lucide upstream, 2026-12-01): Lucide
// renamed icons/bike.svg to icons/person-cycling.svg on main in
// PR #5340 (2026-11-30, "added consistent `person-*` icon group"),
// so the script's fetch of .../main/icons/bike.svg is a real 404 —
// not a transient network failure. The fix is an upstream_name()
// mapping (bike -> person-cycling), like home -> house before it.
//
// What this harness covers, with no network and no browser — the
// script runs against a scratch copy of the tree and a local HTTP
// server standing in for Lucide (LUCIDE_BASE_URL), so a missing or
// renamed icon can be simulated exactly:
//
//   1. rename mapping: upstream has person-cycling.svg but no
//      bike.svg -> bike downloads fine, exit 0, no FAILED/WARNING.
//   2. failed download (HTTP 404): bike has no file -> the script
//      does NOT retry a 404, keeps the old sprite byte-identical,
//      exits non-zero, and the warning names the icon, says whether
//      it is referenced by the code, and whether the kept sprite
//      still contains it. The misleading "offline run" guess must
//      not appear anywhere in the output.
//   3. transient failure (HTTP 500 twice, then 200): the script
//      retries with backoff and succeeds.
//   4. check-icons gate: with the icon files deleted (sprite intact)
//      the check FAILS — the v0.0.36 gap, where a sprite-only check
//      passed on a tree that could not rebuild anything. Same for a
//      missing/invalid favicon.png and a missing sprite. Restored
//      files pass.
//
// Run: node frontend/tests/download-assets-bike.test.mjs
//   (from the project root; runs the real scripts from a scratch
//   copy under the OS temp dir, so the real tree is never touched.
//   Takes a few minutes: each download-assets run fetches all 186
//   icons, one curl per icon.)
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;

// NOTE: this VM SIGTERMs any process whose command line contains
// "admindash4" — the scratch tree lives under a "dl-assets-" prefix
// and the scripts are invoked by their temp path, so no spawned
// command line ever contains it.
const SCRATCH = mkdtempSync(join(tmpdir(), "dl-assets-"));
const servers = [];
process.on("exit", () => {
  for (const s of servers) { try { s.kill("SIGTERM"); } catch { /* gone */ } }
  try { rmSync(SCRATCH, { recursive: true, force: true }); } catch { /* gone */ }
});

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!cond) failures++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The upstream renames download-assets.sh knows about (must match
// upstream_name() in the script — the fake upstream is built from
// these, so a drift between the two fails test 1).
function upstreamName(name) {
  switch (name) {
    case "home": return "house";
    case "trash-2": return "trash";
    case "filter": return "funnel";
    case "bike": return "person-cycling";
    default: return name;
  }
}

function manifestNames() {
  return readFileSync(join(ROOT, "frontend/static/icons/manifest.txt"), "utf-8")
    .split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function copyTree() {
  // A scratch copy of just what the scripts read: the scripts
  // themselves, the icon files + manifest + sprite + favicons, and
  // the source files check-icons.sh / is_referenced() grep.
  const tree = mkdtempSync(join(SCRATCH, "tree-"));
  mkdirSync(join(tree, "scripts"), { recursive: true });
  for (const f of ["check-icons.sh", "download-assets.sh", "make-favicon.py"]) {
    copyFileSync(join(ROOT, "scripts", f), join(tree, "scripts", f));
  }
  const iconsDir = join(tree, "frontend/static/icons");
  mkdirSync(iconsDir, { recursive: true });
  for (const f of readdirSync(join(ROOT, "frontend/static/icons"))) {
    copyFileSync(join(ROOT, "frontend/static/icons", f), join(iconsDir, f));
  }
  copyFileSync(join(ROOT, "frontend/static/icons.svg"), join(tree, "frontend/static/icons.svg"));
  copyFileSync(join(ROOT, "frontend/static/favicon.ico"), join(tree, "frontend/static/favicon.ico"));
  copyFileSync(join(ROOT, "frontend/static/favicon.png"), join(tree, "frontend/static/favicon.png"));
  mkdirSync(join(tree, "frontend/src/apps"), { recursive: true });
  copyFileSync(join(ROOT, "frontend/src/icons.ts"), join(tree, "frontend/src/icons.ts"));
  copyFileSync(join(ROOT, "frontend/src/apps/copypasta.ts"), join(tree, "frontend/src/apps/copypasta.ts"));
  mkdirSync(join(tree, "backend/src/apps/copypasta"), { recursive: true });
  copyFileSync(join(ROOT, "backend/src/apps/copypasta/mod.rs"), join(tree, "backend/src/apps/copypasta/mod.rs"));
  return tree;
}

// Fake Lucide upstream: every manifest icon under its UPSTREAM name.
// `omit` is a set of upstream names to leave out (simulating a
// rename/removal); the server 404s anything it does not have.
function buildUpstream(omit = new Set()) {
  const dir = mkdtempSync(join(SCRATCH, "upstream-"));
  for (const name of manifestNames()) {
    const up = upstreamName(name);
    if (omit.has(up)) continue;
    copyFileSync(join(ROOT, "frontend/static/icons", `${name}.svg`), join(dir, `${up}.svg`));
  }
  return dir;
}

// The fake upstream runs as a SEPARATE node process: the harness
// blocks in spawnSync while the script downloads, so an in-process
// server would never get to answer (its event loop is blocked).
// `behaviors` maps a file name to { failTimes, failCode }: the first
// `failTimes` requests for it answer with `failCode` instead of the
// file, so a transient upstream failure can be simulated.
let serverSeq = 0;
const SERVER_SCRIPT = `
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2];
const portFile = process.argv[3];
const behaviors = JSON.parse(process.argv[4] || "{}");
const counts = {};
const server = createServer((req, res) => {
  const name = decodeURIComponent(req.url).replace(/^\\//, "");
  if (name === "__counts__") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify(counts));
    return;
  }
  counts[name] = (counts[name] || 0) + 1;
  const b = behaviors[name];
  if (b && counts[name] <= b.failTimes) {
    res.writeHead(b.failCode, { "content-type": "text/plain" });
    res.end("simulated HTTP " + b.failCode + "\\n");
    return;
  }
  const file = join(dir, name);
  if (!existsSync(file) || name.includes("..")) {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found\\n");
    return;
  }
  res.writeHead(200, { "content-type": "image/svg+xml" });
  res.end(readFileSync(file));
});
server.listen(0, "127.0.0.1", () => {
  writeFileSync(portFile, JSON.stringify({ port: server.address().port }));
});
`;
async function serveUpstream(dir, behaviors = {}) {
  serverSeq += 1;
  const serverFile = join(SCRATCH, `upstream-server-${serverSeq}.mjs`);
  const portFile = join(SCRATCH, `upstream-port-${serverSeq}.json`);
  writeFileSync(serverFile, SERVER_SCRIPT);
  const child = spawn("node", [serverFile, dir, portFile, JSON.stringify(behaviors)], {
    stdio: "ignore",
  });
  servers.push(child);
  let port = 0;
  for (let i = 0; i < 100; i++) {
    await sleep(100);
    if (existsSync(portFile)) {
      port = JSON.parse(readFileSync(portFile, "utf-8")).port;
      break;
    }
    if (child.exitCode !== null) throw new Error("upstream server exited early");
  }
  if (!port) throw new Error("upstream server did not report a port");
  return {
    port,
    stop() { child.kill("SIGTERM"); },
    async counts() {
      const r = await fetch(`http://127.0.0.1:${port}/__counts__`);
      return r.json();
    },
  };
}

function runScript(tree, script, env = {}) {
  return spawnSync("bash", [join(tree, "scripts", script)], {
    cwd: tree,
    env: { ...process.env, ...env },
    encoding: "utf-8",
    timeout: 300_000,
  });
}

function spriteSymbols(tree) {
  const text = readFileSync(join(tree, "frontend/static/icons.svg"), "utf-8");
  return (text.match(/<symbol /g) || []).length;
}

// --- test 4: the check-icons gate (v0.0.36 gap) ----------------------
{
  const tree = copyTree();
  const iconsDir = join(tree, "frontend/static/icons");
  const sprite = join(tree, "frontend/static/icons.svg");
  const faviconPng = join(tree, "frontend/static/favicon.png");

  let r = runScript(tree, "check-icons.sh");
  check("check-icons: all present passes", r.status === 0, (r.stdout || "").trim());

  for (const f of readdirSync(iconsDir)) {
    if (f.endsWith(".svg")) rmSync(join(iconsDir, f));
  }
  r = runScript(tree, "check-icons.sh");
  check(
    "check-icons: icon files deleted (sprite intact) FAILS",
    r.status !== 0 && /MISSING icon file: bike/.test(r.stdout + r.stderr),
    `exit=${r.status}`,
  );

  // Restore from the REAL icons dir (not the scratch listing, which
  // is empty apart from manifest.txt after the delete above).
  for (const f of readdirSync(join(ROOT, "frontend/static/icons"))) {
    if (f.endsWith(".svg")) {
      copyFileSync(join(ROOT, "frontend/static/icons", f), join(iconsDir, f));
    }
  }
  rmSync(faviconPng);
  r = runScript(tree, "check-icons.sh");
  check(
    "check-icons: favicon.png deleted FAILS",
    r.status !== 0 && /MISSING\/INVALID favicon: .*favicon\.png/.test(r.stdout + r.stderr),
    `exit=${r.status}`,
  );
  copyFileSync(join(ROOT, "frontend/static/favicon.png"), faviconPng);

  rmSync(sprite);
  r = runScript(tree, "check-icons.sh");
  check("check-icons: sprite deleted FAILS", r.status !== 0, `exit=${r.status}`);

  copyFileSync(join(ROOT, "frontend/static/icons.svg"), sprite);
  r = runScript(tree, "check-icons.sh");
  check("check-icons: restored files pass again", r.status === 0, (r.stdout || "").trim());
}

// --- test 1: the bike -> person-cycling rename mapping --------------
{
  const tree = copyTree();
  const upstream = buildUpstream(); // has person-cycling.svg, no bike.svg
  check("fake upstream: person-cycling.svg present, bike.svg absent",
    existsSync(join(upstream, "person-cycling.svg")) && !existsSync(join(upstream, "bike.svg")));
  const srv = await serveUpstream(upstream);
  try {
    rmSync(join(tree, "frontend/static/icons/bike.svg"));
    const r = runScript(tree, "download-assets.sh", {
      LUCIDE_BASE_URL: `http://127.0.0.1:${srv.port}`,
    });
    const out = (r.stdout || "") + (r.stderr || "");
    check("rename: download exits 0", r.status === 0, `exit=${r.status}`);
    check("rename: bike fetched as person-cycling", /ok +bike \(upstream name: person-cycling\)/.test(out));
    check("rename: no FAILED / WARNING lines", !/FAILED|WARNING/.test(out), out.split("\n").filter((l) => /FAILED|WARNING/.test(l)).join("; "));
    const bikePath = join(tree, "frontend/static/icons/bike.svg");
    check("rename: bike.svg recreated identical to person-cycling.svg",
      existsSync(bikePath) &&
      readFileSync(bikePath, "utf-8") ===
      readFileSync(join(upstream, "person-cycling.svg"), "utf-8"));
    check("rename: sprite rebuilt with 186 symbols incl. bike",
      spriteSymbols(tree) === 186 &&
      readFileSync(join(tree, "frontend/static/icons.svg"), "utf-8").includes('id="bike"'));
  } finally {
    srv.stop();
  }
}

// --- test 2: failed download (404) — retry, keep, warn --------------
{
  const tree = copyTree();
  const upstream = buildUpstream(new Set(["person-cycling"])); // bike unfetchable
  const srv = await serveUpstream(upstream);
  try {
    const spritePath = join(tree, "frontend/static/icons.svg");
    const spriteBefore = sha256(spritePath);
    rmSync(join(tree, "frontend/static/icons/bike.svg"));
    const r = runScript(tree, "download-assets.sh", {
      LUCIDE_BASE_URL: `http://127.0.0.1:${srv.port}`,
    });
    const out = (r.stdout || "") + (r.stderr || "");
    const counts = await srv.counts();
    check("404: no retry for a 404 (one request only)",
      counts["person-cycling.svg"] === 1, `requests=${counts["person-cycling.svg"]}`);
    check("404: FAILED names bike + the 404 + the rename hint",
      /FAILED +bike \(upstream HTTP 404/.test(out) && /renamed or removed/.test(out));
    check("404: old sprite KEPT byte-identical", sha256(spritePath) === spriteBefore);
    check("404: sprite still has 186 symbols", spriteSymbols(tree) === 186);
    check("404: warning names bike, says referenced, says sprite covers it",
      /WARNING: bike failed to download/.test(out) &&
      /referenced by the code/.test(out) &&
      /the sprite in use still contains it/.test(out));
    check("404: misleading 'offline run' guess is gone",
      !/offline run with no icon files/.test(out));
    check("404: exit is non-zero (missing file fails the gate)", r.status !== 0, `exit=${r.status}`);
    check("404: bike.svg still absent (nothing half-written)",
      !existsSync(join(tree, "frontend/static/icons/bike.svg")));
  } finally {
    srv.stop();
  }
}

// --- test 3: transient failure — retry, then succeed -----------------
{
  const tree = copyTree();
  const upstream = buildUpstream();
  const srv = await serveUpstream(upstream, {
    "person-cycling.svg": { failTimes: 2, failCode: 500 },
  });
  try {
    rmSync(join(tree, "frontend/static/icons/bike.svg"));
    const r = runScript(tree, "download-assets.sh", {
      LUCIDE_BASE_URL: `http://127.0.0.1:${srv.port}`,
    });
    const out = (r.stdout || "") + (r.stderr || "");
    const counts = await srv.counts();
    check("500: retried then succeeded (3 requests, exit 0)",
      counts["person-cycling.svg"] === 3 && r.status === 0,
      `requests=${counts["person-cycling.svg"]} exit=${r.status}`);
    check("500: retry lines logged", /retry +bike \(attempt 1\/3 failed, HTTP 500/.test(out));
    check("500: bike.svg present afterwards",
      existsSync(join(tree, "frontend/static/icons/bike.svg")));
    check("500: sprite rebuilt with 186 symbols", spriteSymbols(tree) === 186);
  } finally {
    srv.stop();
  }
}

console.log(failures === 0 ? "ALL PASS" : `${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);




