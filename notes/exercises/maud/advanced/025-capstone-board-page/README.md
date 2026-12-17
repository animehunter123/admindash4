
# Maud 025 - Capstone: Board Page Template

> Track: Maud · Exercise 25 of 25 · Hints only - no solutions.

## Concept

Full page, no new concepts: layout, search form with current query, scope label, post cards list with paging footer, empty state, login-gated New Post button.

## Task

Write fn board_page(...) -> Markup taking user Option, query &str, scope label &str, posts (a slice of a PostData struct you define), page/total_pages. Compose: layout, header with scope chip, search form (value=query), @for post_card, empty state @if none, pager links @if applicable, New Post @if logged in.

## Starter snippet

```rust
use maud::{html, Markup};
// Reuse layout, post_card, no_results from earlier exercises.
// TODO: board_page
```

## Hints

- Pager hrefs splice the page numbers into a format! string or attribute expression.
- Write the section list as comments first, then fill each with a reused partial.

## Check yourself

Page composes all pieces; empty and logged-out variants render correctly.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


