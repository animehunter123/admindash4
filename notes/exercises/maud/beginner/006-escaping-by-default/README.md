
# 006 — The Script That Became Text

## Concept

Maud escapes interpolated strings by default, turning < and > into harmless entities.

## Task

Render a user-supplied comment containing <script>alert(1)</script> inside a p and confirm it shows as text, not a running script.

## Starter

```rust
use maud::{html, Markup};
fn comment(text: &str) -> Markup {
    // TODO: splice text into a p
}
```

## Hints

- A normal (text) splice is escaped automatically — do nothing special.
- Render to a string in a test and look for &lt; in the output.
- Escaping is why splicing user input is safe by default.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


