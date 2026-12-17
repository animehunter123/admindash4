
# 072 — Dates Machines Can Read

## Concept

The time element pairs a machine-readable datetime attribute with human text.

## Task

Given a date string like 2026-12-03 and a friendly label, render time datetime=(date) showing the label — a timestamp wearing both a suit and a name tag.

## Starter

```rust
use maud::{html, Markup};
fn when(date: &str, label: &str) -> Markup {
    // TODO: time datetime=(date) { (label) }
}
```

## Hints

- datetime is a dynamic attribute splice.
- The visible text and attribute value are different representations of the same moment.
- time is not a void element — it wraps its label.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


