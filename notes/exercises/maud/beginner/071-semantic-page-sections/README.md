
# 071 — Header, Main, Footer, Article

## Concept

Semantic elements (header, main, article, footer, aside) structure a page for readers and tools.

## Task

Compose a page with a header, a main containing an article, an aside with related links, and a footer — a newspaper front page in five elements.

## Starter

```rust
use maud::{html, Markup};
fn front_page() -> Markup {
    // TODO: header, main { article, aside }, footer
}
```

## Hints

- Semantic tags are written exactly like div in Maud.
- Nesting carries the meaning: article and aside inside main.
- Each section deserves at least a heading or a sentence.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


