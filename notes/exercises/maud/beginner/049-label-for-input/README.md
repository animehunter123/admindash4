
# 049 — Labels That Point

## Concept

A label's for attribute matches an input's id to associate them.

## Task

Render a label for="email" reading Email and an input with id email and name email, a matched pair like salt and pepper shakers.

## Starter

```rust
use maud::{html, Markup};
fn email_field() -> Markup {
    // TODO: label for="email" + input#email
}
```

## Hints

- Use the #id shorthand on the input.
- The for value must match the id exactly.
- Label text is the label element's contents.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


