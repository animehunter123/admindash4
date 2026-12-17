
# Maud 011 - Components with Typed Props

> Track: Maud · Exercise 11 of 25 · Hints only - no solutions.

## Concept

Bigger components take a struct of props instead of many arguments - borrow what you can (&str, slices) to avoid clones, own what must outlive the call. Type signatures are the component's documentation.

## Task

Define struct Card<'a> { title: &'a str, body: &'a str, tags: &'a [String], admin: bool } and fn card(props: Card) -> Markup rendering title, body, tag badges (reuse badge), and an admin-only Edit link. Call it twice with different props.

## Starter snippet

```rust
use maud::{html, Markup};
struct Card<'a> { title: &'a str, body: &'a str, tags: &'a [String], admin: bool }
// TODO: card()
```

## Hints

- Lifetimes on the props struct let it borrow instead of own.
- Reuse earlier partials - components compose.

## Check yourself

Cards render correctly; Edit link appears only when admin is true.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


