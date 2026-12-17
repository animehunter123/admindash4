
# 035 — One Shell for Every Page

## Concept

A layout function takes a title and body Markup and returns the full document skeleton.

## Task

Write fn layout(title: &str, body: Markup) -> Markup producing doctype, head with (title), and body containing a header and main wrapping the body — admindash4's shell in miniature.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
fn layout(title: &str, body: Markup) -> Markup {
    // TODO: full skeleton, splice title and body
}
```

## Hints

- Splice (DOCTYPE) first, then the html element.
- The page title goes inside head's title element as (title) — escaped, as it should be.
- Put (body) inside main so callers supply only content.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


