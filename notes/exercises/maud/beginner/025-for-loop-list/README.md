
# 025 — One Item Per Duck

## Concept

@for item in collection renders its block once per element.

## Task

Given a slice of duck names, render a ul with one li per duck — a roll call no duck can skip.

## Starter

```rust
use maud::{html, Markup};
fn ducks(names: &[&str]) -> Markup {
    // TODO: ul { @for name in names { li } }
}
```

## Hints

- Iterate over the slice directly or by reference — both splice &str fine.
- The li goes inside the @for block, the ul outside it.
- Each iteration splices the loop variable with (name).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


