
# 081 — Implementing Render for Your Types

## Concept

maud's Render trait lets your own types splice directly: impl Render for Money formats cents as £12.34 wherever (amount) appears, no .format() calls at call sites.

## Task

Define Money(u64 cents) and implement Render so (price) splices a formatted, escaped-by-construction string. Use it in a receipt component alongside a plain &str item name, and also implement Render for a Temperature type that renders '21°C' / '−3°C' with a proper minus sign.

## Starter

```rust
use maud::{html, Markup, Render};
struct Money(u64);
impl Render for Money {
    fn render_to(&self, buffer: &mut String) { todo!() } // TODO: write formatted text into buffer
}
```

## Hints

- render_to pushes into the provided buffer — use write! with std::fmt::Write or push_str of a format!.
- Render output is trusted like Markup: format only from your own numeric fields, never splice raw user strings inside.
- Once implemented, (money_value) works in any html! — test it inside a larger template.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


