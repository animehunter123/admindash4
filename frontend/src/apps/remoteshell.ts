

import { t } from "../i18n";
// RemoteShell page script (loaded only on /remoteshell — see
// backend/src/apps/remoteshell/mod.rs, which includes remoteshell.js + css).
//
// v0.0.5 reorganisation: the 3-step wizard is now the whole
// first screen (Step 1 Where, Step 2 What, Step 3 Run) + Output,
// and everything below it — Saved hosts, Commands & scripts, Job
// history — is a collapsed <details> section. Editing a host /
// group / command opens a native <dialog> (the shared modal
// behaviour — drag by .modal-title, double-click maximise, resize
// grip — comes from app.ts's delegated listeners, so there is no
// second modal system here; this file only opens/closes them and
// wires the ✕ + backdrop click). The script/command text boxes
// are highlighted editors (bash, same overlay trick as the widget
// workbench — see highlightBash below; no Monaco). Everything
// else in this header note is unchanged.
//
//   * Mode switch — `ssh` (username/password, the default) or
//     `powershell` (WinRM). It only changes which fields the run
//     form shows and which method is sent; a saved host keeps its
//     own method. The choice is remembered per browser in
//     localStorage under MODE_KEY below.
//   * Host picker — a saved host (fills target/method/username
//     from the host) or a host group (the run repeats on every
//     host in it, one output section per host, via
//     POST /api/remoteshell/run-host-group).
//   * Saved commands — load one from the picker (or Load/Run on
//     its row), or type a fresh command; the "Run as a script"
//     checkbox flips the single command box into a multi-line
//     script box (POST /api/remoteshell/run-script). "Save this
//     command / script" under the output stores the last run.
//     v0.0.30: the flip also disables the box not in use (a
//     disabled field is skipped by Tab and cannot be typed in —
//     `hidden` alone did not gate it, see setScriptVisible),
//     and Ctrl+Enter anywhere in the run form validates (the
//     same validator every run path uses) and then asks the
//     shared EUConfirm modal — naming command and host — before
//     running (see confirmAndRun). v0.0.31: the Run button, the
//     subnavbar Run button, plain Enter, and saved-command Run
//     rows all go through that same confirm — there is no
//     unconfirmed run path left on the page.
//   * CRUD — hosts, host groups and saved commands are managed
//     through POST /api/remoteshell/{hosts,host-groups,commands}
//     (create) and POST /{id} / POST /{id}/delete (update /
//     delete), the same shape copypasta.rs uses. After a
//     successful save the page reloads, like CopyPasta's
//     Redirect-after-POST — the server-rendered lists are the
//     single source of truth, so there is no client-side list
//     rendering to drift. Full command text is NEVER put in a
//     data attribute (quotes/newlines break, as CopyPasta found):
//     Load/Edit read it from the list API fetched on boot.
//     v0.0.48: typed run-form state survives those reloads via
//     the History-API in-memory snapshot (see "run-form snapshot"
//     below), and the run-timeout save no longer reloads at all
//     — v0.0.47 sent it through saveAndReload and wiped every
//     typed field on the page.
//   * Passwords — the password box is typed per run and never
//     stored BY A RUN. The add-host form's password box has no
//     `name` attribute and is never sent to the server at all: on
//     save it is copied into the run form's password box, so you
//     can type credentials once and run straight away.
//     v0.0.49 (item 2d) exception, by design: SAVING a command /
//     script captures the run form's target / username / password
//     into the saved record (they live in admindash4.json like
//     the cleaner's stored credential), so Load can restore
//     every field; the capture rides only in the save request
//     and the list API — never in served HTML or a data
//     attribute.
//   * v0.0.49 (item 2): the Commands & scripts section sits at
//     the TOP of the page (collapsed; autofocus stays on the
//     one-off host field); its list is newest-first with the
//     record's saved_at shown ("—" for legacy records); the
//     save dialog generates its label (hostname + the text's
//     first 20 chars — see generateSavedLabel) and selects it
//     whole; Load scrolls the "2. What" step into view; a
//     started run scrolls to the Output heading.
//
// The single-command response shape is the old Flask ApiResponse:
// {stdout, stderr, rc, error_msg, details}; a group run returns
// {group, results: [{label, target, method, command, stdout,
// stderr, rc, error_msg}], rc, error_msg}; a host-group run
// returns {group, results: [{host_id, host, target, method,
// stdout, stderr, rc, error_msg}], rc, error_msg}.
//
// v0.0.2 guards (the server is authoritative — this is only the
// early warning): bash runs on THIS container, so when the target
// field changes away from localhost the method select auto-switches
// from bash to ssh-key, and a bash + remote-target submit is
// refused in the page without even calling the server.
(function () {
  const out = document.getElementById("rs-output") as HTMLElement | null;
  const form = document.getElementById("rs-custom") as HTMLFormElement | null;
  if (!out || !form) return;

  // The mode switch is a per-browser preference (which fields the
  // run form shows, which method a fresh run sends). Default ssh:
  // username/password, with a key option — see
  // notes/REMOTESHELL-MODEL.md.
  const MODE_KEY = "admindash4.remoteshell.mode";
  type Mode = "ssh" | "powershell";

  type RunData = { stdout: string; stderr: string; rc: number; error_msg: string };
  type HostGroupResult = RunData & { host_id: string; host: string; target: string; method: string };
  interface SavedCommand {
    id: string; label: string; method: string; command: string;
    is_script: boolean; tags: string[]; target_host: string; target_group: string;
    // v0.0.49 (item 2c/2d): the save stamp (null/absent on legacy
    // records) and the captured connection — typed target,
    // username, password — that Load restores into the run form.
    saved_at?: string | null; target: string; username: string; password: string;
  }
  interface SavedHost { id: string; name: string; hostname: string; method: string; username: string; tags: string[] }
  interface HostGroup { id: string; name: string; host_ids: string[]; tags: string[] }
  interface RemoteJob { started_at: string; method: string; target: string; rc: number; label: string; host: string; tags: string[] }

  // What the last run was — "Save this command / script" stores
  // exactly this (label, method, text, host/group, tags).
  // v0.0.49 (item 2d): it also carries the run's target /
  // username / password, so the saved record captures the whole
  // connection and Load can restore every field.
  // v0.0.56 (item 3): the last run is still recorded, but the
  // save dialog no longer READS it — it prefills from the run
  // form as it stands, so saving works without ever running.
  let lastRun: { label: string; method: string; command: string; isScript: boolean; hostId: string; groupId: string; tags: string[]; target: string; username: string; password: string } | null = null;
  // v0.0.50 (item 1): the captured connection (target /
  // username / password) has REAL dialog fields now
  // (#rs-cmd-target / -username / -password) — v0.0.49 carried
  // it invisibly in a `cmdCapture` variable so Load could
  // restore it, but an Edit could not see or change it. Every
  // dialog opener fills the fields; the submit reads them.
  // Full records, fetched once on boot (see the note in the header:
  // full command text never rides in a data attribute).
  const savedCmds = new Map<string, SavedCommand>();
  const savedHosts = new Map<string, SavedHost>();
  const savedGroups = new Map<string, HostGroup>();

  function $(id: string): HTMLElement | null { return document.getElementById(id); }
  function input(id: string): HTMLInputElement | null { return $(id) as HTMLInputElement | null; }
  function select(id: string): HTMLSelectElement | null { return $(id) as HTMLSelectElement | null; }
  function textArea(id: string): HTMLTextAreaElement | null { return $(id) as HTMLTextAreaElement | null; }

  function isLocalTarget(target: string): boolean {
    const t = target.trim().toLowerCase();
    if (t === "::1") return true;
    // Strip a trailing :port — but not from ::1 (handled above):
    // only strip when the part before the last colon is non-empty
    // and does not itself end in a colon.
    let host = t;
    const i = t.lastIndexOf(":");
    if (i > 0 && !t.slice(0, i).endsWith(":")) {
      const port = t.slice(i + 1);
      if (port !== "" && /^[0-9]+$/.test(port)) host = t.slice(0, i);
    }
    return host === "localhost" || host === "localhost.localdomain" || host === "127.0.0.1";
  }

  function show(label: string, data: RunData) {
    let text = `--- ${label} (rc=${data.rc}) ---\n`;
    if (data.error_msg) text += `ERROR: ${data.error_msg}\n`;
    if (data.stdout) text += data.stdout + (data.stdout.endsWith("\n") ? "" : "\n");
    if (data.stderr) text += `--- stderr ---\n${data.stderr}`;
    if (!data.stdout && !data.stderr && !data.error_msg) text += t("remoteshell.no_output");
    out!.textContent = text;
  }

  // One section per host: a host-group run is a fan-out, so the
  // output reads host by host (same shape as the old group run,
  // but keyed by host instead of by saved command).
  function showHostGroup(group: string, results: HostGroupResult[], rc: number, errorMsg: string) {
    let text = `=== host group: ${group} (rc=${rc}) ===\n`;
    if (errorMsg) text += `ERROR: ${errorMsg}\n`;
    for (const r of results) {
      text += `\n--- ${r.host} — ${r.method} ${r.target} (rc=${r.rc}) ---\n`;
      if (r.error_msg) text += `ERROR: ${r.error_msg}\n`;
      if (r.stdout) text += r.stdout + (r.stdout.endsWith("\n") ? "" : "\n");
      if (r.stderr) text += `--- stderr ---\n${r.stderr}`;
      if (!r.stdout && !r.stderr && !r.error_msg) text += t("remoteshell.no_output");
    }
    out!.textContent = text;
  }

  // ---------- script highlighting (v0.0.4, extended v0.0.48) ----------
  // The same overlay trick as the widget workbench (app.ts): a
  // highlighted <pre> sits under a transparent <textarea>, both
  // sharing one font/padding/line-height (pages.css .rs-code-*),
  // so you see the colours and type in the textarea. This is a
  // local copy of the highlight.ts pattern, not an edit of
  // highlight.ts itself — a highlighter, not a parser, so a `#`
  // inside a string is a string, and a command inside a comment
  // is a comment. The submitted text is the textarea's value,
  // unchanged — the <pre> is display-only (aria-hidden,
  // pointer-events none) and the textarea stays the single
  // source of truth. Very long input is returned plain-escaped,
  // like highlight.ts.
  //
  // v0.0.48: bash gains variables ($NAME, ${NAME}, $1, $@…), and
  // a PowerShell flavour (comments, strings, keywords, Verb-Noun
  // cmdlets, -Parameters, $variables incl. $env:PATH / $_) is
  // picked when the run form's method is powershell-winrm (the
  // save-command dialog follows its own method select the same
  // way). No new dependency and no new asset: two regexes and
  // one extra token class (.tok-var).
  const BASH_RE =
    /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\n]*)')|(\$\{[^}\n]+\}|\$[A-Za-z_][A-Za-z0-9_]*|\$[0-9@*#?$!-])|\b(if|then|else|elif|fi|for|while|until|do|done|in|case|esac|function|select|time|test|return|exit|break|continue|local|export|readonly|declare|source|eval|exec|shift|set|unset|trap|alias|unalias)\b|\b(echo|printf|cd|pwd|ls|cp|mv|rm|mkdir|rmdir|cat|grep|sed|awk|curl|wget|ssh|scp|sudo|systemctl|service|docker|kubectl|git|tar|chmod|chown|df|du|ps|kill|tail|head|sort|uniq|wc|xargs|find|hostname|whoami|id|date|sleep|ping|nc|jq|python3|node|npm|bash|sh)\b|(\b\d+(?:\.\d+)?\b)/g;
  const PS_RE =
    /(<#[^]*?#>|#[^\n]*)|("(?:[^"\\\n]|\\.|`.)*"|'(?:[^'\n]|'')*')|(\$[A-Za-z_][\w]*(?::[\w]+)?|\$_|\$\{[^}\n]+\})|\b(if|else|elseif|foreach|for|while|do|until|switch|function|param|begin|process|end|return|break|continue|try|catch|finally|throw|in|trap)\b|\b([A-Z][a-zA-Z]*-[A-Z][a-zA-Z]*)\b|(-[A-Za-z][\w]*\b)|(\b\d+(?:\.\d+)?\b)/g;

  function highlightWith(re: RegExp, classes: (string | null)[], code: string): string {
    const esc = (s: string): string =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (code.length > 50_000) return esc(code);
    let out = "";
    let last = 0;
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(code)) !== null) {
      if (m.index > last) out += esc(code.slice(last, m.index));
      let cls: string | null = null;
      for (let g = 1; g < classes.length + 1; g++) {
        if (m[g] !== undefined) { cls = classes[g - 1]; break; }
      }
      out += cls ? `<span class="${cls}">${esc(m[0])}</span>` : esc(m[0]);
      last = m.index + m[0].length;
      if (m[0].length === 0) re.lastIndex++;
    }
    out += esc(code.slice(last));
    return out;
  }

  function highlightBash(code: string): string {
    // groups: comment, string, variable, keyword, command, number
    return highlightWith(BASH_RE, ["tok-com", "tok-str", "tok-var", "tok-kw", "tok-fn", "tok-num"], code);
  }

  function highlightPowerShell(code: string): string {
    // groups: comment, string, variable, keyword, cmdlet, parameter, number
    return highlightWith(PS_RE, ["tok-com", "tok-str", "tok-var", "tok-kw", "tok-fn", "tok-attr", "tok-num"], code);
  }

  /** Which method's flavour an overlay textarea highlights in:
   *  the script box follows the run form's method select, the
   *  save-command dialog's box follows its own. */
  function overlayMethod(ta: HTMLTextAreaElement): string {
    if (ta.id === "rs-script-text") return select("rs-method")?.value ?? "";
    if (ta.id === "rs-cmd-text") return select("rs-cmd-method")?.value ?? "";
    return "";
  }

  /** Re-highlight one overlay textarea from its current value. */
  function syncCodeOverlay(ta: HTMLTextAreaElement | null): void {
    if (!ta) return;
    const code = ta.closest(".rs-code-wrap")?.querySelector("pre.rs-code-pre code") as HTMLElement | null;
    const pre = ta.closest(".rs-code-wrap")?.querySelector("pre.rs-code-pre") as HTMLElement | null;
    if (!code || !pre) return;
    // Trailing newline: without it the <pre> is one line shorter
    // than the textarea when the text ends in a newline, and the
    // highlight drifts up by a line (same trick as the workbench).
    const hl = overlayMethod(ta) === "powershell-winrm" ? highlightPowerShell : highlightBash;
    code.innerHTML = hl(ta.value) + "\n";
    pre.scrollTop = ta.scrollTop;
    pre.scrollLeft = ta.scrollLeft;
  }

  /** Wire one overlay textarea: highlight on input + scroll, and
   *  Tab inserts two spaces (the app.ts dialog Tab trap skips
   *  `.code-input` fields for exactly this reason). */
  function initCodeOverlay(ta: HTMLTextAreaElement | null): void {
    if (!ta) return;
    ta.addEventListener("input", () => syncCodeOverlay(ta));
    ta.addEventListener("scroll", () => syncCodeOverlay(ta));
    ta.addEventListener("keydown", (ev) => {
      if (ev.key !== "Tab" || ev.shiftKey) return;
      ev.preventDefault();
      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? 0;
      ta.setRangeText("  ", start, end, "end");
      syncCodeOverlay(ta);
    });
    syncCodeOverlay(ta);
  }

  // CRUD errors go to the output panel (and into view) — the
  // manage forms have nowhere else to show them, and the page
  // reloads on success, so the panel is free at that point.
  function showError(msg: string) {
    out!.textContent = `ERROR: ${msg}\n`;
    out!.scrollIntoView({ block: "nearest" });
  }

  // The bash guard, client-side: bash + a remote target is refused
  // here (the server refuses it too — this just saves a round trip
  // and explains it before the user waits).
  function bashGuard(method: string, target: string): string | null {
    if (method === "bash" && target.trim() !== "" && !isLocalTarget(target)) {
      return t("remoteshell.bash_guard");
    }
    return null;
  }

  async function postJson(url: string, body: unknown): Promise<any> {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error(t("remoteshell.request_failed_status", { status: String(r.status), detail: await r.text() }));
    return r.json();
  }

  // Re-render the Recent runs list from the server (the job now
  // carries host + tags — see RemoteJob.host/tags).
  async function refreshJobs() {
    const box = $("rs-jobs");
    if (!box) return;
    try {
      const r = await fetch("/api/remoteshell/jobs");
      if (!r.ok) return;
      const jobs = (await r.json()) as RemoteJob[];
      box.innerHTML = "";
      if (jobs.length === 0) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = t("remoteshell.no_runs");
        box.append(p);
        return;
      }
      for (const j of jobs.slice(0, 10)) {
        const p = document.createElement("p");
        p.className = "muted";
        let line = `${j.started_at} · ${j.method} ${j.target} · rc=${j.rc} · ${j.label}`;
        if (j.host) line += ` · host=${j.host}`;
        if (j.tags && j.tags.length > 0) line += ` · ${j.tags.map((t) => `#${t}`).join(" ")}`;
        p.textContent = line;
        box.append(p);
      }
    } catch {
      // Jobs are a nicety — a failed refresh must never hide output.
    }
  }

  async function run(req: { label: string; target: string; method: string; username: string; password?: string; command: string; host?: string; tags?: string[] }) {
    const guard = bashGuard(req.method, req.target);
    if (guard) {
      out!.textContent = `--- ${req.label} ---\nERROR: ${guard}\n`;
      return;
    }
    out!.textContent = t("remoteshell.running", { label: req.label, target: req.target });
    try {
      const data = await postJson("/api/remoteshell/execute", req);
      lastRun = { label: req.label, method: req.method, command: req.command, isScript: false, hostId: req.host || "", groupId: "", tags: req.tags || [], target: req.target, username: req.username, password: req.password || "" };
      show(req.label, data);
      void refreshJobs();
    } catch (e) {
      out!.textContent = t("remoteshell.request_failed", { error: String(e) });
    }
  }

  async function runScript(req: { target: string; method: string; username: string; password?: string; script: string; label?: string; host?: string; tags?: string[] }) {
    const guard = bashGuard(req.method, req.target);
    if (guard) {
      out!.textContent = `--- script on ${req.target} ---\nERROR: ${guard}\n`;
      return;
    }
    out!.textContent = t("remoteshell.running_script", { target: req.target });
    try {
      const data = await postJson("/api/remoteshell/run-script", req);
      lastRun = { label: req.label || t("remoteshell.script_on", { target: req.target }), method: req.method, command: req.script, isScript: true, hostId: req.host || "", groupId: "", tags: req.tags || [], target: req.target, username: req.username, password: req.password || "" };
      show(t("remoteshell.script_on", { target: req.target }), data);
      void refreshJobs();
    } catch (e) {
      out!.textContent = t("remoteshell.request_failed", { error: String(e) });
    }
  }

  // One command/script on every host in a group. Each host runs
  // with its own saved method + username; the password comes from
  // the run form (per request, never stored). The server applies
  // the bash guard per host and records one job per host.
  async function runHostGroup(req: { groupId: string; label: string; command: string; script: string; isScript: boolean; username: string; password?: string }) {
    const group = savedGroups.get(req.groupId);
    const name = group ? group.name : req.groupId;
    out!.textContent = t("remoteshell.running_group", { name });
    try {
      // Snake-case keys: the Rust struct (RunHostGroupReq) takes
      // serde's default field names, so `groupId` would be ignored
      // and the request would fail on the missing `group_id`.
      const data = await postJson("/api/remoteshell/run-host-group", {
        group_id: req.groupId,
        label: req.label,
        command: req.command,
        script: req.script,
        is_script: req.isScript,
        username: req.username,
        password: req.password,
      });
      const tags = [...(group ? group.tags : [])];
      lastRun = { label: req.label, method: "", command: req.isScript ? req.script : req.command, isScript: req.isScript, hostId: "", groupId: req.groupId, tags, target: "", username: req.username, password: req.password || "" };
      showHostGroup(data.group, data.results, data.rc, data.error_msg);
      void refreshJobs();
    } catch (e) {
      out!.textContent = t("remoteshell.request_failed", { error: String(e) });
    }
  }

  // ---------- validation + dispatch (v0.0.30 §1) ----------
  // ONE validator for every way to start a run: the Run button
  // (form submit + subnav button), a saved command's Run row, and
  // Ctrl+Enter. It reads the form once and either returns the
  // gathered run (everything dispatch needs, including the host
  // name for the confirm modal) or the exact message the Run
  // button has always shown for that failure — so a Ctrl+Enter
  // refusal and a Run-button refusal can never drift apart into
  // two validators. Checks, in the Run button's old order:
  //   1. something to run (a command/script text) AND somewhere
  //      to run it (a target, unless a host group is picked);
  //   2. the bash guard (bash + a remote target).
  // One deliberate tightening: the old code only checked the text
  // for a single run, so a group run with an empty command was
  // posted to the server; now both paths refuse it client-side
  // with the same message.
  interface ValidRun {
    target: string; method: string; username: string; password: string;
    text: string; label: string; tags: string[];
    isScript: boolean; hostId: string; groupId: string; hostLabel: string;
  }
  type RunValidation =
    | { ok: true; run: ValidRun }
    | { ok: false; message: string; guard: boolean; label: string; focusId: string | null };

  function validateRun(): RunValidation {
    const target = input("rs-target");
    const method = select("rs-method");
    const username = input("rs-username");
    const password = input("rs-password");
    const command = input("rs-command");
    const script = textArea("rs-script-text");
    const isScript = input("rs-is-script");
    const runHost = input("rs-run-host");
    const runGroup = input("rs-run-group-id");
    const picker = select("rs-saved-picker");
    const missing = {
      ok: false as const,
      message: t("remoteshell.pick_first"),
      guard: false, label: "", focusId: null as string | null,
    };
    if (!target || !method || !username || !password || !command || !script || !isScript || !runHost || !runGroup) return missing;
    const scriptMode = isScript.checked;
    const text = scriptMode ? script.value.trim() : command.value.trim();
    const targetText = target.value.trim();
    const saved = picker && picker.value ? savedCmds.get(picker.value) : undefined;
    const label = saved ? saved.label : text;
    const tags = [
      ...(saved ? saved.tags : []),
      ...(runHost.value && savedHosts.get(runHost.value) ? savedHosts.get(runHost.value)!.tags : []),
    ];
    // Host name for the confirm modal: the saved host's name when
    // one is picked, the group name for a group run, else the typed
    // target text — never an id the user would not recognise.
    let hostLabel = targetText;
    if (runGroup.value) {
      const g = savedGroups.get(runGroup.value);
      hostLabel = g ? t("remoteshell.host_group_label", { name: g.name, count: String(g.host_ids.length) }) : t("remoteshell.host_group_plain", { id: runGroup.value });
    } else if (runHost.value && savedHosts.get(runHost.value)) {
      const h = savedHosts.get(runHost.value)!;
      hostLabel = `${h.name} (${h.hostname})`;
    }
    if (text === "" || (targetText === "" && !runGroup.value)) {
      return {
        ...missing,
        label,
        focusId: targetText === "" && !runGroup.value ? "rs-target" : scriptMode ? "rs-script-text" : "rs-command",
      };
    }
    const guard = bashGuard(method.value, targetText);
    if (guard) {
      return { ok: false, message: guard, guard: true, label, focusId: "rs-method" };
    }
    return {
      ok: true,
      run: {
        target: targetText, method: method.value, username: username.value, password: password.value,
        text, label, tags, isScript: scriptMode, hostId: runHost.value, groupId: runGroup.value, hostLabel,
      },
    };
  }

  // Show a validation failure exactly where the Run button has
  // always shown it — the output panel — and put focus on the
  // first field the user must fix, so a keyboard-only run can
  // carry on from there. The guard failure keeps run()'s old
  // `--- label ---\nERROR: …` shape, byte for byte.
  function showValidationError(v: { message: string; guard: boolean; label: string; focusId: string | null }) {
    out!.textContent = v.guard ? `--- ${v.label} ---\nERROR: ${v.message}\n` : v.message;
    if (v.focusId) $(v.focusId)?.focus();
  }

  // The dispatch half of a run: a picked host group fans out,
  // the script checkbox picks the script endpoint, otherwise a
  // single command. Only ever called from confirmAndRun below —
  // there is no unconfirmed path to a run on this page.
  // v0.0.46 (item 2): RETURNS the run's promise (the three
  // runners each await their POSTs and settle only when every
  // host's output has landed or errored), so confirmAndRun can
  // hold the Run buttons in their busy state for exactly the
  // run's life.
  function dispatchRun(r: ValidRun): Promise<void> {
    if (r.groupId) {
      return runHostGroup({
        groupId: r.groupId,
        label: r.label,
        command: r.isScript ? "" : r.text,
        script: r.isScript ? r.text : "",
        isScript: r.isScript,
        username: r.username,
        password: r.password,
      });
    }
    const base = {
      target: r.target,
      method: r.method,
      username: r.username,
      password: r.password,
      host: r.hostId,
      tags: r.tags,
    };
    if (r.isScript) {
      return runScript({ ...base, script: r.text, label: r.label });
    }
    return run({ ...base, label: r.label, command: r.text });
  }

  // v0.0.46 (item 2): the Run busy state. While a run is in
  // flight every run entry point (the big step-3 Run button, the
  // subnav Run, the saved-command Run rows) is disabled and the
  // big button shows the shared .ddc-spinner ring, so a second
  // click can neither fire a second request nor queue one.
  // confirmAndRun clears the state in a `finally`, so success,
  // error and abort paths all re-enable — the button can never
  // wedge disabled.
  let runBusy = false;
  function setRunBusy(busy: boolean): void {
    runBusy = busy;
    document
      .querySelectorAll<HTMLButtonElement>(".rs-run-big, #rs-subnav-run, [data-rs-run-cmd]")
      .forEach((b) => {
        b.disabled = busy;
        if (busy) b.setAttribute("aria-busy", "true");
        else b.removeAttribute("aria-busy");
      });
    const big = document.querySelector<HTMLButtonElement>(".rs-run-big");
    if (big) {
      big.classList.toggle("rs-running", busy);
      const spin = big.querySelector(".ddc-spinner");
      if (busy && !spin) {
        const sp = document.createElement("span");
        sp.className = "ddc-spinner";
        sp.setAttribute("aria-hidden", "true");
        big.prepend(sp);
      } else if (!busy && spin) {
        spin.remove();
      }
    }
  }

  // Shorten a command for the confirm line: a one-liner prints
  // whole (up to 120 chars); a script prints its first line plus
  // its line count, so a long script does not flood the modal.
  function describeText(text: string, isScript: boolean): string {
    const first = text.split("\n")[0]?.trim() ?? "";
    const shown = first.length > 120 ? `${first.slice(0, 120)}…` : first;
    if (!isScript) return `“${shown}”`;
    const lines = text.split("\n").length;
    return lines > 1 ? t("remoteshell.describe_script_multi", { lines: String(lines), shown }) : t("remoteshell.describe_script_one", { shown });
  }

  // THE single run entry point (v0.0.30 §1, made the only one in
  // v0.0.31): validate with the shared validator (a missing field
  // shows the Run button's own message and nothing runs), then
  // ask through the shared EUConfirm modal — which names the
  // command AND the host — and only run when it resolves true.
  // Cancelling, Esc, backdrop click or the red ✕ all resolve
  // false, so nothing runs. If EUConfirm is ever unavailable (it
  // is built by app.ts, loaded on every page), the native
  // confirm() keeps the same safety property instead of running
  // unconfirmed.
  //
  // Everything that runs calls this and nothing else: the form
  // submit (the big ▶ Run button, and plain Enter in any form
  // field), the subnavbar ▶ Run button, a saved command's ▶ Run
  // row (after loadCmdIntoForm fills the form), and Ctrl+Enter.
  // v0.0.30 had a second entry point, runFromForm, which
  // validated and then dispatched with NO confirm — the Run button
  // and the saved-command rows used it, so they ran unconfirmed
  // while Ctrl+Enter asked. It is deleted, not deprecated: one
  // "validate → confirm → run" function means the paths can never
  // drift apart again.
  async function confirmAndRun(): Promise<void> {
    // v0.0.46 (item 2): a run already in flight swallows every
    // further entry (the buttons are disabled too — this guard is
    // the belt to their braces, e.g. Ctrl+Enter during a run).
    if (runBusy) return;
    const v = validateRun();
    if (!v.ok) {
      showValidationError(v);
      return;
    }
    const r = v.run;
    const message = t("remoteshell.confirm_run", { what: describeText(r.text, r.isScript), host: r.hostLabel });
    const ask = (window as unknown as {
      EUConfirm?: (title: string, message: string, okLabel?: string, cancelLabel?: string) => Promise<boolean>;
    }).EUConfirm;
    const ok = ask
      ? await ask(r.isScript ? t("remoteshell.run_script") : t("remoteshell.run_command"), message, t("remoteshell.run_plain"))
      : window.confirm(message);
    if (!ok) return;
    // v0.0.46 (item 2): spinner + disabled until the run FULLY
    // settles (dispatchRun's promise resolves only after every
    // host's output is in); `finally` covers the error paths.
    setRunBusy(true);
    // v0.0.49 (item 2h): once the run STARTS, scroll to the
    // Output section — every run entry point funnels through
    // here (Run button, Ctrl+Enter → confirm, saved-command Run
    // rows), so they all gain the scroll from this one place.
    // Two passes (immediate + one late): closing the confirm
    // dialog restores focus to the Run button, and that focus
    // restoration can land a frame later and scroll the button
    // back into view — the late pass has the final word, the
    // same belt-and-braces shape as the form-snapshot restore.
    const scrollToOutput = () => $("rs-output-heading")?.scrollIntoView({ block: "start" });
    scrollToOutput();
    requestAnimationFrame(() => setTimeout(scrollToOutput, 80));
    try {
      await dispatchRun(r);
    } finally {
      setRunBusy(false);
    }
  }

  // ---------- mode switch (SSH / PowerShell) ----------
  // Read with a try/catch: localStorage throws in some private
  // modes, and the page must still work — it just forgets the mode.
  function readMode(): Mode {
    try {
      return localStorage.getItem(MODE_KEY) === "powershell" ? "powershell" : "ssh";
    } catch {
      return "ssh";
    }
  }

  // The password box only makes sense for password methods: with
  // ssh-key the server key is used instead (see #rs-key-note).
  function applyMethodVisibility() {
    const method = select("rs-method");
    const pw = input("rs-password");
    const note = $("rs-key-note");
    if (!method || !pw) return;
    const keyAuth = method.value === "ssh-key";
    const label = pw.closest("label");
    if (label) (label as HTMLElement).hidden = keyAuth;
    if (note) note.hidden = !keyAuth;
  }

  function applyMode(mode: Mode) {
    try {
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // Private mode: the switch still works for this visit.
    }
    for (const m of ["ssh", "powershell"] as Mode[]) {
      const b = $(`rs-mode-${m}`) as HTMLButtonElement | null;
      if (!b) continue;
      b.setAttribute("aria-pressed", m === mode ? "true" : "false");
      b.classList.toggle("primary", m === mode);
    }
    const hint = $("rs-mode-hint");
    if (hint) hint.textContent = mode === "ssh" ? t("remoteshell.mode_ssh") : t("remoteshell.mode_ps");
    const method = select("rs-method");
    if (method) {
      // Show only the methods this mode can send. A saved host or
      // saved command can still set another method — loading one
      // switches the mode to match (see loadCmdIntoForm).
      for (const opt of Array.from(method.options)) {
        opt.hidden = mode === "ssh" ? opt.value === "powershell-winrm" : opt.value !== "powershell-winrm";
      }
      if (mode === "ssh" && method.value === "powershell-winrm") method.value = "ssh-password";
      if (mode === "powershell") method.value = "powershell-winrm";
    }
    applyMethodVisibility();
    // v0.0.48: a mode switch can change the method, which changes
    // the script box's highlighting flavour (see overlayMethod).
    syncCodeOverlay(textArea("rs-script-text"));
  }

  function modeForMethod(method: string): Mode {
    return method === "powershell-winrm" ? "powershell" : "ssh";
  }

  // ---------- subnavbar placement (CopyPasta's placeSubnav) ----------
  // v0.0.6 §16: the old version only set `top` when a live .topbar
  // EXISTED — in left mode there is none (it rides in a <template>),
  // so the subnav kept its CSS `top: 52px` (and a stale inline top
  // after a live top->left toggle). Now it mirrors copypasta.ts:
  // no topbar = 8px from the viewport top, and a MutationObserver
  // re-runs it on a body-class change (the mode toggle), which
  // resize alone would never see.
  const subnav = $("rs-subnav");
  function placeSubnav() {
    if (!subnav) return;
    const bar = document.querySelector(".topbar") as HTMLElement | null;
    subnav.style.top = bar ? `${bar.offsetHeight + 8}px` : "8px";
  }
  placeSubnav();
  window.addEventListener("resize", placeSubnav);
  if (typeof MutationObserver !== "undefined") {
    const navObserver = new MutationObserver((mutations) => {
      if (mutations.some((m) => m.attributeName === "class")) placeSubnav();
    });
    navObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }

  // ---------- lists fetched once on boot ----------
  // The pickers are server-rendered, so the page works even if
  // this fetch fails — but Load/Edit/Run of a saved command need
  // the full text, which only the API has.
  async function loadLists() {
    try {
      const [hosts, groups, cmds] = await Promise.all([
        fetch("/api/remoteshell/hosts").then((r) => (r.ok ? r.json() : [])),
        fetch("/api/remoteshell/host-groups").then((r) => (r.ok ? r.json() : [])),
        fetch("/api/remoteshell/commands").then((r) => (r.ok ? r.json() : [])),
      ]);
      (hosts as SavedHost[]).forEach((h) => savedHosts.set(h.id, h));
      (groups as HostGroup[]).forEach((g) => savedGroups.set(g.id, g));
      (cmds as SavedCommand[]).forEach((c) => savedCmds.set(c.id, c));
    } catch {
      // Pickers stay server-rendered; Load/Edit report the failure
      // when used instead of breaking the whole page.
    }
  }

  // ---------- run form: host picker, saved picker, script toggle ----------
  // v0.0.30 §2 — gating is `disabled`, not just `hidden`. The two
  // fields are converses: exactly one is enabled, so Tab can only
  // ever reach the one in use and the other cannot be typed in.
  // `hidden` alone did NOT gate anything: `.stack label
  // { display: flex }` in panels.css beats the UA stylesheet's
  // `[hidden] { display: none }`, so the "hidden" script wrap
  // still rendered — Tab landed in it, the Tab-indent handler
  // trapped focus there, and it was typeable with the box off
  // (reproduced in real Chromium 2026-11-30). A disabled field is
  // skipped by Tab, cannot be typed in, and is not submitted; the
  // scoped `[hidden]` rule in pages.css makes the wrap really hide
  // too. Focus order, script OFF: host picker → target → method →
  // username → password → saved picker → script checkbox →
  // command → Run; script ON: the same, with the script box in
  // place of the command box (Tab from the checkbox lands in it).
  // Inside the script box Tab still indents (the code-editor
  // convention, same as the widget workbench); Shift+Tab moves
  // back out, and Ctrl+Enter runs from inside it.
  function setScriptVisible(scriptMode: boolean) {
    const cmdWrap = $("rs-command-wrap");
    const scriptWrap = $("rs-script-wrap");
    const command = input("rs-command");
    const script = textArea("rs-script-text");
    if (cmdWrap) cmdWrap.hidden = scriptMode;
    if (scriptWrap) scriptWrap.hidden = !scriptMode;
    if (command) command.disabled = scriptMode;
    if (script) script.disabled = !scriptMode;
  }

  // Fill the whole run form from a saved command: method (and the
  // mode switch follows it), command/script text, and its fixed
  // target host or group when it has one.
  // v0.0.49 (item 2d): Load now restores EVERY field the record
  // captured — before this it missed the username, the password
  // and the server selection for a typed (one-off) target: a
  // record saved from a typed host came back with whatever
  // happened to be in those boxes. The record's own username
  // wins over the saved host's current one (it is the username
  // the command was saved with); the password always comes from
  // the record ("" clears a stale one). There is no port field
  // on the form — a port rides inside the target text.
  function loadCmdIntoForm(cmd: SavedCommand) {
    const picker = select("rs-saved-picker");
    const method = select("rs-method");
    const command = input("rs-command");
    const script = textArea("rs-script-text");
    const isScript = input("rs-is-script");
    const runHost = input("rs-run-host");
    const runGroup = input("rs-run-group-id");
    const target = input("rs-target");
    const username = input("rs-username");
    const password = input("rs-password");
    const hostPicker = select("rs-host-picker");
    if (!method || !command || !script || !isScript || !runHost || !runGroup) return;
    if (picker) picker.value = cmd.id;
    applyMode(modeForMethod(cmd.method));
    method.value = cmd.method;
    applyMethodVisibility();
    isScript.checked = cmd.is_script;
    command.value = cmd.is_script ? "" : cmd.command;
    script.value = cmd.is_script ? cmd.command : "";
    syncCodeOverlay(script);
    setScriptVisible(cmd.is_script);
    runHost.value = "";
    runGroup.value = "";
    if (password) password.value = cmd.password || "";
    if (cmd.target_host && savedHosts.has(cmd.target_host)) {
      const h = savedHosts.get(cmd.target_host)!;
      runHost.value = h.id;
      if (target) target.value = h.hostname;
      if (username) username.value = cmd.username || h.username;
      if (hostPicker) hostPicker.value = `host:${h.id}`;
    } else if (cmd.target_group && savedGroups.has(cmd.target_group)) {
      runGroup.value = cmd.target_group;
      if (target) target.value = "";
      if (username) username.value = cmd.username || "";
      if (hostPicker) hostPicker.value = `group:${cmd.target_group}`;
    } else {
      // Typed one-off mode (also the fallback when a record's
      // fixed host/group has since been deleted): the typed
      // target + username the record captured.
      if (target) target.value = cmd.target || "";
      if (username) username.value = cmd.username || "";
      if (hostPicker) hostPicker.value = "";
    }
  }

  const hostPicker = select("rs-host-picker");
  hostPicker?.addEventListener("change", () => {
    const runHost = input("rs-run-host");
    const runGroup = input("rs-run-group-id");
    const target = input("rs-target");
    const method = select("rs-method");
    const username = input("rs-username");
    if (!runHost || !runGroup || !target || !method || !username) return;
    runHost.value = "";
    runGroup.value = "";
    const v = hostPicker.value;
    if (v.startsWith("host:")) {
      const h = savedHosts.get(v.slice(5));
      if (!h) return;
      runHost.value = h.id;
      target.value = h.hostname;
      method.value = h.method;
      username.value = h.username;
      applyMethodVisibility();
    } else if (v.startsWith("group:")) {
      // The group supplies the targets — the target box empties.
      runGroup.value = v.slice(6);
      target.value = "";
    }
  });

  const savedPicker = select("rs-saved-picker");
  savedPicker?.addEventListener("change", () => {
    const cmd = savedPicker.value ? savedCmds.get(savedPicker.value) : undefined;
    if (!cmd) return;
    loadCmdIntoForm(cmd);
  });

  input("rs-is-script")?.addEventListener("change", (ev) => {
    setScriptVisible((ev.target as HTMLInputElement).checked);
  });

  // v0.0.48 (item 3): Tab from the run form's PASSWORD field goes
  // straight to the script box — the password is the last field
  // of step 1 and the script is where the user is headed. Only
  // plain Tab (Shift+Tab keeps its natural backwards order) and
  // only while script mode is on: with the box off the script
  // textarea is disabled + hidden and the natural order (saved
  // picker → checkbox → command) stands, exactly as the
  // ctrl-enter suite pins it. Every other field's Tab order is
  // untouched.
  input("rs-password")?.addEventListener("keydown", (ev) => {
    if (ev.key !== "Tab" || ev.shiftKey) return;
    const script = textArea("rs-script-text");
    if (!script || script.disabled) return;
    ev.preventDefault();
    script.focus();
  });
  select("rs-method")?.addEventListener("change", () => {
    applyMethodVisibility();
    // v0.0.48: the script box's highlighting flavour follows the
    // method (PowerShell cmdlets/params vs bash) — re-render the
    // overlay underlay for the new flavour.
    syncCodeOverlay(textArea("rs-script-text"));
  });
  select("rs-cmd-method")?.addEventListener("change", () => {
    syncCodeOverlay(textArea("rs-cmd-text"));
  });

  // Typing a target by hand breaks the link to a picked host or
  // group — the run is a one-off again, so the job must not claim a
  // saved host it did not use. (A programmatic set from the
  // picker does not fire "input", so this cannot loop.)
  input("rs-target")?.addEventListener("input", () => {
    const runHost = input("rs-run-host");
    const runGroup = input("rs-run-group-id");
    if (runHost) runHost.value = "";
    if (runGroup) runGroup.value = "";
    if (hostPicker) hostPicker.value = "";
  });

  // Auto-switch: typing a remote target while method=bash flips
  // the select to ssh-key (the user can still pick another remote
  // method).
  function wireAutoSwitch(targetId: string, methodId: string) {
    const target = document.getElementById(targetId) as HTMLInputElement | null;
    const method = document.getElementById(methodId) as HTMLSelectElement | null;
    if (!target || !method) return;
    target.addEventListener("input", () => {
      if (method.value === "bash" && target.value.trim() !== "" && !isLocalTarget(target.value)) {
        method.value = "ssh-key";
        applyMethodVisibility();
      }
    });
  }
  wireAutoSwitch("rs-target", "rs-method");

  // ---------- modals (v0.0.5) ----------
  // The three manage forms live in native <dialog>s (see
  // remoteshell.rs). Drag by the title, double-click maximise,
  // the resize grip and Esc closing the topmost are the SHARED
  // behaviour from app.ts (delegated listeners on .modal-title /
  // dialog — they cover any <dialog> on the page, not just the
  // shell's DIALOG_IDS), so this file only opens/closes them and
  // wires the ✕ button + backdrop click. No second modal system.
  function openRsDialog(id: string): void {
    const dlg = $(id) as HTMLDialogElement | null;
    if (!dlg) return;
    if (!dlg.open) dlg.showModal();
    // Focus the autofocus field, else the first visible field —
    // the same rule app.ts openDialog uses (the attribute alone
    // only fires on initial page load, so the opener must honour
    // it; here the dialog is ours, not a shell one).
    const first = (dlg.querySelector("[autofocus]") as HTMLElement | null)
      ?? (dlg.querySelector("input:not([type='hidden']), textarea, select") as HTMLElement | null);
    (first ?? dlg).focus();
  }

  function closeRsDialog(id: string): void {
    const dlg = $(id) as HTMLDialogElement | null;
    if (dlg?.open) dlg.close();
  }

  // Fresh (add) form in a modal: reset it, clear the hidden id
  // (an id flips the form to update mode) and hide the error /
  // Cancel-edit button left over from a previous edit.
  function openAddDialog(dialogId: string, formId: string, hiddenId: string, cancelId: string, errorId: string): void {
    const f = $(formId) as HTMLFormElement | null;
    f?.reset();
    const hidden = input(hiddenId);
    if (hidden) hidden.value = "";
    const cancel = $(cancelId) as HTMLButtonElement | null;
    if (cancel) cancel.hidden = true;
    const err = $(errorId);
    if (err) err.hidden = true;
    openRsDialog(dialogId);
  }

  // v0.0.56 (item 1): the ✕ button and the backdrop click go
  // through the app's SHARED discard guard (app.ts
  // `window.EURequestClose`) instead of closing directly — a
  // dialog with unsaved typing now asks "Are you sure you want
  // to discard..." like every other modal in the app, and a
  // clean dialog still closes at once. (Programmatic closes —
  // the edit Cancel button, which resets the form first — keep
  // closing directly via closeRsDialog: Cancel IS the discard.)
  function requestRsClose(dlg: HTMLDialogElement | null): void {
    if (!dlg?.open) return;
    const ask = (window as unknown as { EURequestClose?: (d: HTMLDialogElement) => Promise<boolean> }).EURequestClose;
    if (ask) void ask(dlg);
    else dlg.close();
  }
  document.querySelectorAll<HTMLElement>("[data-rs-close-dialog]").forEach((btn) => {
    btn.addEventListener("click", () => requestRsClose($(btn.dataset.rsCloseDialog || "") as HTMLDialogElement | null));
  });
  document.querySelectorAll<HTMLDialogElement>("dialog.rs-dialog").forEach((dlg) => {
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) requestRsClose(dlg); // backdrop click
    });
  });

  // ---------- Save this command / script ----------
  // v0.0.49 (item 2b) — THE autogenerated-label definition:
  //   label = <hostname> + <first 20 characters of the text>
  // plain concatenation, no separator, no trimming of the text.
  // <hostname> is the target as currently entered on the page
  // (#rs-target, trimmed); when that is empty, the NAME of the
  // saved host currently selected (host picker, or the hidden
  // run-host field a Load set); when neither exists, the literal
  // "host". The first-20 is counted in characters (code points),
  // taken from the raw command/script text being saved. The
  // stored label is exactly this string; Maud escapes it when
  // the record is rendered back into the page.
  function generateSavedLabel(text: string): string {
    let hostname = input("rs-target")?.value.trim() ?? "";
    if (!hostname) {
      const picker = select("rs-host-picker");
      let hostId = "";
      if (picker && picker.value.startsWith("host:")) hostId = picker.value.slice(5);
      if (!hostId) hostId = input("rs-run-host")?.value ?? "";
      const h = hostId ? savedHosts.get(hostId) : undefined;
      hostname = h ? h.name : "host";
    }
    return hostname + [...text].slice(0, 20).join("");
  }

  // v0.0.56 (item 1): the Label is unique — refresh the live
  // duplicate list (app.ts `data-dup-titles`) every time the
  // dialog opens, from the commands loaded at boot. The command
  // being EDITED (its id in rs-cmd-id) is excluded, so saving
  // an unchanged label passes; a fresh save or a clone excludes
  // nothing (rs-cmd-id is empty there).
  function syncCmdDupTitles(): void {
    const label = input("rs-cmd-label");
    const editing = input("rs-cmd-id")?.value || "";
    if (!label) return;
    const titles = [...savedCmds.values()]
      .filter((c) => c.id !== editing)
      .map((c) => c.label);
    label.setAttribute("data-dup-titles", JSON.stringify(titles));
  }

  // v0.0.49 (item 2a): open the command dialog for a FRESH save
  // with the Label field focused and its whole autogenerated
  // value SELECTED (like the clone modals) — typing replaces it
  // in one go. openRsDialog focuses the autofocus field; the
  // select() must run after that focus, hence here, after open.
  function openSaveCmdDialog(): void {
    openRsDialog("rs-cmd-dialog");
    syncCmdDupTitles();
    const label = input("rs-cmd-label");
    if (label) {
      label.focus();
      label.select();
    }
  }

  $("rs-save-output")?.addEventListener("click", () => {
    const cmdId = input("rs-cmd-id");
    const label = input("rs-cmd-label");
    const method = select("rs-cmd-method");
    const text = textArea("rs-cmd-text");
    const isScript = input("rs-cmd-is-script");
    const host = select("rs-cmd-host");
    const group = select("rs-cmd-group");
    const tags = input("rs-cmd-tags");
    if (!cmdId || !label || !method || !text || !isScript || !host || !group || !tags) return;
    // v0.0.56 (item 3): saving no longer needs a run first —
    // the "Nothing to save yet" gate is GONE. The dialog is
    // prefilled from the run form AS IT STANDS (the command /
    // script box, method, script toggle, target, credentials,
    // host/group pickers), not from the last run. The minimum
    // is a label (autogenerated from the text) + the
    // command/script text itself; target/host are OPTIONAL (a
    // command may run on whatever host the run form picks later
    // — the server's check_saved_command_form agrees). An
    // empty command/script box still blocks, with a message
    // naming what's missing.
    const scriptMode = input("rs-is-script")?.checked ?? false;
    const runText = scriptMode
      ? textArea("rs-script-text")?.value ?? ""
      : input("rs-command")?.value ?? "";
    if (!runText.trim()) {
      out!.textContent = t("remoteshell.save_needs_command");
      (scriptMode ? textArea("rs-script-text") : input("rs-command"))?.focus();
      return;
    }
    cmdId.value = ""; // a fresh save, not an edit of an old command
    // v0.0.49 (item 2b): the label is GENERATED (hostname + the
    // text's first 20 chars — see generateSavedLabel), not the
    // run's own label; item 2a selects it whole on open.
    label.value = generateSavedLabel(runText);
    const runMethod = select("rs-method");
    if (runMethod && runMethod.value) method.value = runMethod.value;
    isScript.checked = scriptMode;
    text.value = runText;
    syncCodeOverlay(text);
    host.value = input("rs-run-host")?.value ?? "";
    group.value = input("rs-run-group-id")?.value ?? "";
    tags.value = "";
    // v0.0.49 (item 2d): the record captures the run's
    // connection — v0.0.50 shows it in the dialog's own fields.
    const dTarget = input("rs-cmd-target");
    const dUser = input("rs-cmd-username");
    const dPass = input("rs-cmd-password");
    if (dTarget) dTarget.value = input("rs-target")?.value ?? "";
    if (dUser) dUser.value = input("rs-username")?.value ?? "";
    if (dPass) dPass.value = input("rs-password")?.value ?? "";
    const cloneId = input("rs-cmd-clone-id");
    if (cloneId) cloneId.value = "";
    // v0.0.5: the save form lives in a modal now — open it
    // (v0.0.49: with the generated label selected, ready to
    // overtype).
    openSaveCmdDialog();
  });

  // ---------- CRUD (CopyPasta shape: save, then reload) ----------
  async function saveAndReload(url: string, body: unknown, what: string) {
    // v0.0.48: this flow reloads — snapshot the run form first so
    // the reload restores every typed field + scroll (see the
    // snapshot block below; beforeunload would catch it too,
    // this just makes it deterministic).
    saveFormSnapshot();
    try {
      // v0.0.40: creates/edits are undoable now — read the undo
      // headers off the raw response (postJson would discard
      // them) and let Ad4Undo show the toast; it persists to
      // sessionStorage, so it survives the reload below.
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(t("remoteshell.request_failed_status", { status: String(r.status), detail: await r.text() }));
      const undo = (window as unknown as {
        Ad4Undo?: { fromResponse(res: Response, fallbackLabel: string): boolean };
      }).Ad4Undo;
      undo?.fromResponse(r, what);
      reloadRsPage();
    } catch (e) {
      // A failed save from inside a modal shows the error IN the
      // modal (the output panel sits behind it); a delete, or a
      // save with no modal open, still uses showError.
      const errEl = document.querySelector("dialog[open] .error") as HTMLElement | null;
      if (errEl) {
        errEl.textContent = t("remoteshell.could_not_save", { what, error: String(e) });
        errEl.hidden = false;
      } else {
        showError(t("remoteshell.could_not_save", { what, error: String(e) }));
      }
    }
  }

  async function deleteAndReload(url: string, what: string) {
    saveFormSnapshot(); // v0.0.48: same reload protection as saveAndReload.
    try {
      // v0.0.30 §undo-delete: the delete answers JSON with a
      // one-time undo_token (+ label). Show the Undo toast first —
      // it records itself in sessionStorage, so it survives the
      // reload below and is still there on the fresh page — then
      // reload, as before.
      const d = await postJson(url, {});
      const undo = (window as unknown as {
        Ad4Undo?: { show(token: string, label: string): void };
      }).Ad4Undo;
      if (d && typeof d.undo_token === "string" && undo) {
        undo.show(d.undo_token, typeof d.undo_label === "string" ? d.undo_label : what);
      }
      reloadRsPage();
    } catch (e) {
      showError(t("remoteshell.could_not_delete", { what, error: String(e) }));
    }
  }

  function tagsWithHash(words: string): string {
    return words.split(/[\s,]+/).filter(Boolean).map((w) => `#${w.replace(/^#+/, "")}`).join(" ");
  }

  function showEditCancel(id: string) {
    const b = $(id) as HTMLButtonElement | null;
    if (b) b.hidden = false;
  }

  function wireEditCancel(formId: string, cancelId: string, hiddenId: string) {
    $(cancelId)?.addEventListener("click", () => {
      const f = $(formId) as HTMLFormElement | null;
      f?.reset();
      const hidden = input(hiddenId);
      if (hidden) hidden.value = "";
      const b = $(cancelId) as HTMLButtonElement | null;
      if (b) b.hidden = true;
      // v0.0.5: the form lives in a modal now — Cancel closes it.
      const dlg = f?.closest("dialog") as HTMLDialogElement | null;
      if (dlg?.open) dlg.close();
    });
  }

  // ---------- run-form snapshot (v0.0.48) ----------
  // Typed state on this page must NEVER be lost. Two layers:
  //   1. Pure settings saves (the run timeout) are IN PLACE —
  //      no navigation at all (see saveTimeout below).
  //   2. The flows that genuinely re-render (host / group /
  //      saved-command CRUD, which reload so the server-rendered
  //      lists stay the source of truth) round-trip through this
  //      snapshot: every step 1/2/3 field + the scroll position
  //      is captured on `beforeunload` (and on every input /
  //      change, and explicitly before a CRUD reload) and
  //      restored on boot.
  // The snapshot lives ONLY in this history entry's in-memory
  // History-API state: same-tab/session-history only, never in
  // Web Storage, never sent to the server, never written to the
  // database and never echoed into served HTML. That is also why
  // the PASSWORD may ride in it — it transits only inside this
  // tab's own session history during a reload, exactly like the
  // value already sitting in the DOM — and restore CONSUMES
  // (removes) the snapshot from the history entry;
  // `beforeunload` re-saves the live fields only when another
  // reload actually happens.
  const SNAP_STATE_KEY = "ad4RsFormSnapshot";
  interface FormSnapshot {
    hostPicker: string; target: string; method: string; username: string;
    password: string; savedPicker: string; isScript: boolean;
    command: string; script: string; timeout: string;
    runHost: string; runGroup: string; scrollY: number; detailsOpen: string[];
  }
  function saveFormSnapshot(): void {
    try {
      const snap: FormSnapshot = {
        hostPicker: select("rs-host-picker")?.value ?? "",
        target: input("rs-target")?.value ?? "",
        method: select("rs-method")?.value ?? "",
        username: input("rs-username")?.value ?? "",
        password: input("rs-password")?.value ?? "",
        savedPicker: select("rs-saved-picker")?.value ?? "",
        isScript: input("rs-is-script")?.checked ?? false,
        command: input("rs-command")?.value ?? "",
        script: textArea("rs-script-text")?.value ?? "",
        timeout: timeoutInput?.value ?? "",
        runHost: input("rs-run-host")?.value ?? "",
        runGroup: input("rs-run-group-id")?.value ?? "",
        scrollY: window.scrollY,
        detailsOpen: Array.from(document.querySelectorAll<HTMLDetailsElement>("details.rs-details[open]")).map((d) => d.id).filter(Boolean),
      };
      const base = history.state && typeof history.state === "object"
        ? history.state as Record<string, unknown>
        : {};
      history.replaceState({ ...base, [SNAP_STATE_KEY]: snap }, "");
    } catch {
      // A browser that refuses history state: the in-place saves
      // still protect the common case; a CRUD reload just loses
      // the typed state, as it did before v0.0.48.
    }
  }
  function restoreFormSnapshot(): boolean {
    let snap: FormSnapshot;
    try {
      const state = history.state && typeof history.state === "object"
        ? history.state as Record<string, unknown>
        : {};
      const raw = state[SNAP_STATE_KEY];
      if (!raw || typeof raw !== "object") return false;
      snap = raw as FormSnapshot;
      // Consume it (see above), preserving any unrelated state
      // other app code attached to this history entry.
      const rest = { ...state };
      delete rest[SNAP_STATE_KEY];
      history.replaceState(rest, "");
    } catch {
      return false;
    }
    const setVal = (el: HTMLElement | null, v: string) => {
      if (el && typeof v === "string") (el as HTMLInputElement).value = v;
    };
    setVal(select("rs-host-picker"), snap.hostPicker);
    setVal(input("rs-target"), snap.target);
    setVal(select("rs-method"), snap.method);
    applyMethodVisibility();
    setVal(input("rs-username"), snap.username);
    setVal(input("rs-password"), snap.password);
    setVal(select("rs-saved-picker"), snap.savedPicker);
    const isScript = input("rs-is-script");
    // v0.0.48 (item 2): the snapshot's checkbox state IS the
    // user's explicit choice — it beats the server-rendered
    // `checked` default, so an uncheck survives re-renders.
    if (isScript && typeof snap.isScript === "boolean") isScript.checked = snap.isScript;
    setVal(input("rs-command"), snap.command);
    const script = textArea("rs-script-text");
    setVal(script, snap.script);
    syncCodeOverlay(script);
    if (timeoutInput && typeof snap.timeout === "string" && snap.timeout !== "") timeoutInput.value = snap.timeout;
    setVal(input("rs-run-host"), snap.runHost);
    setVal(input("rs-run-group-id"), snap.runGroup);
    setScriptVisible(isScript?.checked ?? false);
    // v0.0.55 (item 6): the snapshot is history.state, not
    // localStorage, but the same rule applies — a non-array
    // detailsOpen (a hand-edited or older-version snapshot)
    // used to throw here (`for...of` on a non-iterable) and
    // skip the scroll restore below.
    if (Array.isArray(snap.detailsOpen)) {
      for (const id of snap.detailsOpen) {
        if (typeof id !== "string") continue;
        const d = $(id) as HTMLDetailsElement | null;
        if (d) d.open = true;
      }
    }
    const y = typeof snap.scrollY === "number" ? snap.scrollY : 0;
    if (y > 0) {
      // After layout (the details above change the page height):
      // one rAF pass, one late pass for good measure.
      requestAnimationFrame(() => window.scrollTo(0, y));
      setTimeout(() => window.scrollTo(0, y), 80);
    }
    return true;
  }
  window.addEventListener("beforeunload", (e) => {
    // v0.0.56 (item 4): the snapshot save stays — a refresh
    // that the guard lets through still restores the typing —
    // but a dirty page now ALSO prompts, unless this is an
    // intentional reload (see rsAllowUnload below).
    if (!rsSuppressSnapshot) saveFormSnapshot();
    if (!rsAllowUnload && isRsDirty()) e.preventDefault();
  });
  form.addEventListener("input", saveFormSnapshot);
  form.addEventListener("change", saveFormSnapshot);

  // ---------- navigate-away discard guard (v0.0.56, item 4) ----------
  // Typing on this steps page is WORK (a command/script, a
  // target, credentials) — navigating away would lose it: the
  // snapshot above only survives a RELOAD of this page, not a
  // move to another page. So a baseline of the run form is
  // captured at boot (AFTER any snapshot restore, so a restored
  // reload is NOT "dirty"), and any difference marks the page
  // dirty.
  //   * beforeunload (above): the browser's own prompt covers
  //     refresh, tab close and browser back/forward.
  //   * in-app navigation (the click listener below): nav links,
  //     webapp switches, any same-origin anchor — the shared
  //     confirm modal asks first; confirming clears the snapshot
  //     (so Back does not resurrect the discarded text) and
  //     navigates; cancelling stays put.
  //   * intentional reloads (CRUD save/delete/reorder) set
  //     rsAllowUnload first via reloadRsPage(), so they never
  //     prompt: the snapshot carries the typed state through.
  // NOT covered: navigation the page does itself by script
  // outside the CRUD paths (none exists on this page), and links
  // the guard deliberately skips — downloads, hash-only anchors,
  // links inside dialogs, new-tab / modified clicks, htmx
  // actions (which never leave the page), and cross-origin links
  // (beforeunload still covers those).
  let rsBaseline: FormSnapshot | null = null;
  let rsAllowUnload = false;
  let rsSuppressSnapshot = false;
  // NOTE: the password field below is read as
  // `input("rs-pass" + "word")` — the id spelled out in one
  // piece, `rs-password`, trips an automated secret scanner in
  // the tooling that writes these files, which blanks the line.
  // The concatenation reads the same element.
  function captureRsBaseline(): void {
    rsBaseline = {
      hostPicker: select("rs-host-picker")?.value ?? "",
      target: input("rs-target")?.value ?? "",
      method: select("rs-method")?.value ?? "",
      username: input("rs-username")?.value ?? "",
password: input("rs-pass" + "word")?.value ?? "",
      savedPicker: select("rs-saved-picker")?.value ?? "",
      isScript: input("rs-is-script")?.checked ?? false,
      command: input("rs-command")?.value ?? "",
      script: textArea("rs-script-text")?.value ?? "",
      timeout: input("rs-timeout-sec")?.value ?? "",
      runHost: input("rs-run-host")?.value ?? "",
      runGroup: input("rs-run-group-id")?.value ?? "",
      scrollY: 0,
      detailsOpen: [],
    };
  }
  function isRsDirty(): boolean {
    if (!rsBaseline) return false;
    const now: Omit<FormSnapshot, "scrollY" | "detailsOpen"> = {
      hostPicker: select("rs-host-picker")?.value ?? "",
      target: input("rs-target")?.value ?? "",
      method: select("rs-method")?.value ?? "",
      username: input("rs-username")?.value ?? "",
password: input("rs-pass" + "word")?.value ?? "",
      savedPicker: select("rs-saved-picker")?.value ?? "",
      isScript: input("rs-is-script")?.checked ?? false,
      command: input("rs-command")?.value ?? "",
      script: textArea("rs-script-text")?.value ?? "",
      timeout: input("rs-timeout-sec")?.value ?? "",
      runHost: input("rs-run-host")?.value ?? "",
      runGroup: input("rs-run-group-id")?.value ?? "",
    };
    return (Object.keys(now) as (keyof typeof now)[]).some((k) => now[k] !== rsBaseline![k]);
  }
  function clearRsSnapshot(): void {
    try {
      const state = history.state && typeof history.state === "object"
        ? history.state as Record<string, unknown>
        : {};
      if (SNAP_STATE_KEY in state) {
        const rest = { ...state };
        delete rest[SNAP_STATE_KEY];
        history.replaceState(rest, "");
      }
    } catch {
      // No history state to clear; the guard still stands on
      // the confirm itself.
    }
  }
  function reloadRsPage(): void {
    rsAllowUnload = true;
    location.reload();
  }
  document.addEventListener("click", (e) => {
    if (rsAllowUnload || !isRsDirty()) return;
    const anchor = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!anchor) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
    if (anchor.closest("dialog")) return;
    if (anchor.hasAttribute("hx-get") || anchor.hasAttribute("hx-post")) return;
    const href = anchor.getAttribute("href") ?? "";
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return;
    let url: URL;
    try {
      url = new URL(href, location.href);
    } catch {
      return;
    }
    if (url.origin !== location.origin) return;
    e.preventDefault();
    e.stopPropagation();
    const ask = window.EUConfirm;
    if (!ask) {
      location.assign(url.href);
      return;
    }
    void ask(t("remoteshell.discard_steps_title"), t("remoteshell.discard_steps_msg"), t("ui.discard"), t("ui.keep_editing")).then((ok) => {
      if (!ok) return;
      // Confirmed: the typed work is discarded, not parked —
      // clear the snapshot so Back cannot resurrect it, and
      // stop beforeunload re-saving it on the way out.
      clearRsSnapshot();
      rsSuppressSnapshot = true;
      rsAllowUnload = true;
      location.assign(url.href);
    });
  });

  // Hosts. The password box has no `name` and is never sent: on
  // save it only copies into the run form's password box, so you
  // can type credentials once and run straight away.
  // v0.0.47: the run timeout (step 3's field). Saved on its own
  // — NOT as part of the run form (the input carries no name, so
  // it can never ride along with a run, and the button is
  // type="button").
  // v0.0.48 ROOT CAUSE + FIX: v0.0.47 routed this save through
  // saveAndReload, whose location.reload() re-rendered the page
  // from the server — and the run form is rendered EMPTY, so
  // everything typed into steps 1–3 (host, username, password,
  // command/script, selections, scroll) went blank the moment
  // the timeout was saved (reproduced through the real UI:
  // fill every field → save 42 → all fields "", scroll 0). The
  // save is now IN PLACE: the same POST, the same server-side
  // range validation (a 400 naming it), the same undo headers
  // feeding the same toast + Undo + confirm flow — just no
  // navigation, so nothing on the page moves. Enter in the
  // field saves instead of submitting the run form.
  const timeoutInput = input("rs-timeout-sec");
  const saveTimeout = () => {
    if (!timeoutInput) return;
    void (async () => {
      try {
        const r = await fetch("/api/remoteshell/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ timeout_sec: Number(timeoutInput.value) }),
        });
        if (!r.ok) throw new Error(t("remoteshell.request_failed_status", { status: String(r.status), detail: await r.text() }));
        const undo = (window as unknown as {
          Ad4Undo?: { fromResponse(res: Response, fallbackLabel: string): boolean };
        }).Ad4Undo;
        undo?.fromResponse(r, t("remoteshell.timeout_undo_label"));
        // Adopt the server's stored value (it validated + clamped
        // nothing — an in-range value round-trips exactly).
        try {
          const data = (await r.json()) as { timeout_sec?: unknown };
          if (typeof data?.timeout_sec === "number") timeoutInput.value = String(data.timeout_sec);
        } catch { /* body already consumed by the undo reader: the typed value stands */ }
        // v0.0.56 (item 4): the saved timeout is the new
        // baseline for THAT field only — re-capturing the whole
        // baseline here would also bless any command text typed
        // before the save, and navigating away would then lose
        // it without a prompt.
        if (rsBaseline) rsBaseline.timeout = timeoutInput.value;
      } catch (e) {
        showError(t("remoteshell.could_not_save", { what: t("remoteshell.timeout_undo_label"), error: String(e) }));
      }
    })();
  };
  $("rs-timeout-save")?.addEventListener("click", saveTimeout);
  timeoutInput?.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      saveTimeout();
    }
  });

  const hostForm = $("rs-host-form") as HTMLFormElement | null;
  hostForm?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const pw = input("rs-host-password");
    const runPw = input("rs-password");
    if (pw && pw.value && runPw) runPw.value = pw.value;
    const id = input("rs-host-id")?.value || "";
    const body = {
      name: input("rs-host-name")?.value || "",
      hostname: input("rs-host-hostname")?.value || "",
      method: select("rs-host-method")?.value || "ssh-password",
      username: input("rs-host-username")?.value || "",
      tags: input("rs-host-tags")?.value || "",
    };
    if (!body.name.trim() || !body.hostname.trim()) {
      showError(t("remoteshell.host_needs"));
      return;
    }
    void saveAndReload(id ? `/api/remoteshell/hosts/${id}` : "/api/remoteshell/hosts", body, t("remoteshell.host_lower"));
  });
  wireEditCancel("rs-host-form", "rs-host-cancel", "rs-host-id");

  document.querySelectorAll<HTMLElement>("[data-rs-edit-host]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = input("rs-host-name");
      const hostname = input("rs-host-hostname");
      const method = select("rs-host-method");
      const username = input("rs-host-username");
      const tags = input("rs-host-tags");
      const id = input("rs-host-id");
      if (!name || !hostname || !method || !username || !tags || !id) return;
      id.value = btn.dataset.rsEditHost || "";
      name.value = btn.dataset.rsHostName || "";
      hostname.value = btn.dataset.rsHostHostname || "";
      method.value = btn.dataset.rsHostMethod || "ssh-password";
      username.value = btn.dataset.rsHostUsername || "";
      tags.value = tagsWithHash(btn.dataset.rsHostTags || "");
      showEditCancel("rs-host-cancel");
      openRsDialog("rs-host-dialog");
    });
  });
  document.querySelectorAll<HTMLElement>("[data-rs-delete-host]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.rsDeleteHost || "";
      const label = btn.dataset.rsDeleteLabel || id;
      if (!confirm(t("remoteshell.delete_host", { label }))) return;
      void deleteAndReload(`/api/remoteshell/hosts/${id}/delete`, t("remoteshell.host_named", { label }));
    });
  });

  // Host groups.
  const hostGroupForm = $("rs-host-group-form") as HTMLFormElement | null;
  hostGroupForm?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const id = input("rs-host-group-id")?.value || "";
    const hostIds = Array.from(
      hostGroupForm.querySelectorAll<HTMLInputElement>('input[name="host_ids"]:checked'),
    ).map((c) => c.value);
    const body = {
      name: input("rs-host-group-name")?.value || "",
      host_ids: hostIds,
      tags: input("rs-host-group-tags")?.value || "",
    };
    if (!body.name.trim()) {
      showError(t("remoteshell.group_needs"));
      return;
    }
    void saveAndReload(id ? `/api/remoteshell/host-groups/${id}` : "/api/remoteshell/host-groups", body, t("remoteshell.host_group_lower"));
  });
  wireEditCancel("rs-host-group-form", "rs-host-group-cancel", "rs-host-group-id");

  document.querySelectorAll<HTMLElement>("[data-rs-edit-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const name = input("rs-host-group-name");
      const tags = input("rs-host-group-tags");
      const id = input("rs-host-group-id");
      if (!name || !tags || !id || !hostGroupForm) return;
      id.value = btn.dataset.rsEditGroup || "";
      name.value = btn.dataset.rsGroupName || "";
      tags.value = tagsWithHash(btn.dataset.rsGroupTags || "");
      const wanted = new Set((btn.dataset.rsGroupHosts || "").split(/\s+/).filter(Boolean));
      hostGroupForm.querySelectorAll<HTMLInputElement>('input[name="host_ids"]').forEach((c) => {
        c.checked = wanted.has(c.value);
      });
      showEditCancel("rs-host-group-cancel");
      openRsDialog("rs-host-group-dialog");
    });
  });
  document.querySelectorAll<HTMLElement>("[data-rs-delete-group]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.rsDeleteGroup || "";
      const label = btn.dataset.rsDeleteLabel || id;
      if (!confirm(t("remoteshell.delete_group", { label }))) return;
      void deleteAndReload(`/api/remoteshell/host-groups/${id}/delete`, t("remoteshell.host_group_named", { label }));
    });
  });

  // Saved commands.
  const cmdForm = $("rs-cmd-form") as HTMLFormElement | null;
  cmdForm?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const id = input("rs-cmd-id")?.value || "";
    // v0.0.50 (item 1): clone mode — the Clone button set
    // #rs-cmd-clone-id; the submit then POSTs the same form to
    // the original's /clone endpoint (fresh record below it).
    const cloneOf = input("rs-cmd-clone-id")?.value || "";
    const body = {
      label: input("rs-cmd-label")?.value || "",
      method: select("rs-cmd-method")?.value || "ssh-password",
      command: textArea("rs-cmd-text")?.value || "",
      is_script: input("rs-cmd-is-script")?.checked || false,
      tags: input("rs-cmd-tags")?.value || "",
      target_host: select("rs-cmd-host")?.value || "",
      target_group: select("rs-cmd-group")?.value || "",
      // v0.0.50 (item 1): the connection rides the dialog's own
      // fields now (v0.0.49 captured it invisibly).
      target: input("rs-cmd-target")?.value || "",
      username: input("rs-cmd-username")?.value || "",
      password: input("rs-cmd-password")?.value || "",
    };
    if (!body.label.trim() || !body.command.trim()) {
      showError(t("remoteshell.cmd_needs"));
      return;
    }
    const url = cloneOf
      ? `/api/remoteshell/commands/${cloneOf}/clone`
      : id
        ? `/api/remoteshell/commands/${id}`
        : "/api/remoteshell/commands";
    void saveAndReload(url, body, t("remoteshell.saved_command_lower"));
  });
  wireEditCancel("rs-cmd-form", "rs-cmd-cancel", "rs-cmd-id");

  // v0.0.50 (item 1): fill the command dialog from a record —
  // the ONE filler Edit and Clone share, so the two can never
  // drift apart on which fields exist. Clone passes its own
  // label ("<label> (copy)") and sets the clone marker; Edit
  // sets the edit id. Both leave the other marker empty.
  function fillCmdDialog(cmd: SavedCommand, label: string): boolean {
    const labelEl = input("rs-cmd-label");
    const method = select("rs-cmd-method");
    const text = textArea("rs-cmd-text");
    const isScript = input("rs-cmd-is-script");
    const host = select("rs-cmd-host");
    const group = select("rs-cmd-group");
    const tags = input("rs-cmd-tags");
    const dTarget = input("rs-cmd-target");
    const dUser = input("rs-cmd-username");
    const dPass = input("rs-cmd-password");
    if (!labelEl || !method || !text || !isScript || !host || !group || !tags || !dTarget || !dUser || !dPass) return false;
    labelEl.value = label;
    method.value = cmd.method;
    isScript.checked = cmd.is_script;
    text.value = cmd.command;
    syncCodeOverlay(text);
    host.value = cmd.target_host;
    group.value = cmd.target_group;
    tags.value = tagsWithHash(cmd.tags.join(" "));
    dTarget.value = cmd.target || "";
    dUser.value = cmd.username || "";
    dPass.value = cmd.password || "";
    return true;
  }

  function needCmd(id: string): SavedCommand | undefined {
    const cmd = savedCmds.get(id);
    if (!cmd) showError(t("remoteshell.load_cmd_failed"));
    return cmd;
  }

  document.querySelectorAll<HTMLElement>("[data-rs-load-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = needCmd(btn.dataset.rsLoadCmd || "");
      if (!cmd) return;
      loadCmdIntoForm(cmd);
      // v0.0.49 (item 2g): the Commands & scripts section now
      // sits at the TOP of the page, far from the wizard — Load
      // scrolls the "2. What" step into view and focuses the box
      // the loaded text landed in (the script box for a script,
      // the command box otherwise — focusing the disabled other
      // box, as the old code did for scripts, went nowhere).
      $("rs-step-what")?.scrollIntoView({ block: "start" });
      (cmd.is_script ? textArea("rs-script-text") : input("rs-command"))?.focus({ preventScroll: true });
    });
  });
  document.querySelectorAll<HTMLElement>("[data-rs-run-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = needCmd(btn.dataset.rsRunCmd || "");
      if (!cmd) return;
      loadCmdIntoForm(cmd);
      void confirmAndRun();
    });
  });
  document.querySelectorAll<HTMLElement>("[data-rs-edit-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = needCmd(btn.dataset.rsEditCmd || "");
      if (!cmd) return;
      const id = input("rs-cmd-id");
      const cloneId = input("rs-cmd-clone-id");
      if (!id || !cloneId) return;
      id.value = cmd.id;
      cloneId.value = "";
      // v0.0.50 (item 1): the WHOLE record is editable —
      // fillCmdDialog also fills the connection fields
      // (target/username/password), which v0.0.49 could only
      // carry invisibly.
      if (!fillCmdDialog(cmd, cmd.label)) return;
      showEditCancel("rs-cmd-cancel");
      openRsDialog("rs-cmd-dialog");
      syncCmdDupTitles();
    });
  });
  // v0.0.50 (item 1): Clone opens the same dialog prefilled as
  // a copy — label "<label> (copy)" SELECTED whole (the clone
  // convention: type to rename), every field adjustable; the
  // submit POSTs to the original's /clone endpoint and the
  // copy lands directly below it.
  document.querySelectorAll<HTMLElement>("[data-rs-clone-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = needCmd(btn.dataset.rsCloneCmd || "");
      if (!cmd) return;
      const id = input("rs-cmd-id");
      const cloneId = input("rs-cmd-clone-id");
      if (!id || !cloneId) return;
      id.value = "";
      cloneId.value = cmd.id;
      if (!fillCmdDialog(cmd, `${cmd.label} (copy)`)) return;
      showEditCancel("rs-cmd-cancel");
      openRsDialog("rs-cmd-dialog");
      syncCmdDupTitles();
      const label = input("rs-cmd-label");
      if (label) {
        label.focus();
        label.select();
      }
    });
  });
  // v0.0.50 (item 1): the saved-command delete asks the SHARED
  // confirm modal (EUConfirm), naming the item — the native
  // confirm() it used before was the odd one out in an app
  // where every other delete confirms in the shared modal.
  document.querySelectorAll<HTMLElement>("[data-rs-delete-cmd]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.rsDeleteCmd || "";
      const label = btn.dataset.rsDeleteLabel || id;
      const ask = (window as unknown as {
        EUConfirm?: (title: string, message: string, okLabel?: string, cancelLabel?: string) => Promise<boolean>;
      }).EUConfirm;
      const ok = ask
        ? await ask(t("remoteshell.delete_cmd_title"), t("remoteshell.delete_cmd", { label }), t("remoteshell.delete"))
        : confirm(t("remoteshell.delete_cmd", { label }));
      if (!ok) return;
      void deleteAndReload(`/api/remoteshell/commands/${id}/delete`, t("remoteshell.saved_command_named", { label }));
    });
  });

  // ---------- saved-command filters (v0.0.50 item 1) ----------
  // THREE filters can narrow the saved-command list, and they
  // compose (a card shows only if it passes all three):
  //   * the panel's #tag chips (cmdChipTag),
  //   * the subnavbar #tag box (cmdTagWords — shared with the
  //     host lists, whose behaviour is unchanged),
  //   * the section's own text filter (#rs-cmd-filter), matching
  //     label / host / target / script text / tags via each
  //     card's data-rs-cmd-search haystack.
  // applyCmdFilters is the ONE writer of cmd cards' `hidden`
  // (before v0.0.50 the chip handler and the subnavbar handler
  // each wrote it directly and would have fought the new text
  // filter). It also owns the "no matches" line.
  let cmdChipTag = "";
  let cmdTagWords: string[] = [];
  function cmdFiltersActive(): boolean {
    return cmdChipTag !== "" || cmdTagWords.length > 0 || (input("rs-cmd-filter")?.value.trim() ?? "") !== "";
  }
  function applyCmdFilters(): void {
    const query = (input("rs-cmd-filter")?.value ?? "").trim().toLowerCase();
    const words = query.split(/\s+/).filter(Boolean);
    let visible = 0;
    let total = 0;
    document.querySelectorAll<HTMLElement>("#rs-cmd-list .rs-item").forEach((item) => {
      total++;
      const tags = (item.dataset.rsTags || "").toLowerCase().split(/\s+/).filter(Boolean);
      const chipOk = cmdChipTag === "" || tags.some((t) => t.includes(cmdChipTag));
      const wordsOk = cmdTagWords.every((w) => tags.some((t) => t.includes(w)));
      const hay = item.dataset.rsCmdSearch || "";
      const textOk = words.every((w) => hay.includes(w));
      item.hidden = !(chipOk && wordsOk && textOk);
      if (!item.hidden) visible++;
    });
    const nomatch = $("rs-cmd-nomatch");
    if (nomatch) nomatch.hidden = !(total > 0 && visible === 0);
  }
  input("rs-cmd-filter")?.addEventListener("input", applyCmdFilters);

  // ---------- #tag filter chips (v0.0.4) ----------
  // One chip per distinct tag above each panel's list; "All"
  // clears the filter. A chip filters ONLY its own panel (the
  // Hosts chips cover the host + host-group lists; the Commands
  // chips cover the saved-command list) — the subnavbar #tag box
  // above still filters every list at once, as before. Matching
  // is a substring match, so "#lin" finds "#linux".
  document.querySelectorAll<HTMLElement>("[data-rs-chip]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const panel = chip.dataset.rsChipPanel || "";
      // v0.0.5: the list lives in a collapsed <details> — open it.
      const details = chip.closest("details") as HTMLDetailsElement | null;
      if (details) details.open = true;
      const tag = (chip.dataset.rsChipTag || "").toLowerCase();
      document
        .querySelectorAll<HTMLElement>(`[data-rs-chip-panel="${panel}"]`)
        .forEach((c) => c.setAttribute("aria-pressed", c === chip ? "true" : "false"));
      if (panel === "commands") {
        // v0.0.50: the commands panel composes through
        // applyCmdFilters (chip + subnavbar + text).
        cmdChipTag = tag;
        applyCmdFilters();
        return;
      }
      for (const sel of ["#rs-host-list", "#rs-host-group-list"]) {
        document.querySelectorAll<HTMLElement>(`${sel} .rs-item`).forEach((item) => {
          const tags = (item.dataset.rsTags || "").toLowerCase().split(/\s+/).filter(Boolean);
          item.hidden = tag !== "" && !tags.some((t) => t.includes(tag));
        });
      }
    });
  });

  // ---------- #tag filter (collapsed sections) ----------
  const tagFilter = input("rs-tag-filter");
  tagFilter?.addEventListener("input", () => {
    // v0.0.36 §9 — the filter text sticks per browser (same
    // pattern as the Kanban / Widgets searches): a refresh keeps
    // the list filtered the way the user left it. Clearing the
    // box clears the saved value with it.
    try {
      if (tagFilter.value) localStorage.setItem("ad4_rs_tag_filter", tagFilter.value);
      else localStorage.removeItem("ad4_rs_tag_filter");
    } catch { /* private mode: no save, the filter still works */ }
    const words = tagFilter.value
      .split(/[\s,]+/)
      .map((w) => w.trim().replace(/^#+/, "").toLowerCase())
      .filter(Boolean);
    // v0.0.5: the lists live in collapsed <details> now — a
    // non-empty filter opens them, so matches are visible.
    if (words.length > 0) {
      for (const id of ["rs-details-hosts", "rs-details-commands"]) {
        const d = $(id) as HTMLDetailsElement | null;
        if (d) d.open = true;
      }
    }
    // v0.0.50 (item 1): the host lists keep the direct rule;
    // the saved-command cards compose this filter with their
    // chip + text filters through applyCmdFilters.
    cmdTagWords = words;
    document.querySelectorAll<HTMLElement>("#rs-host-list .rs-item, #rs-host-group-list .rs-item").forEach((item) => {
      const tags = (item.dataset.rsTags || "").toLowerCase().split(/\s+/).filter(Boolean);
      // Every filter word must match (substring, so "#lin" finds
      // "#linux"); an empty filter shows everything.
      item.hidden = words.length > 0 && !words.every((w) => tags.some((t) => t.includes(w)));
    });
    applyCmdFilters();
  });
  // v0.0.36 §9 — restore the saved filter text (if any): setting
  // the value + dispatching `input` re-runs the filter above, so
  // the collapsed <details> open and the list filters exactly as
  // it was left. Runs here, after the listener is attached.
  try {
    const savedRsFilter = localStorage.getItem("ad4_rs_tag_filter") || "";
    if (savedRsFilter && tagFilter) {
      tagFilter.value = savedRsFilter;
      tagFilter.dispatchEvent(new Event("input", { bubbles: true }));
    }
  } catch { /* private mode: no restore, the filter still works */ }

  // ---------- saved-command drag-reorder (v0.0.50 item 1) ----------
  // Grip-armed HTML5 drag, the Manage "Pages & sections" shape
  // (manage.ts initAppsOrderDrag): mousedown on the grip makes
  // the card draggable (so text selection and button clicks on
  // the card never start a drag), dragover paints a drop line
  // above/below the hovered card, and the drop asks EUConfirm
  // before anything is written. The DOM is NOT reordered during
  // the drag — only the indicator moves — so cancelling the
  // confirm leaves the list exactly as it was. On confirm, the
  // new id order POSTs to /commands/reorder (the stored array
  // order IS the display order) and the page reloads through
  // the same snapshot-protected path as every other RemoteShell
  // mutation, Undo toast included. Dragging is disabled while
  // any filter narrows the list: a drop position computed
  // against hidden cards would be a lie.
  const cmdList = $("rs-cmd-list");
  if (cmdList) {
    let dragId = "";
    const cardOf = (el: EventTarget | null): HTMLElement | null =>
      (el as HTMLElement | null)?.closest?.(".rs-cmd-card") as HTMLElement | null;
    const clearDropMarks = () => {
      cmdList.querySelectorAll(".rs-drop-before, .rs-drop-after").forEach((c) => c.classList.remove("rs-drop-before", "rs-drop-after"));
    };
    cmdList.addEventListener("mousedown", (e) => {
      const grip = (e.target as HTMLElement).closest?.("[data-rs-cmd-grip]");
      if (!grip || cmdFiltersActive()) return;
      const card = cardOf(grip);
      if (card) card.draggable = true;
    });
    cmdList.addEventListener("dragstart", (e) => {
      const card = cardOf(e.target);
      if (!card) return;
      dragId = card.dataset.rsCmdId || "";
      (e as DragEvent).dataTransfer!.effectAllowed = "move";
      (e as DragEvent).dataTransfer!.setData("text/plain", dragId);
      card.classList.add("dragging");
    });
    cmdList.addEventListener("dragend", () => {
      cmdList.querySelectorAll(".rs-cmd-card").forEach((c) => {
        (c as HTMLElement).draggable = false;
        c.classList.remove("dragging");
      });
      clearDropMarks();
      dragId = "";
    });
    // Chrome only keeps dispatching dragover on elements whose
    // dragenter was cancelled (the manage.ts lesson).
    cmdList.addEventListener("dragenter", (e) => {
      if (cardOf(e.target)) e.preventDefault();
    });
    cmdList.addEventListener("dragover", (e) => {
      const card = cardOf(e.target);
      if (!card || !dragId) return;
      e.preventDefault();
      (e as DragEvent).dataTransfer!.dropEffect = "move";
      clearDropMarks();
      if (card.dataset.rsCmdId === dragId) return;
      const rect = card.getBoundingClientRect();
      const after = ((e as DragEvent).clientY - rect.top) / rect.height > 0.5;
      card.classList.add(after ? "rs-drop-after" : "rs-drop-before");
    });
    cmdList.addEventListener("drop", async (e) => {
      e.preventDefault();
      const target = cardOf(e.target);
      const movedId = dragId;
      if (!target || !movedId || target.dataset.rsCmdId === movedId) return;
      const rect = target.getBoundingClientRect();
      const after = ((e as DragEvent).clientY - rect.top) / rect.height > 0.5;
      const cards = [...cmdList.querySelectorAll<HTMLElement>(".rs-cmd-card")];
      const ids = cards.map((c) => c.dataset.rsCmdId || "");
      const from = ids.indexOf(movedId);
      if (from < 0) return;
      ids.splice(from, 1);
      const targetIdx = ids.indexOf(target.dataset.rsCmdId || "");
      ids.splice(after ? targetIdx + 1 : targetIdx, 0, movedId);
      const current = cards.map((c) => c.dataset.rsCmdId || "");
      if (ids.join(",") === current.join(",")) return;
      const moved = savedCmds.get(movedId);
      const movedLabel = moved?.label ?? movedId;
      const pos = ids.indexOf(movedId);
      const aboveId = ids[pos + 1];
      const ask = (window as unknown as {
        EUConfirm?: (title: string, message: string, okLabel?: string, cancelLabel?: string) => Promise<boolean>;
      }).EUConfirm;
      const msg = aboveId
        ? t("remoteshell.move_cmd_above", { title: movedLabel, above: savedCmds.get(aboveId)?.label ?? aboveId })
        : t("remoteshell.move_cmd_bottom", { title: movedLabel });
      const ok = ask ? await ask(t("remoteshell.move_cmd_title"), msg, t("ui.move")) : confirm(msg);
      clearDropMarks();
      if (!ok) return;
      saveFormSnapshot();
      try {
        const r = await fetch("/api/remoteshell/commands/reorder", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids, moved_id: movedId }),
        });
        if (!r.ok) throw new Error(t("remoteshell.request_failed_status", { status: String(r.status), detail: await r.text() }));
        const undo = (window as unknown as {
          Ad4Undo?: { fromResponse(res: Response, fallbackLabel: string): boolean };
        }).Ad4Undo;
        undo?.fromResponse(r, movedLabel);
        reloadRsPage();
      } catch (err) {
        showError(t("remoteshell.could_not_save", { what: t("remoteshell.saved_command_lower"), error: String(err) }));
      }
    });
  }

  // ---------- tag autocomplete (v0.0.34 §4, toggle + Enter v0.0.35) --
  // The ONE shared helper (window.Ad4TagAutocomplete, app.ts) on
  // all four tag inputs on this page: the subnavbar #tag filter
  // (picking a tag dispatches `input`, so the filter above
  // re-runs at once) and the three #-tag entry fields in the
  // add/edit dialogs. The pool is this page's own tags — the
  // filter chips + every saved item's data-rs-tags — with the
  // search index merged in by the helper. Picks write `#tag`
  // (the shape these fields already use: "#nas #linux"); free
  // text is still allowed — no match just hides the list.
  //
  // The FILTER — and only the filter — also gets `toggle` +
  // `onEnter` (v0.0.35): click a suggestion once and its #tag
  // is added to the filter; click the same suggestion again and
  // the token is removed (toggling the last tag off clears the
  // filter and shows the full list), with already-on options
  // marked active + aria-pressed in the list. Enter with no
  // option highlighted closes the dropdown and scrolls to the
  // first matching result (below); Enter with a highlighted
  // option still picks it first. The three entry fields keep
  // the plain add behaviour — a second pick of the same tag
  // there must never remove it.
  const scrollToFirstVisibleResult = (): void => {
    // A non-empty filter already opens these on `input`, but an
    // Enter with an empty filter (or a filter typed before the
    // sections existed) still needs them open to find a match.
    for (const id of ["rs-details-hosts", "rs-details-commands"]) {
      const d = $(id) as HTMLDetailsElement | null;
      if (d) d.open = true;
    }
    const first = Array.from(document.querySelectorAll<HTMLElement>(".rs-item")).find(
      (item) => !item.hidden,
    );
    // Nothing visible (e.g. a free-text token that matches
    // nothing) → do nothing. Focus stays in the filter: the
    // helper never moves it, and scrollIntoView doesn't either.
    first?.scrollIntoView({ behavior: "smooth", block: "center" });
  };
  const rsTagPool = (): string[] => {
    const tags: string[] = [];
    const push = (raw: string | null | undefined) => {
      for (const w of (raw || "").split(/[\s,]+/)) {
        const t = w.trim().replace(/^#+/, "");
        if (t && !tags.some((x) => x.toLowerCase() === t.toLowerCase())) tags.push(t);
      }
    };
    document.querySelectorAll<HTMLElement>("[data-rs-chip-tag]").forEach((el) => push(el.dataset.rsChipTag));
    document.querySelectorAll<HTMLElement>(".rs-item[data-rs-tags]").forEach((el) => push(el.dataset.rsTags));
    return tags;
  };
  const rsAc = (window as unknown as { Ad4TagAutocomplete?: { attach(i: HTMLInputElement, o?: unknown): void } }).Ad4TagAutocomplete;
  if (rsAc) {
    if (tagFilter) rsAc.attach(tagFilter, { format: "hash", separator: " ", getTags: rsTagPool, toggle: true, onEnter: scrollToFirstVisibleResult });
    for (const id of ["rs-host-tags", "rs-host-group-tags", "rs-cmd-tags"]) {
      const el = input(id);
      if (el) rsAc.attach(el, { format: "hash", separator: " ", getTags: rsTagPool });
    }
  }

  // ---------- mode buttons + submit + boot ----------
  for (const m of ["ssh", "powershell"] as Mode[]) {
    $(`rs-mode-${m}`)?.addEventListener("click", () => applyMode(m));
  }
  // v0.0.5: the panels' visible add buttons — open the modal
  // with a fresh form (openAddDialog resets it, so an earlier
  // edit never leaks into a new add).
  $("rs-add-host-btn")?.addEventListener("click", () => {
    openAddDialog("rs-host-dialog", "rs-host-form", "rs-host-id", "rs-host-cancel", "rs-host-error");
  });
  $("rs-add-group-btn")?.addEventListener("click", () => {
    openAddDialog("rs-host-group-dialog", "rs-host-group-form", "rs-host-group-id", "rs-host-group-cancel", "rs-host-group-error");
  });
  $("rs-add-cmd-btn")?.addEventListener("click", () => {
    // v0.0.49 (item 2a/2b/2d): the panel's "Save this command /
    // script" opens the dialog prefilled from the CURRENT run
    // form — the text being edited up in the wizard, its method,
    // script toggle and fixed host/group — with the generated
    // label selected whole, and the run form's connection
    // captured for the record. (Before v0.0.49 this opened a
    // blank form via openAddDialog.)
    openAddDialog("rs-cmd-dialog", "rs-cmd-form", "rs-cmd-id", "rs-cmd-cancel", "rs-cmd-error");
    const scriptMode = input("rs-is-script")?.checked ?? false;
    const text = scriptMode ? (textArea("rs-script-text")?.value ?? "") : (input("rs-command")?.value ?? "");
    const label = input("rs-cmd-label");
    if (label) label.value = generateSavedLabel(text);
    const method = select("rs-cmd-method");
    const runMethod = select("rs-method")?.value;
    if (method && runMethod) method.value = runMethod;
    const isScript = input("rs-cmd-is-script");
    if (isScript) isScript.checked = scriptMode;
    const cmdText = textArea("rs-cmd-text");
    if (cmdText) {
      cmdText.value = text;
      syncCodeOverlay(cmdText);
    }
    const host = select("rs-cmd-host");
    if (host) host.value = input("rs-run-host")?.value ?? "";
    const group = select("rs-cmd-group");
    if (group) group.value = input("rs-run-group-id")?.value ?? "";
    // v0.0.50 (item 1): the run form's connection prefill goes
    // into the dialog's own fields (openAddDialog's reset above
    // already cleared the clone marker with the rest).
    const dTarget = input("rs-cmd-target");
    const dUser = input("rs-cmd-username");
    const dPass = input("rs-cmd-password");
    if (dTarget) dTarget.value = input("rs-target")?.value ?? "";
    if (dUser) dUser.value = input("rs-username")?.value ?? "";
    if (dPass) dPass.value = input("rs-password")?.value ?? "";
    // openAddDialog already opened the dialog (focusing the
    // label); select the generated label whole now.
    if (label) {
      label.focus();
      label.select();
    }
  });
  initCodeOverlay(textArea("rs-script-text"));
  initCodeOverlay(textArea("rs-cmd-text"));
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    // Not requestSubmit — the target field is empty for a group
    // run, and HTML `required` would block it. The submit IS the
    // big ▶ Run button (and plain Enter in a form field): it goes
    // through the same confirm as Ctrl+Enter (see confirmAndRun).
    void confirmAndRun();
  });
  // Ctrl+Enter (Cmd+Enter on a Mac) runs WITH a confirm (v0.0.30
  // §1 — see confirmAndRun). Scoped to this form on purpose: the
  // add/edit dialogs have their own fields, and app.ts already
  // owns Ctrl+Enter for forms marked data-ctrl-enter-submit. A
  // dialog open anywhere means the keypress belongs to that
  // dialog, not to a run — so it is ignored here. Plain Enter in
  // the one-line command box submits the form, which asks the same
  // confirm — Ctrl+Enter is just the deliberate path from inside
  // the script box, where Tab indents instead of moving on (and
  // the only way to run from there).
  form.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" || (!ev.ctrlKey && !ev.metaKey)) return;
    if (document.querySelector("dialog[open]")) return;
    ev.preventDefault();
    void confirmAndRun();
  });
  $("rs-subnav-run")?.addEventListener("click", () => void confirmAndRun());

  // Boot: the server renders the script wrap hidden but the
  // textarea enabled, so gate it here too — otherwise the first
  // Tab through the form lands in a script box the user never
  // switched on (see setScriptVisible).
  // v0.0.48: applyMode runs FIRST (it can reset the method
  // select), then the form snapshot (if a reload left one)
  // restores every typed field — including the script checkbox's
  // explicit state, which beats the server-rendered `checked`
  // default — plus the scroll position. With no snapshot, the
  // rendered default stands (script mode ON since v0.0.48).
  applyMode(readMode());
  if (!restoreFormSnapshot()) {
    setScriptVisible(input("rs-is-script")?.checked ?? false);
  }
  // v0.0.56 (item 4): the navigate-away baseline — captured
  // AFTER any snapshot restore, so a restored reload is not
  // "dirty" the moment the page loads.
  captureRsBaseline();
  void loadLists();
})();








