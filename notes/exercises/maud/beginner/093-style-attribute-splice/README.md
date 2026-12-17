
# 093 — A Little Inline Flair

## Concept

The style attribute can be spliced from a computed string for one-off positioning.

## Task

Given a percentage width, render a progress bar div.bar whose inner div fill has style built as width: N% — a loading bar for a kettle that boils at its own pace.

## Starter

```rust
use maud::{html, Markup};
fn progress(pct: u32) -> Markup {
    // TODO: div.bar { div style=(format!("width: {}%", pct)) }
}
```

## Hints

- Build the style value with format! and splice it as the attribute.
- Clamp or trust the number — decide and note it in a comment.
- Prefer classes for repeated styling; inline style is for computed values.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


