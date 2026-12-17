
# Windows / Active Directory — SSO notes (v0.0.38)

How admindash4 does Windows auto-login today, what it deliberately
does **not** do, and the one extension pattern (a validating proxy
with bearer tokens) that fits its model. This document reconstructs
and keeps current the guide first written for v0.0.13; the code it
describes is `backend/src/ad.rs`, `backend/src/auth.rs` and
`backend/src/config.rs`.

## 1. The honest scope: no LDAP, no domain join

admindash4 **does not speak LDAP** and does not join the domain.
There is no LDAP crate in `backend/Cargo.toml` and no bind is
attempted anywhere. The `/admin/ad` page stores the domain name and
a service account for the proxy setup (and a possible future LDAP
step — see FUTURE-IDEAS.md), and its **Test connection** button
proves only reachability: a DNS lookup plus a TCP connect to ports
389/636 using `std::net`, ~3 s timeout, in a blocking task. A green
test means "the domain answers", never "these credentials bind".

The AD/DNS master flag (`ad.ad_tools_enabled`, Manage → Site
settings) gates both `/admin/ad` and the DNS/DHCP Cleaner; it
defaults **off** (fail closed).

## 2. Why no browser API gives you the Windows username

This is the question the whole design turns on, so it is stated
plainly:

- There is **no JavaScript API** — not in Edge, Chrome or Firefox —
  that returns the signed-in Windows/domain username to a web page.
  `navigator`, credentials APIs and WebAuthn do not expose it, by
  design: the OS login identity is not web platform data.
- The only browser mechanism that *proves* a Windows identity is
  **Integrated Windows Authentication** — the Negotiate (SPNEGO /
  Kerberos) or NTLM challenge/response a browser performs against a
  server that asks for it. The proof happens in the HTTP
  authentication handshake, between the browser and **the server in
  front of the app** — the app itself only ever sees the *result*,
  and only if that front server passes it along.
- Therefore "detect the Windows user in the app" is impossible
  without a component in front doing SPNEGO. admindash4's answer is
  the trusted-header model below — the same conclusion the login
  page states to an unconfigured user instead of pretending to
  detect anything.

## 3. The supported model: trusted header from a reverse proxy

```text
Browser ──SPNEGO/Kerberos──▶ reverse proxy ──X-Remote-User: CORP\alice──▶ admindash4
        (Integrated Windows     (nginx / Apache,      (TRUST_REMOTE_USER_HEADER)
         Auth, automatic)        joined / keytab)            │
                                                             ▼
                                          domain_users lookup → plain `user`
```

Configuration (`config.rs`, all from the environment):

| Variable | Meaning |
|---|---|
| `TRUST_REMOTE_USER_HEADER` | Name of the header the proxy sets, e.g. `X-Remote-User`. Unset = SSO disabled. |
| `REMOTE_ADMINS` | Comma-separated usernames → admin (fallback path only, §4). |
| `REMOTE_DEFAULT_ROLE` | Role for unlisted names on the fallback path (default `user`). |

The proxy side (from the `/admin/ad` page itself, which renders
these recipes with your configured header name filled in):

```nginx
# nginx with SPNEGO (e.g. auth_gss) — after authentication succeeds:
proxy_set_header X-Remote-User $remote_user;
proxy_pass http://127.0.0.1:8080;
```

```apache
# Apache with mod_auth_kerb / mod_auth_gssapi:
RequestHeader set X-Remote-User %{REMOTE_USER}s
```

Then tell the app: `TRUST_REMOTE_USER_HEADER=X-Remote-User`.

### What the app does with the header (`auth.rs`, the `Viewer` extractor)

On every request, if there is no session cookie and the trusted
header is present:

1. The value is normalized by `clean_remote_user`:
   `CORP\alice` and `alice@corp.local` both become `alice`.
2. The name is looked up in the **`domain_users`** section of
   `data/admindash4.json`:
   - **Listed** → logged in with the stored canonical username, as
     a plain **`user`** — theme and own prefs only, **never editor
     or admin**, no matter what. `Viewer` records `sso`/`domain`
     so the UI can explain the state.
   - **Unlisted, and `domain_users` is non-empty** → nothing. No
     login, no error page: the login page explains that the proxy
     proved *someone* who is not on the list.
   - **Unlisted, and `domain_users` is empty** → the fallback in §4.
3. First sight of any user creates their server-side prefs record
   (`prefs::ensure_prefs`), so theme/panel order are waiting for
   them.
4. **No session is created.** Identity is re-derived from the
   header on every request; logout is the proxy's concern, not the
   app's.

Verify your setup exactly the way the AD page suggests:

```bash
curl -H "X-Remote-User: CORP\alice" http://<dashboard-host>/auth/whoami
```

`GET /auth/whoami` answers JSON: who you are, whether SSO is
configured (`sso_configured`), and — when it isn't — the reason
string *"Windows auto-login is not configured
(TRUST_REMOTE_USER_HEADER is unset)"*.

### The security rule, in bold

**Only enable the trusted header when the app is reachable solely
through that proxy.** The header is trusted blindly: anyone who can
reach the app directly can send `X-Remote-User: <anyone>` and be
that user (subject to the `domain_users` list). Bind the app to
localhost / a private interface behind the proxy, and have the
proxy **strip** the header on requests it did not authenticate.
This warning is also printed on the `/admin/ad` page and in
`docker-compose.yml`'s commented example — keep it that way.

## 4. The fallback when `domain_users` is empty

Older behavior, kept for small setups with no list to maintain:
any proxy-proven name is accepted, with role `admin` when the
(lowercased) name is in `REMOTE_ADMINS`, otherwise
`REMOTE_DEFAULT_ROLE`. The moment `domain_users` has **any**
entries, the list wins and the fallback stops applying — an
unlisted name then gets nothing. Prefer the list: it is the only
mode where an unknown domain user cannot wander in as a default
user.

## 5. The service account on `/admin/ad`

`AdFile { domain, username, password, enabled, cleaner_enabled,
ad_tools_enabled }` (in `ad.rs`). The username/password are stored
**plain text** in `admindash4.json` (the project's homelab rule —
the page says so next to the field), are never logged, and are used
today as (a) the identity material the proxy setup documents, and
(b) optionally, the DNS/DHCP Cleaner's WinRM credential when its
"use AD service account" box is ticked (otherwise the cleaner has
its own credential — see DNS-DHCP-CLEANER.md §6). Nothing in the
request path performs network AD work: the header check is a header
lookup, so SSO adds no per-request latency.

## 6. Bearer tokens — via a validating proxy (not built in)

There is **no bearer-token authentication in the app today** — no
`Authorization` parsing exists in `auth.rs`, and API clients use a
session cookie or come through the SSO proxy. If you need token
access (scripts, monitoring, another service), the pattern that
fits this architecture is:

1. Put a **validating proxy** in front (the same reverse proxy as
   §3, or a small dedicated one). It receives
   `Authorization: Bearer <token>`, validates it against *its own*
   token store / IdP, and rejects failures itself.
2. On success it **drops the Authorization header** and sets the
   trusted user header to the token's mapped username — from the
   app's point of view this is indistinguishable from a Kerberos
   login, and the `domain_users` list still decides who gets in
   and caps them at plain `user`.
3. Map machine tokens to a dedicated listed username (e.g.
   `svc-monitor`) so the account panel and logs show the machine
   identity, not a person's.

Why this shape: the app keeps exactly one identity mechanism
(session cookie, else trusted header), the token's lifetime /
rotation / storage problems live in the proxy where they can be
solved once, and a leaked app URL alone never becomes a token
endpoint. Implementing bearer auth *inside* the app instead is a
recorded future idea — see FUTURE-IDEAS.md — not a configuration
option you can switch on today.

## 7. Troubleshooting

| Symptom | Check |
|---|---|
| Everyone is anonymous despite the proxy | `TRUST_REMOTE_USER_HEADER` set? Proxy actually sending the header (strip rules can eat it)? Boot log prints `sso header: …`. |
| One user not auto-logged-in | Exact name in `domain_users` after normalization (`CORP\alice` → `alice`)? List non-empty means unlisted = nothing. |
| User is `user` but expected editor | By design: domain users are capped at `user`. Editors log in with a local account. |
| whoami says SSO not configured | The env var is unset on the *running* process — restart after changing it; config is read at startup only. |
| AD Test connection fails | It only tests DNS + TCP 389/636 reachability. Firewall/DC issue, not a credential verdict. |

## Where to look in the code

| Topic | File |
|---|---|
| AD page, AdFile, test connection, proxy recipes | `backend/src/ad.rs` |
| Viewer derivation, `clean_remote_user`, fallback | `backend/src/auth.rs` |
| Env vars | `backend/src/config.rs` (`trust_header`, `remote_admins`, `remote_default_role`) |
| whoami JSON | `auth.rs` (`whoami`) |
| Compose example (commented) | `docker-compose.yml` |


