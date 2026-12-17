
# 029 — @match in the Template

## Concept

@match works inside html! like Rust's match: exhaustive arms, each producing markup, ideal for enums like status or role.

## Task

Render a post's status pill with @match over a Status enum (Draft/Review/Published/Archived): each arm gets its own label, class, and tiny inline icon character. Add a wildcard-free match — the compiler should complain if a fifth status ever appears.

## Starter

```rust
use maud::{html, Markup};
enum Status { Draft, Review, Published, Archived }
fn pill(s: &Status) -> Markup {
    html! { // TODO: @match s { ... } inside a span
    }
}
```

## Hints

- @match needs the value; match on s or *s depending on the borrow.
- Each arm is a block of markup: Status::Draft => { span.pill.draft { "Draft" } }.
- Exhaustiveness is the feature: no _ arm unless the enum is genuinely open-ended.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


