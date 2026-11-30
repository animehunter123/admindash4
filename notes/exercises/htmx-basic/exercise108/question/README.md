# Exercise 108 — htmx sorting: click a header

**Track A · 108**

## Goal

Sorting is a re-render: clicking a header asks the server for the table sorted that way. The server owns the order, so every client agrees.

## Your task

- Render a table of names; each header is a link/button `hx-get="/table?sort=name" hx-target="#table"`.
- Support `?sort=name` and `?sort=score`, ascending.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3059/table?sort=score'` lists Ada (99) before Lock (42).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
