
# 084 — Mini Project: Profile Card

## Concept

Mini-project combining image, headings, lists, and conditional badges in one component.

## Task

Build fn profile_card(user) rendering a div.card with an avatar img, an h3 name, a p bio, a tag chip list, and an Admin badge only for admins — a trading card for a extremely employable goblin.

## Starter

```rust
use maud::{html, Markup};
struct User { name: String, bio: String, avatar: String, tags: Vec<String>, admin: bool }
fn profile_card(u: &User) -> Markup {
    // TODO: compose img, h3, p, tags loop, @if badge
}
```

## Hints

- Reuse patterns: avatar from exercise 65, chips from 64.
- Order the card: image, name, bio, tags, badge.
- Write one contains-test per feature to keep yourself honest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


