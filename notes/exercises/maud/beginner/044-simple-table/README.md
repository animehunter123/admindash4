
# 044 — Rows, Columns, No Tears

## Concept

A table is thead with th cells plus a @for over rows emitting tr/td.

## Task

Given Vec<(String, u32)> of player names and scores, render a table with Name and Score headers and one row per player.

## Starter

```rust
use maud::{html, Markup};
fn scores(rows: &[(String, u32)]) -> Markup {
    // TODO: table { thead {} tbody { @for } }
}
```

## Hints

- Headers are static markup — write them once outside the loop.
- Each loop iteration emits one tr containing two td cells.
- Numbers splice directly into td.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


