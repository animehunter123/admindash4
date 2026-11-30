# Exercise 88 — Maud layouts II: two shells

**Track A · 88**

## Goal

A layout is a function that takes a page's content as `Markup` and wraps it. Two layouts share the trick — different shells, same pages.

## Your task

- Write `fn layout(title: &str, body: Markup) -> Markup` for the public shell and `fn admin_layout(title: &str, body: Markup)` for an admin shell with a red banner.
- Serve `/` with the public shell and `/admin` with the admin shell.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3039/admin` shows the red admin banner; `/` does not.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
