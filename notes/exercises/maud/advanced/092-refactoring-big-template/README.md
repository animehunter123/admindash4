
# 092 — Mini-Project: Split the Monster Template

## Concept

Refactoring a template means extracting partials along data boundaries (header, row, footer) until the top-level function reads like an outline — behavior identical, output byte-identical.

## Task

Write a deliberately monstrous single-function board page (60+ lines of nested html! — suffer briefly), snapshot its exact output in a test, then refactor into layout + toolbar + post_card + pagination partials until the page function is under 15 lines. The snapshot test must pass UNCHANGED throughout.

## Starter

```rust
use maud::{html, Markup};
// Step 1: fn board_page_monster(...) -> Markup { /* everything inline */ }
// Step 2: extract partials; keep #[test] fn output_unchanged() pinned to a golden string
```

## Hints

- Golden-string test first, refactor second — the test is your safety net, write it before touching structure.
- Extract along loop boundaries first: the @for body becomes the card partial almost mechanically.
- If output changes by whitespace only, decide whether that matters (for HTML it doesn't — but make it a decision, not an accident).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


