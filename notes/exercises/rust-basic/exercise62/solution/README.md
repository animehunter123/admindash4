# Exercise 62 — Iterators II: chains that do the work (solution)

**Track A · 62**

## How it works

`flat_map` maps each item to an iterator, then flattens all of them into one stream. `fold` carries an accumulator through the iterator — `sum` is just `fold(0, +)`. `zip` pairs two iterators element by element and stops at the shorter one. `enumerate` pairs each item with its index. The whole chain is lazy: nothing runs until a consumer like `sum`, `collect`, or a `for` loop pulls values through it.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
