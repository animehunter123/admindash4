
# 041 — Pagination with Elan and Ellipses

## Concept

For many pages, render a window: first, last, current ±2, with '…' gaps — the page-list computation is pure Rust, the template just renders the resulting Vec<PageItem>.

## Task

First write page_items(page, total) -> Vec<PageItem> where PageItem is Num(usize) or Gap, covering the cases: near start, middle, near end, and tiny totals with no gaps. Then render it: gaps as <span class="gap">…</span>, numbers as links/current-span as before. Unit-test the pure function hard; the markup thinly.

## Starter

```rust
enum PageItem { Num(usize), Gap }
fn page_items(page: usize, total: usize) -> Vec<PageItem> { todo!() }
// TODO: render items into the pagination nav
```

## Hints

- Always include 1 and total; include page-2..=page+2 clamped to range.
- A gap replaces a run of 2+ hidden pages; a single hidden page is cheaper shown as a number.
- Sort + dedup a candidate Vec, then walk it inserting Gap where neighbors differ by > 1.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


