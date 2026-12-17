
# Maud 012 - Void Elements & DOCTYPE Details

> Track: Maud · Exercise 12 of 25 · Hints only - no solutions.

## Concept

Void elements (input, br, img, meta, link, hr) have no closing tag and no children block in maud - write them without {}. Getting this wrong is a common first-week syntax error.

## Task

Build a head section: meta charset, meta viewport, a stylesheet link, plus a body fragment with an img (src+alt from variables), an hr, and a search input with name q. All void elements written correctly.

## Starter snippet

```rust
use maud::{html, Markup};
fn head_bits(css: &str) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Check whether your maud version wants a trailing semicolon after a void element; follow its error.
- If the compiler points at the line after a void element, the void element is the problem.

## Check yourself

Fragment renders valid void markup with no stray closing tags.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


