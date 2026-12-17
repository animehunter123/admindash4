
# 018 — Maybe an Attribute

## Concept

attr=[Option] renders the attribute only when the Option is Some.

## Task

Given an optional title tooltip, render a button that carries title only when one was provided — silent when there is nothing to whisper.

## Starter

```rust
use maud::{html, Markup};
fn btn(tip: Option<&str>) -> Markup {
    // TODO: button title=[tip]
}
```

## Hints

- Square brackets around an Option make the attribute optional.
- Some(v) renders attr with v; None omits it entirely.
- Test both the Some and None cases as strings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


