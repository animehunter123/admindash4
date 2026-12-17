
# Maud 007 - Loops with @for

> Track: Maud · Exercise 7 of 25 · Hints only - no solutions.

## Concept

@for item in &collection { ... } repeats markup per element - bookmark lists, board posts, tree nodes. Borrow the collection so it survives rendering.

## Task

Render a ul of bookmark titles+urls from &[(String,String)], each an li > a. Then render the same data as options for a select.

## Starter snippet

```rust
use maud::{html, Markup};
fn list(items: &[(String, String)]) -> Markup { html!{ ul { /* TODO @for */ } } }
```

## Hints

- Pattern in the loop: @for (title, url) in items { } destructures tuples.
- Render functions take references - the caller keeps the data.

## Check yourself

Both list and select contain one entry per item, in order.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


