
# 058 — Rendering a Kanban Board

## Concept

A board is nested loops: columns across, cards down — with per-column counts, empty-column states, and data attributes carrying ids for drag-and-drop JS.

## Task

Render a kanban board from Vec<Column> (name + Vec<Card>): each column a <section data-col=(name)> with header (name + count), cards as <article draggable="true" data-id>, and a friendly 'No cards yet — drag one over or add one below' empty state per column. A board with zero columns gets its own page-level message.

## Starter

```rust
use maud::{html, Markup};
struct Card { id: u64, title: String, tags: Vec<String> }
struct Column { name: String, cards: Vec<Card> }
fn board(cols: &[Column]) -> Markup { todo!() }
```

## Hints

- Reuse a card partial from earlier exercises if you have one — composition is the point.
- draggable="true" is an attribute value, not a boolean toggle — write it explicitly.
- Column counts come from col.cards.len() via @let, not a stored field that can drift.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


