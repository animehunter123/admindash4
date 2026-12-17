
# Maud 019 - Selected, Checked & Disabled States

> Track: Maud · Exercise 19 of 25 · Hints only - no solutions.

## Concept

Forms reflect state through boolean-ish attributes: selected on option, checked on checkbox, disabled on buttons. In maud these follow the optional/toggled attribute patterns - getting them data-driven is the whole skill.

## Task

Render: a checkbox autosort checked iff a bool, a select whose selected option comes from a &str value (3 options), and a Delete button disabled when protected: bool. One function taking the three inputs.

## Starter snippet

```rust
use maud::{html, Markup};
fn controls(autosort: bool, scope: &str, protected: bool) -> Markup { html!{ /* TODO */ } }
```

## Hints

- Check your maud version's syntax for boolean attributes - they changed across versions; compiler + docs decide.
- Compare scope == "admin" etc. inside the attribute expression.

## Check yourself

Each control reflects its input exactly; toggling inputs changes only that control.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


