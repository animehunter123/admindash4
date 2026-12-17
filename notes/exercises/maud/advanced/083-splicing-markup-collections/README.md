
# 083 — Splicing Whole Collections

## Concept

A Vec<Markup> (pre-rendered fragments) can be spliced item-by-item in a @for, letting callers assemble pages from independently built sections in any order.

## Task

Build a page assembler: sections: Vec<Markup> rendered by different component functions (hero, board preview, widget grid) are spliced in order inside a layout's main, with an <hr> between sections (never before the first or after the last). The assembler must not know what any section contains.

## Starter

```rust
use maud::{html, Markup};
fn assemble(sections: Vec<Markup>) -> Markup {
    html! { // TODO: main { @for (i, s) in sections.iter().enumerate() { @if i > 0 { hr; } (s) } }
    }
}
```

## Hints

- Splicing &Markup works — Markup is Render, references render fine.
- hr is a void element: write hr; with no block.
- This is the same separator discipline as the byline exercise, at component scale.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


