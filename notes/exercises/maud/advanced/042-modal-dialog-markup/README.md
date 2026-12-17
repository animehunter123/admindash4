
# 042 — Modals: The <dialog> Element

## Concept

A modal is structure + attributes: <dialog> (or a div role="dialog" aria-modal) with a labeled heading, the content, and a close control — the show/hide behavior is JS, the contract is markup.

## Task

Build a modal(id, title, body: Markup, actions: Markup) component using <dialog>, aria-labelledby pointing at its heading id (derived from the modal id), a form method="dialog" close button, and an actions footer. Instantiate it as a logout-confirm and a delete-confirm to prove it's generic.

## Starter

```rust
use maud::{html, Markup};
fn modal(id: &str, title: &str, body: Markup, actions: Markup) -> Markup {
    html! { // TODO: dialog id=(id) aria-labelledby=(format!("{id}-title"))
    }
}
```

## Hints

- Derive related ids from the one id parameter so callers can't mismatch them.
- form method="dialog" closes the dialog on submit with no JS — perfect for a plain close button.
- The title is user-adjacent data: splice it escaped like everything else.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


