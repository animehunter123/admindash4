
# 015 — Name Tag: #id

## Concept

A hash after the tag name sets the id: div#main.

## Task

Render a main element with id content and a header with id topbar, so links and scripts can find them without a map.

## Starter

```rust
use maud::{html, Markup};
fn landmarks() -> Markup {
    // TODO: main#content and header#topbar
}
```

## Hints

- The # shorthand works like the . class shorthand.
- An element normally has at most one id.
- Combine element name and #id with no space between them.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


