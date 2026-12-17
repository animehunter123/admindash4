
# 051 — Pick One, Any One

## Concept

A select contains option elements; each option has a value attribute and a label.

## Task

Render a select named theme with options light, dark, and system for a preferences form that respects indecisive users.

## Starter

```rust
use maud::{html, Markup};
fn theme_picker() -> Markup {
    // TODO: select name="theme" { option value=... }
}
```

## Hints

- Options are normal elements inside select's braces.
- The submitted value is the value attribute, the human sees the label.
- Loop or hand-write the options — three is fine by hand.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


