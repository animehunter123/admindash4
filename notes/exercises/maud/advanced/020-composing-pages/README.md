
# Maud 020 - Composing a Full Page

> Track: Maud · Exercise 20 of 25 · Hints only - no solutions.

## Concept

A real page = layout + several partials + data-driven sections, with empty states and permission-based sections. Composition order and borrowing the same data in multiple partials are the practical skills.

## Task

Assemble a home page via your layout(): a search form partial, a bookmarks list partial (reuse @for code), a widgets section that renders only if non-empty, and an admin section only if admin. Pass one data struct holding everything.

## Starter snippet

```rust
use maud::{html, Markup};
struct Home<'a> { user: Option<&'a str>, bookmarks: &'a [(String,String)], widgets: &'a [String], admin: bool }
// TODO: home_page(Home) -> Markup using layout + partials
```

## Hints

- Sections as separate fns, page fn only orchestrates.
- Empty widgets slice should remove the whole section heading, not just the list.

## Check yourself

Page renders all applicable sections and omits inapplicable ones cleanly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


