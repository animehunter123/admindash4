
# 100 — Capstone: Mini Kanban API

## Concept

A kanban API adds ordering and moves to CRUD: cards live in columns, and a move changes column and position atomically under one lock.

## Task

Build boards with columns and cards in shared state: create board/column/card endpoints, GET returning the nested board JSON, POST /cards/{id}/move taking {to_column, to_index} and applying it in one write lock, an HTMX fragment endpoint rendering one column, JSON-file persistence on mutation, and tests for the move's edge cases (same column, last position, missing card).

## Starter

```rust
#[derive(Serialize, Deserialize, Clone)]
struct Board { id: u64, title: String, columns: Vec<Column> }
#[derive(Serialize, Deserialize, Clone)]
struct Column { id: u64, title: String, cards: Vec<Card> }
// TODO: the whole capstone — routes, move logic, fragment, persistence, tests
```

## Hints

- The move is: remove the card, then insert at the clamped index — in that order, under one lock.
- Clamp to_index to the target column's length instead of erroring on oversized values.
- Write the move tests first; they are the specification of the whole project.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


