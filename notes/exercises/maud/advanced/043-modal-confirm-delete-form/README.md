
# 043 — The Confirm-Delete Modal

## Concept

Destructive actions pair a confirm modal with a real POST form (hidden id field, explicit submit button) — never a GET link dressed as a button.

## Task

Build confirm_delete(item_name, action_url, id) rendering a modal that names the exact item being deleted (escaped — item names are user data and this is where an XSS would be embarrassing), explains it can be undone from the toast, and posts to the delete endpoint with a hidden id input.

## Starter

```rust
use maud::{html, Markup};
fn confirm_delete(item_name: &str, action: &str, id: u64) -> Markup {
    // TODO: reuse a modal component or hand-roll dialog + form method="post"
    todo!()
}
```

## Hints

- The form needs method="post" action=(action) and input type="hidden" name="id" value=(id).
- Buttons: a safe default (Cancel, autofocus) and a clearly-danger submit (class btn-danger).
- Reusing exercise 42's modal keeps ids/aria consistent — compose, don't copy-paste.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


