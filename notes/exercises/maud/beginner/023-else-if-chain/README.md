
# 023 — Gold, Silver, Cardboard

## Concept

@else if chains pick the first matching branch.

## Task

Given a score, render Gold for 90+, Silver for 50+, and Cardboard participation medal otherwise — a podium for a snail race.

## Starter

```rust
use maud::{html, Markup};
fn medal(score: u32) -> Markup {
    // TODO: @if / @else if / @else
}
```

## Hints

- Branches are tested top to bottom; order matters.
- Each @else if repeats the @-block pattern with its own condition.
- The final @else needs no condition.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


