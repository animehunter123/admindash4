
# 072 — Accordions from Data

## Concept

An FAQ accordion is a @for over (question, answer) pairs rendered as <details> elements, with the first item optionally [open] — native disclosure, zero JS.

## Task

Render faq(items, open_first: bool): each item a details.faq with summary = question and body = answer (answer may contain a maud-built link — take answers as Markup, questions as &str). Exactly the first item gets [open] when open_first is true.

## Starter

```rust
use maud::{html, Markup};
struct Faq { q: String, a: Markup }
fn faq(items: &[Faq], open_first: bool) -> Markup {
    html! { // TODO: @for (i, item) in items.iter().enumerate() { details [open] ... }
    }
}
```

## Hints

- [open == (open_first && i == 0)] — the toggle expression does all the work.
- Answers as Markup let callers include links safely (built by maud, not raw strings).
- summary must be the first child of details — validators and browsers both care.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


