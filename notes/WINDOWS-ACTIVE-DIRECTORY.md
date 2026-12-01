# Windows domain auto-login (SSO) — admindash4 v0.0.30

How a domain-joined Windows machine logs into admindash4
without typing a password. This is **SSO via a trusted reverse
proxy**, not a direct LDAP bind from the app: the proxy
authenticates the user (Kerberos/NTLM) and passes the proven
username to the app in an HTTP header. The app trusts that
header completely — that is the whole design, and the whole risk.

> Status: the code path exists and is carried over from
> eudashboard2. It has **not** been tested against a real domain
> controller in this round (no AD lab in the VM). Lock has an AD
> service test account and a domain-joined Windows 10 box for
> testing. If it fails, report exactly what `/auth/whoami`
> returns and what the proxy sent.

## How it works

1. The browser asks the proxy for the dashboard. The proxy
   (nginx or Apache) authenticates the Windows user and sets a
   header with the username, e.g. `X-Remote-User: CORP\alice`.
2. The app reads the header named by the environment variable
   `TRUST_REMOTE_USER_HEADER` (`backend/src/config.rs`).
   `clean_remote_user` in `backend/src/auth.rs` normalises the
   value (`CORP\alice` → `alice`, case-insensitive match).
3. The viewer is built from that username:
   - if the name is in `REMOTE_ADMINS` (env, comma-separated,
     lowercased), the role is **admin**;
   - else if the name matches a row in `domain_users`
     (`data/admindash4.json`, seed: `bob` / Bob), the role is the
     domain default;
   - else the role is `REMOTE_DEFAULT_ROLE` (env, default
     `user`).
   Roles are `user` < `editor` < `admin`.
4. No password is checked for SSO users — the proxy already did
   the authentication. Password login (`/login`) still works
   alongside it for the local accounts (`admin`, `editor`, `sas`).

The AD settings page (`/admin/ad`, `GET` + `POST`, plus
`POST /admin/ad/test` in `backend/src/ad.rs`) stores the
domain/service-account details in the data file under the `ad`
key (`domain`, `username`, `password`, `enabled` — all empty /
`false` in the seed) and shows the exact proxy snippet to use,
including the current `TRUST_REMOTE_USER_HEADER` value and a
`curl -H "<header>: CORP\alice" http://<dashboard-host>/auth/whoami`
test command.

## Proxy snippets

nginx (the page in the app renders this with your header name):

```nginx
proxy_set_header <TRUST_REMOTE_USER_HEADER> $remote_user;
```

Apache:

```apache
RequestHeader set <TRUST_REMOTE_USER_HEADER> %{REMOTE_USER}s
```

## The one rule

**Do not expose the app directly to the network while
`TRUST_REMOTE_USER_HEADER` is set.** Anyone who can reach the app
can send the header themselves and become any user, including an
admin. The dashboard must sit behind the authenticating proxy
(and the proxy must strip the header from outside requests).
This is stated on the `/admin/ad` page itself.

## Test it (Lock's lab)

1. On the domain-joined Windows 10 box, log in as the AD test
   account and open the dashboard through the proxy.
2. Check `GET /auth/whoami` — it should show the domain username
   and the expected role.
3. Check Manage opens (admin) or is refused (non-admin) as the
   role dictates.
4. Log out / open an InPrivate window without SSO and check
   password login still works (`sas` / `operator`).
5. `POST /admin/ad/test` from Manage → AD should report the
   connection result; a failure there is a config problem, not
   an app crash — read the message it returns.

## What is NOT here

- There is no LDAP lookup of group membership: admin-ness comes
  from the `REMOTE_ADMINS` env list, not from AD groups.
- `domain_users` is a display/allow list kept in the JSON file;
  it is not synced from AD. Edit it in Manage → Users.

## DNS/DHCP Cleaner — enable/disable + WinRM execution (v0.0.30)

The cleaner (`/dns-dhcp-cleaner`, full guide in
[DNS-DHCP-CLEANER.md](DNS-DHCP-CLEANER.md)) is gated four
ways, in this order. **First, the master flag:** the
**"Active Directory / DNS tools"** switch in Manage → Site
settings (`ad.ad_tools_enabled` in `admindash4.json`, **off by
default even for admins**). While it is off, `/admin/ad` and
`/dns-dhcp-cleaner` are hidden entirely and a visit redirects
home with a toast naming the master switch as the blocker. The
switch cannot live on `/admin/ad` itself — that page is hidden
while the flag is off. **Then** the apps row — which since
v0.0.30 ships **all off** (homepage / navbar anon / navbar
logged-in all false), so the cleaner is hidden until an admin
checks at least one box; while the master flag is off the row's
three checkboxes render disabled with a note pointing at the
master switch, and saving the table never zeroes the stored
row — **then** this page's **"Enable DNS/DHCP Cleaner"**
checkbox (`AdFile::cleaner_enabled`, on by default so an
upgrade never suddenly hides the page), **then** the cleaner's
own "Enable cleaner" switch (its Settings section). The denial
names whichever gate blocked. Turn the master flag off to
disable both AD pages at once without touching the other
switches. Upgrades set the master flag from the cleaner's
previous state (schema step v17→v18: on only when both
`cleaner_enabled` and the cleaner's own `enabled` were
explicitly true).

Execution: the cleaner runs its PowerShell on the configured DC
/ DHCP server through the existing RemoteShell WinRM path
(`run_winrm` / `run_winrm_many` in
`backend/src/apps/remoteshell/mod.rs` — HTTP 5985 + NTLM, 15 s
per call; `winrm-rs = "1.4"` in `backend/Cargo.toml`), using the
**AD service account stored on this page** when the box is
checked (`creds.use_ad_service_account` in the cleaner
config; since v0.0.35 it defaults to `false`, so the cleaner's
own typed username/password is used unless the box is checked). Since v0.0.30 the **Test
connection** button sends the credentials currently on the
page — the draft form values, validated before the WinRM call
— so a test works without saving first, and a missing field is
named on the page ("Username is empty — enter it in Step 0 ·
Connect"). The credential is stored in plain text in
`data/admindash4.json` (homelab rule) and is never logged.
Every WinRM call is logged at DEBUG (`[cleaner]` /
`[remoteshell]` — target, command summary, never the
password) when `RUST_LOG=debug` (the default in `dev.sh` and
`docker-compose.yml` since v0.0.30; see
[RUNBOOK.md](RUNBOOK.md) "Logging"). Before step 3 (the only
writer) executes, the cleaner takes a real snapshot — a fresh
DNS + DHCP export over WinRM plus a system backup of the whole
dataset — and the browser downloads a backup before AND after
the change. Test-only: `AD4_CLEANER_FAKE_WINRM=1` wires a fake
WinRM executor with canned output so the page flow can be
tested in headless Chromium with no Windows box — never on in
production.
