# Exercise 19 — Maud loops and conditionals

**Track A · 19**

## Goal

Render a list from data: the nav, the board, the tree views —
they are all `@for` loops over a Vec.

## Your task

- Render the three apps as a `<ul>`; disabled apps show `(disabled)`.
- Add a fourth app of your own and check it appears.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3011/` shows all three apps, with `(disabled)` only on RemoteShell.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
