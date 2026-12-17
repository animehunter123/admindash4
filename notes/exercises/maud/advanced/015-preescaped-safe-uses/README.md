
# Maud 015 - PreEscaped: Safe Patterns

> Track: Maud · Exercise 15 of 25 · Hints only - no solutions.

## Concept

Safe PreEscaped use follows patterns: constants you wrote, output of a sanitizer, or markup built by maud itself elsewhere. Wrapping at the boundary (one audited function) beats sprinkling PreEscaped across templates.

## Task

Write fn icon(name: &str) -> Markup that matches a fixed set of names to constant SVG strings (unknown name -> empty Markup, never splice the name itself), returning PreEscaped only for the constants. Use it in a button partial.

## Starter snippet

```rust
use maud::{html, Markup, PreEscaped};
fn icon(name: &str) -> Markup {
    let svg = match name { "shield" => "<svg>...</svg>", _ => return html!{}, };
    // TODO: wrap constant only
    todo!()
}
```

## Hints

- The match is the audit point: user input selects, never supplies, markup.
- Returning Markup (not PreEscaped) from icon() hides the raw step from callers.

## Check yourself

Known names render icons; an injected name renders nothing.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


