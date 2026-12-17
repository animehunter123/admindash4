
# 012 — Choose Your Own URL

## Concept

Attribute values can be spliced expressions: href=(url).

## Task

Given a url and a label, render a link whose href comes from the variable — a bookmark whose destination nobody hard-coded.

## Starter

```rust
use maud::{html, Markup};
fn bookmark(url: &str, label: &str) -> Markup {
    // TODO: a href=(url) with (label) inside
}
```

## Hints

- Use parentheses, not quotes, for a dynamic attribute value.
- Attribute splices are escaped too.
- Both the href and the text can be splices in the same element.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


