
# 098 — Mini-Project: The Full Board Page

## Concept

Full-circle composition: layout + toolbar + search state + post cards + pagination + modals + toast, wired to one data struct — the capstone board page, grown up.

## Task

Rebuild the board page as a senior would: a BoardView struct (posts page slice, page, total_pages, query, scope, perms, flash) and ONE render function composing toolbar, cards, pagination, a delete-confirm modal per deletable post (or one modal with data-id — choose and justify), and the flash toast. Snapshot-test the whole page for a small fixture.

## Starter

```rust
use maud::{html, Markup};
struct BoardView { q: String, page: usize, total_pages: usize, manager: bool, flash: Option<String> /* TODO: posts */ }
fn board_page_full(v: &BoardView) -> Markup { todo!() }
```

## Hints

- A view-model struct ends the 9-argument function problem — that's the design lesson.
- One reusable modal + data attributes scales better than N modals; either is acceptable if justified in a comment.
- Your snapshot will be long — assert on key substrings per region rather than one golden wall of HTML.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


