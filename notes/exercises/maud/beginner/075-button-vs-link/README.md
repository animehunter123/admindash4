
# 075 — Buttons Do, Links Go

## Concept

Buttons trigger actions (often in forms); anchors navigate — Maud renders both, semantics are your choice.

## Task

Render a toolbar with a link styled .btn to /new and a real submit button labeled Delete inside a small form — one goes somewhere, one does something irreversible.

## Starter

```rust
use maud::{html, Markup};
fn toolbar() -> Markup {
    // TODO: a.btn plus form { button type="submit" }
}
```

## Hints

- Give the anchor a class so CSS can dress it as a button.
- The Delete button needs a form around it to submit anything.
- button type defaults to submit inside forms — write it explicitly anyway.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


