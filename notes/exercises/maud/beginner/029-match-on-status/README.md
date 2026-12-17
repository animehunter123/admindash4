
# 029 — Traffic Light Templates

## Concept

@match expr { patterns } renders a different block per variant.

## Task

Given a Status enum (Online, Away, Offline), render a colored dot span and label per variant for a team-presence widget.

## Starter

```rust
use maud::{html, Markup};
enum Status { Online, Away, Offline }
fn badge(s: &Status) -> Markup {
    // TODO: @match s { ... }
}
```

## Hints

- @match arms are pattern => { markup } — note the arrow.
- Each arm's block is markup, just like an @if branch.
- Match on &Status with reference patterns or match a copyable value.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


