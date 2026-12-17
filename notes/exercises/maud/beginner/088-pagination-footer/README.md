
# 088 — Page 3 of 9

## Concept

Pagination links are generated from page numbers with the current page de-linked.

## Task

Given current page and total pages, render a footer nav with numbered links /board?page=N, rendering the current page as a span instead of a link.

## Starter

```rust
use maud::{html, Markup};
fn pager(current: u32, total: u32) -> Markup {
    // TODO: @for p in 1..=total { @if p == current { span } @else { a } }
}
```

## Hints

- A range works as the @for collection: 1..=total.
- Build each href with format! inside the attribute splice.
- Branch per page number with @if/@else inside the loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


