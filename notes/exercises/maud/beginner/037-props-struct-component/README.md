
# 037 — Too Many Arguments? Struct!

## Concept

A component with many inputs takes a props struct instead of a long parameter list.

## Task

Define struct CardProps { title, body, pinned } and fn card(props: CardProps) -> Markup rendering a card that shows a Pin badge when pinned is true.

## Starter

```rust
use maud::{html, Markup};
struct CardProps { title: String, body: String, pinned: bool }
fn card(props: CardProps) -> Markup {
    // TODO: render fields, @if props.pinned badge
}
```

## Hints

- Access props fields in splices: (props.title).
- An @if inside the card handles the optional badge.
- Borrow the struct or its fields if you need them again after the call.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


