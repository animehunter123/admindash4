
# 046 — The Lonely Colspan

## Concept

An empty table body can render one tr with a td colspan spanning all columns.

## Task

Render the scores table so that with no rows it shows a single row whose cell spans 2 columns reading No scores yet — set one up, win it by default.

## Starter

```rust
use maud::{html, Markup};
fn scores(rows: &[(String, u32)]) -> Markup {
    // TODO: @if rows.is_empty() colspan row @else @for rows
}
```

## Hints

- colspan is a normal attribute: colspan="2".
- Branch inside tbody, not around the whole table.
- The colspan should match your header count.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


