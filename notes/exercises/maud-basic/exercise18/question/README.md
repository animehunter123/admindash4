# Exercise 18 — Maud layout: one shell, many pages

**Track A · 18**

## Goal

Every admindash4 page shares one shell (`layout::shell`). Build
the same idea in miniature: a nav + footer that never changes.

## Your task

- Write `shell(title, content)` returning a full page with nav and `<main>`.
- Make `/`, `/board` and `/widgets` all use it.

## Run it

```bash
cargo run
```

## Check you got it right

All three pages return HTML containing the same `<nav>` with Home / Board / Widgets links.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
