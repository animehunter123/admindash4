
# 044 — Landmarks and Skip Links

## Concept

Semantic landmarks (header/nav/main/footer, aria-label on repeated navs) plus a skip-to-content link let keyboard and screen-reader users navigate by structure.

## Task

Rebuild a page layout accessibly: first element in body is a skip link to #main, header contains the top nav (aria-label="Primary"), an aside nav gets aria-label="Sections", main has id="main" tabindex="-1", and there's exactly one h1. Write a test asserting the skip link appears before the nav in the HTML string.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
fn layout_a11y(title: &str, body: Markup) -> Markup {
    html! { (DOCTYPE) html lang="en" { // TODO: head, skip link, landmarks
    } }
}
```

## Hints

- Two navs without labels are indistinguishable to a screen reader — label both.
- tabindex="-1" on main makes it focusable as the skip target without joining the tab order.
- String-position assertions (.find()) make ordering testable without an HTML parser.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


