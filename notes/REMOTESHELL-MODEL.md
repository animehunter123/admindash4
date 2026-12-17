
# RemoteShell — how commands and runs are modeled (v0.0.38)

RemoteShell (`/remoteshell`) runs commands on homelab servers from
the browser: one-off commands, saved commands and scripts, command
groups, and whole host groups. This guide is the **data model and
execution model** — what is stored, what a "run" is, and what is
deliberately never stored.

Code: `backend/src/apps/remoteshell/mod.rs` (read its module header
first — it is the transport contract), shapes in
`backend/src/model.rs`, frontend in
`frontend/src/apps/remoteshell.ts`. Everything lives in the
`remoteshell` section of `data/admindash4.json`.

## 1. The stored model (`RemoteShellFile`)

```rust
pub struct RemoteShellFile {
    pub groups: Vec<RemoteGroup>,            // legacy v0.0.2 command groups
    pub jobs: Vec<RemoteJob>,                // run history, newest first, cap 50
    pub ssh_key_path: Option<String>,
    pub hosts: Vec<RemoteHost>,              // v0.0.3
    pub host_groups: Vec<RemoteHostGroup>,   // v0.0.3
    pub saved_commands: Vec<SavedCommand>,   // v0.0.3
}
```

### Hosts — `RemoteHost`

`{ id, name, hostname, method, username, tags }`. A saved target
you pick instead of typing a hostname each time.

> **No password is ever stored — by construction.** The host
> create/update form has no password field at all, so there is
> nothing to accidentally persist. SSH-password runs ask for the
> password per run; key runs use `ssh_key_path` or
> `data/ssh_keys/id_rsa`.

### Host groups — `RemoteHostGroup`

`{ id, name, host_ids, tags }` — a named list of host ids. Running
on a group runs the same command/script on **every** host in it,
one output section per host.

### Saved commands — `SavedCommand`

`{ id, label, method, command, is_script, tags, target_host,
target_group, created_at, updated_at }`. `command` is one line for
a command, multi-line when `is_script` is true. `target_host` /
`target_group` optionally remember where it usually runs.

### Legacy groups — `RemoteGroup` / `RemoteCommand`

`{ name, commands: [{ label, target, method, username, command }] }`
— the original v0.0.2 "buttons" model. Still runnable
(`POST /api/remoteshell/run-group`), and **lazily migrated**: the
first time the page loads with `saved_commands` empty, each old
`RemoteCommand` becomes a `SavedCommand` tagged with its old group
name, pointed at a saved host created from its target/method/
username (`migrate_legacy_groups`). The old `groups` data is kept
as-is; the migration runs at most once because afterwards
`saved_commands` is non-empty.

### Jobs — `RemoteJob` (the run record)

One record **per command**, newest first, last **50** kept:

`{ id, label, target, method, command, stdout, stderr, rc,
error_msg, started_at, finished_at, host, tags }`

- A group run records one job per command, labeled
  `group: <name> / <label>`.
- `host` is the saved-host id ("" for an ad-hoc target); `tags` are
  copied from the host / saved command **at run time**, so later
  tag edits don't rewrite history.
- `details` in API responses is always `{method, target}` — never
  secrets, never a password, only a key *path*.

## 2. Transports (`method`)

| Method | How it really runs | Notes |
|---|---|---|
| `bash` | `bash -c` **locally, on this container** | Local targets only — see the guard below |
| `ssh-key` | `ssh2` crate (vendored libssh2, no `ssh` binary) | Key from `ssh_key_path` or `data/ssh_keys/id_rsa`. Host keys are **not** verified (matches the old Flask behavior — homelab only) |
| `ssh-password` | Same `ssh2` session, password auth | Password is per-request, never stored, never logged |
| `powershell-winrm` | `winrm-rs` over HTTP **5985 + NTLM** | `powershell` is kept as an alias. A `DOMAIN\user` username is split into domain + user for NTLM |

There is **no silent local fallback** and no shelling out to `ssh`,
`sshpass` or `pwsh` — those paths existed in v0.0.1 and were removed
because they lied about where a command ran.

### The bash guard

`bash` + a remote target is refused before anything runs, with
`BASH_REMOTE_MSG`: *"bash runs on THIS container — choose ssh-key,
ssh-password or powershell-winrm for a remote host"*. (v0.0.1 ran
bash for any target, so `bash` + target `myserver` + `hostname`
cheerfully returned the container's own hostname with rc=0.)

## 3. Timeouts and sessions

- The run timeout is a **setting** since v0.0.47:
  `remoteshell.timeout_sec` in admindash4.json (schema v28),
  edited from the step-3 field on the RemoteShell page, default
  **15**, accepted range 1–3600 (the settings endpoint rejects
  anything outside with the range in the message; readers clamp
  via `run_timeout_sec`, so a hand-edited file can never escape
  it). Every RemoteShell run kind reads that one value — single
  commands, multi-line scripts, SSH, PowerShell, host groups —
  and the kill messages name the configured seconds (catalog
  keys `remoteshell.err_timeout*`). SSH: the `ssh2` session
  timeout is the configured seconds, inside `spawn_blocking`
  (ssh2 is blocking), with an outer Tokio timeout of
  configured+5 s that only guards a wedged thread. WinRM:
  `run_winrm_with_timeout(configured)`. Saving the setting is a
  normal RemoteShell mutation (atomic persist, Undo, History —
  kind `remoteshell-settings`). Before v0.0.47 the value was
  the hard-coded constant `TIMEOUT_SEC` = 15; the constant
  survives only as `DEFAULT_TIMEOUT_SEC`, the default.
- The DNS/DHCP Cleaner reuses this module's WinRM path but passes
  **its own longer budgets** (`run_winrm_with_timeout` /
  `run_winrm_many_with_timeout`) for bulk work. Those never change
  the RemoteShell budget, and the RemoteShell setting never
  changes theirs — see DNS-DHCP-CLEANER.md §5.
- **Connection reuse within a run:** consecutive group commands
  that share one connection (same SSH target + method + username,
  or same WinRM target + username) share **one** session/shell,
  opened once. Each command still gets its own configured-timeout
  budget and its own output section and job record.

## 4. The three ways to run

| Endpoint | Shape |
|---|---|
| `POST /api/remoteshell/execute` | One command, one target |
| `POST /api/remoteshell/run-group` | Every command in a legacy group, sequentially |
| `POST /api/remoteshell/run-script` | One multi-line script as a single session: SSH feeds it to `bash -s` on stdin, WinRM runs it as one PowerShell block, bash uses `bash -c` |
| `POST /api/remoteshell/run-host-group` | One command/script across every host in a host group |

Responses keep the old Flask API's shape:
`{ stdout, stderr, rc, error_msg, details }` per command
(`ExecuteResp`, `RunGroupResp`, `HostGroupResult`/`HostGroupResp`).

CRUD endpoints mirror the model: `/api/remoteshell/hosts`,
`/hosts/{id}`, `/hosts/{id}/delete`, `/host-groups…`,
`/commands…` (saved commands), and `GET /api/remoteshell/jobs` for
history. The page itself is `GET /remoteshell`.

## 5. Frontend model

- The page's **mode switch** (SSH username/password vs
  PowerShell/WinRM) only changes which form fields are shown and
  which `method` is sent. It is a browser preference, kept in
  `localStorage` under `admindash4.remoteshell.mode` — it is not
  server state.
- Password fields are write-only in spirit: typed per run, sent
  with that request, never echoed back into the page's saved data.

## 6. Worked example

Saving a host and a command, then running the command on a host
group, produces:

```text
hosts:        [{ id:"h1", name:"NAS", hostname:"nas.lab.local",
                 method:"ssh-key", username:"root", tags:["storage"] }]
host_groups:  [{ id:"g1", name:"Linux boxes", host_ids:["h1"], tags:[] }]
saved_commands:[{ id:"c1", label:"Disk free", method:"ssh-key",
                 command:"df -h /", is_script:false,
                 target_group:"g1", … }]
jobs:         [{ label:"Disk free", target:"nas.lab.local",
                 method:"ssh-key", command:"df -h /",
                 stdout:"…", rc:0, host:"h1", tags:["storage"], … },
               … one per host …]
```

## Where to look in the code

| Topic | File |
|---|---|
| Transport contract, timeouts, bash guard | `backend/src/apps/remoteshell/mod.rs` (header, `DEFAULT_TIMEOUT_SEC` / `run_timeout_sec`, `BASH_REMOTE_MSG`, `bash_guard`) |
| Stored shapes | `backend/src/model.rs` (`RemoteShellFile`, `RemoteHost`, `RemoteHostGroup`, `SavedCommand`, `RemoteJob`) |
| Legacy migration | `migrate_legacy_groups` in `mod.rs` |
| WinRM reuse by the cleaner | `run_winrm*` in `mod.rs`; `notes/DNS-DHCP-CLEANER.md` |
| Page behavior | `frontend/src/apps/remoteshell.ts` |


