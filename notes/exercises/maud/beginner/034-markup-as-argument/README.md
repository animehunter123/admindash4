
# 034 — Pass the Parcel

## Concept

Markup can be passed as a function argument and spliced inside the receiver.

## Task

Write fn panel(body: Markup) -> Markup that wraps any body in a section.panel, then pass it a paragraph about competitive knitting.

## Starter

```rust
use maud::{html, Markup};
fn panel(body: Markup) -> Markup {
    // TODO: section.panel { (body) }
}
fn page() -> Markup { todo!() }
```

## Hints

- The parameter type is Markup, imported from maud.
- Inside, splice the parameter like a variable: (body).
- Build the argument with its own html! call at the call site.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


