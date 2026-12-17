
# 095 — The Accessibility Audit

## Concept

Auditing markup means hunting known failure patterns: images without alt, buttons without names, inputs without labels, click-only divs, missing lang, and heading skips.

## Task

Write a starter page deliberately containing six accessibility sins (unlabeled icon button, alt-less img, unlabeled input, div-as-button, h1->h3 skip, placeholder-as-label), list the sins in a comment checklist, then fix every one in the component and add tests asserting each fix (aria-label present, alt present, label for= matches an id, and so on).

## Starter

```rust
use maud::{html, Markup};
// SINS: 1 icon button no name 2 img no alt 3 input no label
//       4 div onclick as button 5 heading skip 6 placeholder as label
fn audited_page() -> Markup { todo!() } // TODO: the FIXED version
```

## Hints

- Icon buttons: aria-label on the button, aria-hidden="true" on the decorative svg inside.
- A real <button> fixes sin 4's keyboard, focus, and semantics in one move.
- Placeholder is never a label: add a visually-hidden label if the design forbids visible ones.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


