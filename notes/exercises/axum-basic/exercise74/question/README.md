# Exercise 74 — Shared state II: a todo list

**Track A · 74**

## Goal

State shared across handlers needs a lock. `RwLock` lets many readers in at once but only one writer — right for lists that are read far more than written.

## Your task

- Hold `Arc<RwLock<Vec<String>>>` as state with one seed todo.
- GET `/todos` lists them as JSON; POST `/todos` with JSON `{"text": "..."}` appends one.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3025/todos` lists the seed; POST a todo and it appears on the next GET.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
