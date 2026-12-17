
# 074 — Picture, Captioned

## Concept

figure groups an img with a figcaption describing it.

## Task

Given an image url and caption, render a figure containing the img and a figcaption — a museum label for a photo of a suspiciously round owl.

## Starter

```rust
use maud::{html, Markup};
fn exhibit(url: &str, caption: &str) -> Markup {
    // TODO: figure { img figcaption }
}
```

## Hints

- Reuse the img void-element pattern inside figure.
- The caption can double as the img alt text source.
- Both url and caption splice escaped.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


