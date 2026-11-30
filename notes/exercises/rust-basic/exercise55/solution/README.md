# Exercise 55 — HashMap: counting words (solution)

**Track A · 55**

## How it works

`HashMap::new()` makes an empty map; `insert` overwrites, `get` returns `Option<&V>`. The `entry` API is the counting trick: `map.entry(word).or_insert(0)` returns a mutable reference to the value for that key, inserting 0 first if the key is absent — then `*count += 1` bumps it. `get(key).unwrap_or(&0)` reads a missing key as 0 instead of panicking. Keys must implement `Hash` + `Eq`; `&str` does.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
