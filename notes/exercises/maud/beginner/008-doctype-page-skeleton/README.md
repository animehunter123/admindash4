
# 008 — A Proper Front Door

## Concept

maud::DOCTYPE spliced at the top produces <!DOCTYPE html>.

## Task

Build a minimal full document: doctype, html, head with a title, and body with one h1 — the skeleton every admindash4 page starts from.

## Starter

```rust
use maud::{html, Markup, DOCTYPE};
fn doc() -> Markup {
    // TODO: (DOCTYPE) then html { head {} body {} }
}
```

## Hints

- Splice DOCTYPE before the html element, outside it.
- title lives inside head and takes a string literal.
- Nest head and body as siblings inside html.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


