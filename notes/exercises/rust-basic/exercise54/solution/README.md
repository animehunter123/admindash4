# Exercise 54 — Vectors: growable lists (solution)

**Track A · 54**

## How it works

`vec![...]` is a macro that builds a `Vec` from literals. `push` appends, `pop` removes the last element and returns `Option<T>` — `Some` when something was there, `None` when the list was empty. Indexing `v[0]` panics out of bounds, so `.get(0)` (which returns an `Option`) is the careful way. A `Vec` owns its items, so iterating by value moves them; iterate by reference (`&v`) to borrow.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
