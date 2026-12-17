
# 056 — The Secret Passenger

## Concept

A hidden input carries an id or token through a form submit invisibly.

## Task

Render an edit form containing a hidden input named id whose value is a given post id, so the server knows which post the edits belong to.

## Starter

```rust
use maud::{html, Markup};
fn edit_form(id: u64) -> Markup {
    // TODO: form { input type="hidden" name="id" value=(id) }
}
```

## Hints

- Hidden inputs are void elements like other inputs.
- Numbers splice into value attributes directly.
- Hidden means not displayed — not secret; never put passwords there.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


