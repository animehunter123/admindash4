
# 049 — Tests That Catch XSS

## Concept

Escaping tests assert the DANGEROUS string is absent and its escaped form is present — both halves matter, since either alone can pass while the other fails.

## Task

Arm a comment component with adversarial tests: inputs '<script>alert(1)</script>', '"><img src=x onerror=alert(1)>', and 'a & b' must each render escaped. Also test that a deliberately trusted PreEscaped field passes through raw — documenting the one intentional hole.

## Starter

```rust
use maud::{html, Markup};
fn comment(author: &str, text: &str) -> Markup { html! { div.comment { strong { (author) } p { (text) } } } }
// TODO: tests asserting !contains("<script>") && contains("&lt;script&gt;") etc.
```

## Hints

- Assert absence of the raw payload AND presence of the entity form.
- The attribute-breakout payload tests quote escaping (&quot;) — check for that entity too.
- Name tests after the attack, not the function: fn script_tag_is_escaped().

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


