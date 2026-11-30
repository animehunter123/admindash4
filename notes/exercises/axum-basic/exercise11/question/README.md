# Exercise 11 — Extractors: Path and Query

**Track A · 11**

## Goal

Read values out of the URL: a path segment (`/hello/Lock`)
and a query string (`/search?q=proxmox`).

## Your task

- Add `GET /hello/{name}` greeting the name.
- Add `GET /search?q=...` echoing the query.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3003/hello/Lock` → `Hello, Lock!`; `curl "http://127.0.0.1:3003/search?q=proxmox"` → `searching for: proxmox`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
