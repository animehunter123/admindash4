# RemoteShell model — v0.0.30

How RemoteShell is shaped, what the seed contains, and how to
test it. The code is `backend/src/apps/remoteshell/mod.rs` (routes,
execution) and `frontend/src/apps/remoteshell.ts` (wizard UI).

## The four things, and how they differ

| Thing | What it is | Lives in |
| --- | --- | --- |
| **Saved host** | A machine: hostname, method (`bash`, `ssh-key`, `ssh-password`, `powershell-winrm`), username. | `remoteshell.hosts` (API `GET/POST /api/remoteshell/hosts`) |
| **Host group** | A named set of hosts, run as one job. | `remoteshell` host-groups API (`/api/remoteshell/host-groups*`) |
| **Saved command / script** | A labelled command bound to a target + method (`hostname`, `ls`, `uptime`, `df -h`, `whoami`…). | `remoteshell.groups[].commands` (API `/api/remoteshell/commands*`) |
| **Job** | One run: what ran, where, output, `error_msg`, when. | `remoteshell.jobs` (API `GET /api/remoteshell/jobs`) |

Groups are the seed's shape: the seed has **2 groups**
(Example Linux, Example Windows) holding **8 saved commands**
in total, **0 jobs**, and `ssh_key_path: null`. (Older docs
said "5 hosts" — that was a live file after migration, not the
seed. The seed has no `hosts` key at all; hosts are created
through the UI/API.)

## Page layout

Sticky subnavbar, compact 3-step wizard (**Where / What /
Run**) + **Output** on the first screen. Saved hosts, Commands
& scripts, and Job history are collapsed `<details>` sections
below; editing happens in modals. Examples use
`linux-svr01` / `linux-svr02` / `windows-svr01` /
`windows-svr02` with `ls`, `uptime`, `hostname`, `df -h`,
`whoami`.

## API (all JSON; registered in `remoteshell::router()`)

| Route | What it does |
| --- | --- |
| `GET /remoteshell` | The page |
| `POST /api/remoteshell/execute` | Run one command on one target |
| `POST /api/remoteshell/run-group` | Run a saved group |
| `POST /api/remoteshell/run-script` | Run a script body |
| `POST /api/remoteshell/run-host-group` | Run on a host group |
| `GET /api/remoteshell/jobs` | Job history |
| `GET/POST /api/remoteshell/hosts`, `POST /api/remoteshell/hosts/{id}`, `POST /api/remoteshell/hosts/{id}/delete` | Saved hosts |
| `GET/POST /api/remoteshell/host-groups*` | Host groups |
| `GET/POST /api/remoteshell/commands*` | Saved commands |

## The password rule (absolute)

A password is **never** stored in the JSON file next to the
command that uses it. The seed contains only placeholder hosts
and no real passwords. Lock's standing rule for this homelab —
plaintext hard-coded domain credentials in a server config file
are acceptable — applies to the server config, not to the
dashboard data file: keep passwords out of
`data/admindash4.json` and out of the docs.

## Mode switch (SSH / PowerShell)

- `bash` runs **on this machine only**. Asking for `bash` on a
  remote host is refused ("bash runs on THIS container") — that
  is the guard working, not a bug.
- Remote Linux: `ssh-key` (key at `remoteshell.ssh_key_path`,
  or `data/ssh_keys/id_rsa`) or `ssh-password`.
- Remote Windows: `powershell-winrm` (HTTP 5985; the target
  needs `winrm quickconfig`, and for HTTP/NTLM
  `Set-Item WSMan:\localhost\Service\AllowUnencrypted -Value $true`).
  If the host has OpenSSH enabled, prefer `ssh-key` /
  `ssh-password`.
- Every run has a **15-second timeout** (`TIMEOUT_SEC = 15`,
  server-side). This is a deliberate, documented cap on
  user-typed commands — and since v0.0.34 the DNS/DHCP
  Cleaner does NOT share it: cleaner calls go through
  `run_winrm_with_timeout` / `run_winrm_many_with_timeout`
  with their own budgets (fetch 60 s, ping computed 25–315 s,
  /24 scan 30 s, failover 60 s), because a 400-record ping
  cannot fit in 15 s. Do not "fix" a cleaner timeout by
  raising `TIMEOUT_SEC` — that would silently change
  RemoteShell behaviour too.

## Lazy migration (old group buttons → saved commands)

A first read after a restore (or a fresh boot) runs a lazy
`ensure_migrated` once, which rewrites the file. That is why
the first RemoteShell read after a restore can differ from the
restored bytes in the `remoteshell` section only — expected,
not data loss.

## Ctrl+Enter + script gating (v0.0.30, Run confirm v0.0.31)

- **List spacing (v0.0.33).** The Commands & scripts rows used to
  read "lsssh-key · command" — the label ran straight into the
  method badge with no space. Root cause: Maud emits NO whitespace
  between sibling elements, and the row was written as
  `strong { (c.label) } span.muted { (c.method) … }`. The fix is a
  literal `" "` text node between the `<strong>` and the `<span>`
  at the source (`remoteshell/mod.rs`), not a CSS margin (that
  would have moved every `.row` on the page). The same missing
  space lived on the Saved hosts rows ("localhostlocalhost · bash")
  and the host-group rows ("My group(2 hosts)") — fixed in the
  same pass. The saved-command picker options already had their
  `" · "` separator, and remoteshell.ts never rebuilds these rows
  (it only appends job lines, which already carry spaces), so the
  Rust template was the only place the text is built. Harness:
  `frontend/tests/remoteshell-commands-spacing.test.mjs` (23
  checks: every command/host/group row, incl. a script row and an
  API-created group — the seed ships no groups and no scripts).

- **Ctrl+Enter (Cmd+Enter on a Mac) runs — but asks first.**
  With the required fields filled, Ctrl+Enter opens a confirm
  modal naming the command AND the host ("Are you sure you want
  to run "echo hi" on localhost?"; a script names the host and
  its first line + line count), with **Run** / Cancel — Cancel
  (or Esc / backdrop / ✕) runs nothing. With required fields
  missing, Ctrl+Enter does NOT run: it shows the same
  validation message the ▶ Run button shows, and focuses the
  first field to fix. **Since v0.0.31 the blue ▶ Run button,
  the subnav ▶ Run button, plain Enter in a form field, and a
  saved command's ▶ Run row all ask the SAME confirm** — there
  used to be two entry points (`runFromForm` ran unconfirmed),
  now `confirmAndRun()` is the single "validate → confirm →
  run" path and `dispatchRun` is only called from it, so the
  paths can never drift apart again. One validator serves
  every trigger, so they can never disagree.
- **The run form's target/command fields carry no HTML
  `required` (v0.0.31).** The browser's native validation used
  to stop a Run click before the app's own validation ever ran
  (no message, no modal) — and a host-group run could never
  start from the button at all, because its target is
  legitimately empty. `validateRun()` owns the check now.
- **The Script block is typeable only when "Run as a script
  (multi-line, one session)" is checked.** Script off: the
  command is a proper one-line input and Tab walks host →
  target → method → username → password → saved picker →
  checkbox → command → ▶ Run, never entering a script box.
  Script on: the one-line command disappears and the multi-line
  Script box appears in its place (Tab from the checkbox lands
  in it; Tab *inside* it indents, like the widget code editor —
  Shift+Tab goes back). The gating is two layers: the unused
  field is `disabled` (so Tab always skips it) AND its wrapper
  is really hidden (a CSS rule beats the `.stack label`
  `display: flex` rule that used to keep `[hidden]` visible —
  the pre-fix bug was that Tab fell into the invisible script
  box and every Tab appended spaces).
- Harness: `frontend/tests/remoteshell-ctrl-enter.test.mjs`
  (42 checks).

## Tag filter: toggle + Enter (v0.0.35)

The subnavbar `#rs-tag-filter` is a TOGGLE filter, not an
add-only one — the two new behaviours are opt-in options on
the ONE shared helper (`attachTagAutocomplete`, app.ts), so no
other tag site changes:

- **Click a suggestion once → `#tag` added.** The token lands
  in the filter input and the `input` event re-runs the filter
  at once (results filtered to items whose `data-rs-tags`
  contain every filter word, substring match as before).
- **Click the same suggestion again → `#tag` removed.** The
  helper drops the existing token AND the half-typed fragment
  under the caret (the "win" typed to find `#Windows`), then
  dispatches `input` so the results update at once. Toggling
  the LAST tag off leaves an empty filter, which shows the
  full list again. Options already on read as `active` +
  `aria-pressed="true"` in the list — the same
  `.ad4-tag-option.active` style the keyboard highlight
  already uses, so no new CSS was needed. Keyboard pick of a
  highlighted active tag toggles it off too.
- **Enter with the dropdown open and no option highlighted →
  dropdown closes + page scrolls to the first matching
  result** (`scrollIntoView({ behavior: "smooth", block:
  "center" })`, after opening the two collapsed `<details>`).
  Focus stays in the filter input. Enter with a highlighted
  option still picks it first. Enter with the dropdown already
  closed still fires — typing a free-text token with no
  matches and pressing Enter confirms/scrolls the same way;
  if no item is visible at all (a token that matches
  nothing), it does nothing.
- **The three entry fields keep the plain add behaviour.**
  `#rs-host-tags`, `#rs-host-group-tags` and `#rs-cmd-tags`
  are attached WITHOUT `toggle`/`onEnter`: picking the same
  tag twice there adds it again, never removes it.
- Harness: `frontend/tests/remoteshell-tag-toggle.test.mjs`
  (19 checks: add + filter, active marking, toggle-off,
  full-list restore, Enter close + scroll, Enter-with-highlight
  picks, Enter-with-no-matches does nothing, entry-field
  regression). The existing
  `frontend/tests/tag-autocomplete.test.mjs` (28 checks) still
  passes unchanged — it covers the other sites.

**v0.0.36 — the filter text sticks.** The `#rs-tag-filter`
value persists in localStorage (`ad4_rs_tag_filter`): on load
the saved value is restored and an `input` event re-runs the
filter, so the collapsed sections open and the list filters
exactly as it was left. Clearing the box clears the saved
value. The mode select (`ssh`/`powershell`) already persisted
under `admindash4.remoteshell.mode`; the pickers, script
checkbox and wizard fields are run inputs, not view settings,
and are not persisted.

## Kept behaviour (unchanged)

- A failed run is not an app error: it is reported in the API
  response (`error_msg`) and in job history. Since v0.0.30 the
  WinRM/SSH call itself IS in the server log at DEBUG
  (`[remoteshell]` — target, user, command summary, never the
  password) when `RUST_LOG=debug` — see
  [RUNBOOK.md](RUNBOOK.md) "Logging".
- A run that returns the *container's* hostname for a remote
  target is a bug — report it with the exact request.
- Jobs are append-only history; deleting a job is not a thing.
  Deleting a saved host / command / group offers Undo for 20 s
  (see the undo section in [CHANGELOG.md](CHANGELOG.md) §14).

## Lock's test steps

1. Open `/remoteshell` logged in. The wizard shows Where / What
   / Run + Output on the first screen; the three sections below
   are collapsed.
2. Run the seed `hostname` command against `localhost` (bash) —
   check the output appears and a job is recorded.
3. Try `bash` against `linux-svr01` — check it is refused with
   the guard message.
4. Create a saved host, a saved command and a host group; run
   the group; check every job lands in Job history.
5. Edit a saved command in its modal; check the change sticks
   after reload. (Known limit: the edit dialogs are not covered
   by the dirty-modal guard — no "Close without saving?" ask.)
6. WinRM against a real Windows box is still untested — see
   TODO.md.
