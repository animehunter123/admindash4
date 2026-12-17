
# 079 — Kanban Boards and Cards

## Concept

Multi-board Kanban needs boards, columns and cards tables with fractional or integer ordering per container.

## Task

Model admindash's multi-board Kanban: boards own columns, columns own cards, every container orders its children by position; then write queries for one board fully loaded (board -> columns -> cards, all in order) and for moving a card to a new column at a given position (renumbering in one transaction).

## Starter

```sql
-- TODO: CREATE TABLE boards, columns(board_id FK), cards(column_id FK, position int)
-- TODO: SELECT one board's columns+cards ordered; BEGIN; move-card UPDATEs; COMMIT;

```

## Hints

- positions are per-parent: UNIQUE(column_id, position) on cards keeps order sane.
- The full-board read is two ordered queries or one JOIN ordered by column then card position.
- The move is: shift target column's positions, update the card, close the gap — all in one transaction.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


