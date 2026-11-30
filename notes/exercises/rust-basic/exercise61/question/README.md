# Exercise 61 — Closures that capture

**Track A · 61**

## Goal

A closure can borrow variables from around it — and `move` makes it own them instead. That difference decides whether a closure can outlive its scope.

## Your task

- Sort a list of `(name, priority)` pairs by priority using a closure passed to `sort_by_key`.
- Then use a `move` closure that owns a `prefix` string to label each item.

## Run it

```bash
cargo run
```

## Check you got it right

`cargo run` prints the pairs sorted by priority, each prefixed with `panel: `.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
