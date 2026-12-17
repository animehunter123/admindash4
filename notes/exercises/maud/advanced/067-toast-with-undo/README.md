
# 067 — Toasts with an Undo Button

## Concept

A toast is a status region (role="status") with a message and optional action — for undo, the action is a small POST form carrying the operation id, not a bare button.

## Task

Build toast(message, undo_op: Option<u64>) rendering a role="status" bar: message text, an Undo submit button inside a form posting the op id when present, and a dismiss button (type="button", data-close). Test all three shapes: plain, undoable, and that the op id lands in a hidden field.

## Starter

```rust
use maud::{html, Markup};
fn toast(message: &str, undo_op: Option<u64>) -> Markup {
    html! { // TODO: div.toast role="status" { (message) @if let Some(op) = undo_op { form ... } }
    }
}
```

## Hints

- role="status" is a polite live region — toasts shouldn't shout over screen readers.
- The undo form is method="post" with input type="hidden" name="op" value=(op).
- Dismiss is client-side only: type="button" so it never submits anything.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


