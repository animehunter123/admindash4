
# 053 — Options by the Dozen

## Concept

Options generated with @for from data scale a select without hand-writing.

## Task

Given Vec<(String, String)> of (value, label) pairs and a current value, render a select with looped options and the current one selected — a country picker with more countries than patience.

## Starter

```rust
use maud::{html, Markup};
fn picker(opts: &[(String, String)], current: &str) -> Markup {
    // TODO: select { @for (v, label) in opts }
}
```

## Hints

- Each iteration emits one option with value=(v).
- The selected toggle compares v with current.
- Destructure the tuple in the @for pattern.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


