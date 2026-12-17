
# Maud 005 - Classes, IDs & Optional Attributes

> Track: Maud · Exercise 5 of 25 · Hints only - no solutions.

## Concept

Maud has shorthand: .class and #id after the tag, toggled classes for conditional styling, and optional attributes with Option values that omit the attribute when None. Check your maud version's docs for exact toggled-class syntax.

## Task

Render list items for nav entries where the current one gets an active class conditionally, each with an id like nav-board, and a link whose title attribute is an Option<&str> (rendered only when Some).

## Starter snippet

```rust
use maud::{html, Markup};
fn item(name: &str, current: bool, tip: Option<&str>) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Shorthand: li.nav-item mixes with regular attributes.
- Optional attribute syntax takes the Option directly - no unwrap.

## Check yourself

Current item has active, others do not; title appears only for Some.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


