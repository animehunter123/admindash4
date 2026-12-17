
# Maud 006 - Conditionals in Templates

> Track: Maud · Exercise 6 of 25 · Hints only - no solutions.

## Concept

@if / @else if / @else blocks inside html! choose markup by Rust conditions - login state, empty lists, admin-only sections (admindash4 hides the Administrative tree this way).

## Task

Render a header area: if user: Option<&str> is Some, show "Logged in as (name)" and a logout button; else show a Login button. Add an admin-flag branch showing an extra badge.

## Starter snippet

```rust
use maud::{html, Markup};
fn header(user: Option<&str>, is_admin: bool) -> Markup { html!{ /* TODO: @if let Some... */ } }
```

## Hints

- Maud control keywords start with @ inside html!.
- @if let Some(name) = user { } works like Rust's if let.

## Check yourself

All three states (anon, user, admin) render distinctly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


