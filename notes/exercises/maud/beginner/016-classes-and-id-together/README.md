
# 016 — Full Name and Nickname

## Concept

Class and id shorthands combine: div#main.card.wide.

## Task

Render a section with id results, class panel, and class wide — one element, three ways for CSS to grab it.

## Starter

```rust
use maud::{html, Markup};
fn results() -> Markup {
    // TODO: section#results.panel.wide
}
```

## Hints

- Chain shorthands one after another after the tag name.
- Multiple classes each get their own dot.
- Order of shorthand in code does not change the meaning.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


