
# 027 — Nothing Here But Echoes

## Concept

Check collection.is_empty() with @if to render an empty state instead of a list.

## Task

Render a search-results div: when results are empty show p { "No results — the void stares back." }, otherwise the ul of results.

## Starter

```rust
use maud::{html, Markup};
fn results(items: &[&str]) -> Markup {
    // TODO: @if items.is_empty() { } @else { }
}
```

## Hints

- Branch on the collection before looping over it.
- The list branch still needs its @for inside.
- An empty state is markup like any other — style it with a class.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


