
# 071 — Don't Sleep Holding the Keys

## Concept

Holding a MutexGuard across an .await blocks every other task needing that lock and can deadlock; copy what you need, drop the guard, then await.

## Task

Refactor a handler that currently locks a store, awaits a fake async lookup while holding the guard, into one that clones the needed record out, drops the guard, then awaits — keeping behavior identical and tests green.

## Starter

```rust
async fn handler(State(s): State<Store>) {
    // BAD sketch in a comment; GOOD version as the real code:
    // lock, clone the record, drop scope, then await lookup
    todo!()
}
```

## Hints

- An explicit { ... } scope or drop(guard) ends the borrow early.
- Clone the record out of the lock — records are small, contention is not.
- If the compiler fights you about Send, that is this lesson knocking.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


