
# 019 — On or Off, Nothing Between

## Concept

attr=[bool] or attr[bool] toggles a bare attribute by a boolean condition.

## Task

Given a hidden flag, render a list item that gains the bare attribute nav-hidden only when the flag is true, like admindash4's hidden nav entries.

## Starter

```rust
use maud::{html, Markup};
fn item(hidden: bool) -> Markup {
    // TODO: li with a toggled attribute
}
```

## Hints

- In admindash4 code the form is li.nav-hidden[hidden] — shorthand class plus bracketed bool.
- A false toggle leaves no trace in the output.
- Toggles suit boolean HTML attributes such as hidden or disabled.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


