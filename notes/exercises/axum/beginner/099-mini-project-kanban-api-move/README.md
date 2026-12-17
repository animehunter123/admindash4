
# 099 — Mini-Project: Kanban API (Moves)

## Concept

Capstone part two: moving a card is a targeted field update by id — PATCH semantics over shared state, with validation on the destination.

## Task

Complete the kanban API: POST /cards/{id}/move with Json {"column": "doing"} moves the card (validate the column, 404 unknown ids, return the updated card as Json), DELETE /cards/{id} removes a card, and GET /board returns Json grouping counts per column like {"todo": 2, "doing": 1, "done": 0}. Play a full game: create three cards, move one twice, delete one, and let /board narrate the final score.

## Starter

```rust
#[derive(serde::Deserialize)]
struct MoveCard { column: String }
#[derive(serde::Serialize)]
struct BoardCounts { todo: usize, doing: usize, done: usize }
// TODO: move + delete + counts handlers
```

## Hints

- The move handler is exercise 49's toggle with a validated String instead of a flipped bool.
- Counts: iterate once and match on card.column to bump the right field.
- Validate the column BEFORE looking up the id, or after? Pick an order and defend it in a comment — APIs are full of these micro-decisions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


