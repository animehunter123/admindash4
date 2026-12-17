
# 055 — Dropdowns with <details>

## Concept

A <details>/<summary> dropdown needs no JS for open/close: summary is the button, the menu is a list of links/buttons, styled and aria-labeled.

## Task

Build an actions dropdown for a board post: summary shows '⋯' with aria-label="Post actions", menu items Edit (link), Pin/Unpin (POST form button), and Delete (opens confirm — a button with data attributes). The Pin label must reflect current state.

## Starter

```rust
use maud::{html, Markup};
fn post_actions(id: u64, pinned: bool) -> Markup {
    html! { // TODO: details.menu { summary aria-label="Post actions" { "⋯" } ul { ... } }
    }
}
```

## Hints

- summary is focusable and keyboard-operable natively — that's why this pattern is accessible by default.
- Forms inside details are fine; keep each destructive item a real form, not a link.
- data-action / data-id attributes are the JS hooks if enhancement arrives later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


