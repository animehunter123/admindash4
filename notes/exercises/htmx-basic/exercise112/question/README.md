# Exercise 112 — htmx + Maud: the shared fragment rule

**Track A · 112**

## Goal

The rule from exercises 22 and 92, stated once more: the full page and the fragment route call the same function. If they do not, they will drift.

## Your task

- Write `fn board(posts: &[String]) -> Markup`; `/` renders it inside the page, `/board` returns it bare.
- POST `/add` returns the updated board fragment.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3063/board` and the board section of `/` show the same posts; POST adds to both.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
