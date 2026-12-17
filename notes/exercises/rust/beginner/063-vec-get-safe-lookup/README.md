
# 063 — get, the Polite Lookup

## Concept

Vec indexing panics out of bounds, while .get() returns Option<&T> instead.

## Task

Ask a snack Vec for index 1 and index 99 using get, matching on each result so the program prints the snack or a graceful apology — and never panics.

## Starter

```rust
fn main() {
    let snacks = vec!["nuts", "figs", "cake"];
    // TODO: match snacks.get(1) and snacks.get(99)
}
```

## Hints

- get returns Some(&value) or None.
- Match arms here deal in references — print with {} works through them.
- Try the panicking index version in a scratch run to feel the difference.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


