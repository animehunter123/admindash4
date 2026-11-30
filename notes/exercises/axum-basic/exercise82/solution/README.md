# Exercise 82 — JSON CRUD: the full set (solution)

**Track A · 82**

## How it works

PUT is idempotent: calling it twice with the same body leaves the same state, which is why it replaces rather than appends. DELETE removes by index and answers 404 when there is nothing there — the client can tell 'already gone' from 'deleted'. Both handlers take the id from `Path` and the store from `State`, the same two extractors as the read handlers; only the verb and the mutation differ.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
