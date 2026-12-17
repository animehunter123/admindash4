
# Maud 014 - PreEscaped: The Risks

> Track: Maud · Exercise 14 of 25 · Hints only - no solutions.

## Concept

PreEscaped(String) splices raw HTML without escaping - necessary for trusted generated markup, catastrophic for user input. admindash4 uses it only for its own sanitized/icon markup, never raw user text.

## Task

Render a comment two ways in one function: a trusted icon string via PreEscaped, and a user comment containing HTML via a normal splice. Then write a comment block listing: what PreEscaped skips, two legitimate uses, and two inputs that must NEVER go through it.

## Starter snippet

```rust
use maud::{html, Markup, PreEscaped};
fn comment(icon_svg: &str, user_text: &str) -> Markup { html!{ /* TODO */ } }
```

## Hints

- PreEscaped wraps a String: PreEscaped(icon_svg.to_string()).
- If you cannot prove the string's origin, it does not qualify.

## Check yourself

Icon renders raw, user HTML is escaped, and the risk comment is specific.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


