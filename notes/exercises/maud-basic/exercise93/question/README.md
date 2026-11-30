# Exercise 93 — Maud conditional classes: active nav

**Track A · 93**

## Goal

Classes are data too: `@if` inside a class attribute turns a link 'active' when it matches the current page.

## Your task

- Render a nav with Home / Board / Admin links; the link matching `?page=` gets `class="active"`.
- Render a status badge: green `ok` when enabled, grey `off` when not.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3044/?page=board'` marks only the Board link active.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
