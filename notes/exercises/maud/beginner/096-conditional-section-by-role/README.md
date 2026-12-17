
# 096 — Managers See More

## Concept

Role-gated sections render extra controls for managers while others get the read-only view.

## Task

Build fn widget_card(name, can_manage) rendering the widget name always, plus Save and Delete buttons only when can_manage — admindash4's workbench rule in one card.

## Starter

```rust
use maud::{html, Markup};
fn widget_card(name: &str, can_manage: bool) -> Markup {
    // TODO: name plus @if can_manage { buttons }
}
```

## Hints

- The read-only view is the default markup; controls are the @if addition.
- Hiding a button is presentation — note in a comment the server must still check permissions.
- Test both flag values for both presence and absence of Save.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


