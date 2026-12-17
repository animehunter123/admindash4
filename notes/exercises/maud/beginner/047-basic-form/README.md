
# 047 — A Form That Posts

## Concept

A form element takes method and action attributes; inputs are void elements with name attributes.

## Task

Render a form posting to /login with a text input named username and a submit button — the front door keypad of admindash4.

## Starter

```rust
use maud::{html, Markup};
fn login_form() -> Markup {
    // TODO: form method="post" action="/login" { input, button }
}
```

## Hints

- form attributes are ordinary attributes on the form tag.
- An input needs type and name to submit anything useful.
- button type="submit" sends the form.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


