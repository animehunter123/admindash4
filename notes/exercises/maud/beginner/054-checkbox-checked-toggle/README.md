
# 054 — Tick the Box

## Concept

A checkbox input uses the checked attribute toggle to reflect a bool.

## Task

Given a subscribed flag, render a checkbox named newsletter that is checked when subscribed is true, for a mailing list nobody remembers joining.

## Starter

```rust
use maud::{html, Markup};
fn subscribe(subscribed: bool) -> Markup {
    // TODO: input type="checkbox" checked[subscribed]
}
```

## Hints

- checked takes the bracket toggle form.
- A checkbox with no value attribute submits the string on when ticked.
- Add a label next to it explaining the tick.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


