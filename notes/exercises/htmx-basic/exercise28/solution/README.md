# Exercise 28 — Mini dashboard 4: widgets and the finish (solution)

**Track A · 28**

## How it works

That is the whole architecture in one file: a shell, a board
in shared state, a search fragment, widget cards with a run
fragment. Everything admindash4 adds is a feature on top of this
shape, not a different shape: persistence (JSON file + migrations),
login gates, drag reordering, live updates (SSE), backups, themes.
Where to go next: read `backend/src/main.rs` `router()` and
`backend/src/pages.rs` `home` with this exercise open beside them
— you will recognise every piece. Then do Track B, so you can read
the frontend too.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
