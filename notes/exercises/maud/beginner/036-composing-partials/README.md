
# 036 — Header, Footer, Middle

## Concept

Pages compose by splicing several partial functions inside one html!.

## Task

Write header_partial and footer_partial functions, then a page that splices both around a main paragraph — a sandwich with paperwork for bread.

## Starter

```rust
use maud::{html, Markup};
fn header_partial() -> Markup { todo!() }
fn footer_partial() -> Markup { todo!() }
fn page() -> Markup {
    // TODO: splice both partials around main
}
```

## Hints

- Each partial is its own small html! function.
- Splice calls in page order: header, content, footer.
- Partials with no inputs still return Markup.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


