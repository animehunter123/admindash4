
# 033 — Ribbon In, Ribbon Out

## Concept

A function can take ownership and return it, handing the value back to the caller.

## Task

Write a gift-wrap function that takes a String, appends ' [wrapped]' to it, and returns it. In main, rebind the returned ribbon and print its final form.

## Starter

```rust
fn wrap(mut gift: String) -> String {
    // TODO: append and return
}
fn main() {
    let ribbon = String::from("red ribbon");
}
```

## Hints

- The parameter must be mut to push onto it.
- Rebind in main with let ribbon = wrap(ribbon); — shadowing in action.
- Forgetting to use the returned value loses the gift forever.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


