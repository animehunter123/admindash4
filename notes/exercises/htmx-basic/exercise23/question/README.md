# Exercise 23 — htmx: live search filter

**Track A · 23**

## Goal

Type and the list filters itself — the server does the
matching, htmx does the swapping. admindash4's Manage search works
this way; the home search is a faster client-side cousin.

## Your task

- Add the search input with `hx-trigger="keyup changed delay:200ms"`.
- Implement `GET /search?q=...` returning matching app names as a fragment (empty query shows all).

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3015/`, type `o` — only names containing `o` remain. Or: `curl 'http://127.0.0.1:3015/search?q=bo'` shows board + buttonboard.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
