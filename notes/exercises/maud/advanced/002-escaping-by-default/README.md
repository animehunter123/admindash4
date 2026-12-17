
# Maud 002 - Escaping by Default

> Track: Maud · Exercise 2 of 25 · Hints only - no solutions.

## Concept

Maud escapes interpolated values automatically - a title containing <script> renders as harmless text. This is the default safety property admindash4 relies on for all user content (board posts, bookmark titles).

## Task

Render a p containing a variable title = "<script>alert(1)</script>" spliced in, and an h2 with a normal title. Print the output string (.into_string()) and confirm the script is entity-escaped.

## Starter snippet

```rust
use maud::{html, Markup};
fn show(title: &str) -> Markup {
    html! { /* TODO */ }
}
```

## Hints

- Splice a variable with parentheses: (title).
- Print via .into_string() to see the actual entities.

## Check yourself

Output contains &lt;script&gt; and no raw <script> from the variable.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


