
# 040 — Pagination with Numbers

## Concept

Pagination markup is a nav of links: Prev (disabled at page 1), numbered pages with the current one as a non-link span with aria-current, and Next (disabled at the end).

## Task

Build pagination(base_url, page, total_pages) rendering Prev, every page number (assume <= 10 pages for now), and Next, preserving a query string parameter like ?q=rust in every href. Current page: <span aria-current="page">, others: links; disabled Prev/Next render as spans, not links.

## Starter

```rust
use maud::{html, Markup};
fn pagination(base: &str, q: &str, page: usize, total: usize) -> Markup {
    html! { // TODO: nav aria-label="Pagination" { ul { ... } }
    }
}
```

## Hints

- Build each href in Rust: format!("{base}?q={q}&page={n}") — URL-encoding q is the caller's job; note it.
- @for n in 1..=total with an @if n == page branch for span-vs-link.
- Disabled states as <span class="disabled"> keep layout stable and screen-reader honest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


