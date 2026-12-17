
# 056 — Tabs and Subnavs

## Concept

Tab-style subnavigation is a list of links where the active tab carries .active + aria-current, optionally with count badges — same active-state discipline as main nav, different costume.

## Task

Build a kanban board subnav: one tab per board (name + card count badge), an active tab for the current board, and a final '+ New board' tab-styled link. Boards are (id, name, count) data; the new-board link must never appear 'active'.

## Starter

```rust
use maud::{html, Markup};
struct BoardTab { id: u64, name: String, cards: usize }
fn board_tabs(boards: &[BoardTab], current: u64) -> Markup {
    html! { // TODO: nav.subnav { @for tabs + new-board link }
    }
}
```

## Hints

- Reuse the is_active idea from nav — a plain id comparison here.
- Badge counts are numbers: splice the usize directly, no formatting needed.
- Keep tab hrefs as /kanban?board=(id) style query links or /kanban/(id) — pick one and be consistent.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


