# Exercise 114 — Mini dashboard 6: board + count + toast (solution)

**Track A · 114**

## How it works

This is the admindash4 map in miniature: nav (a shell), board (a fragment + add), search (a debounced fragment), widgets (polling fragments), and feedback (an out-of-band toast). Every piece is a fragment route plus a shared renderer; the page itself is just the shell that holds them. Read `backend/src/main.rs` next to this file and you will recognise every piece — the real app is this, with more routes and a database behind the state.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
