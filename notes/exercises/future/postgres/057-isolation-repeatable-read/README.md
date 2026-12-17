
# 057 — Repeatable Read Time Capsule

## Concept

REPEATABLE READ pins one snapshot for the whole transaction; conflicting concurrent updates raise a serialization error.

## Task

Repeat the two-session price experiment under REPEATABLE READ so A sees one consistent price, then have both sessions update the same row and observe the error the second committer receives.

## Starter

```sql
-- Session A: BEGIN ISOLATION LEVEL REPEATABLE READ; ...
-- Session B: UPDATE + COMMIT mid-way, then race an UPDATE
-- TODO: record A's stable reads and B's error

```

## Hints

- SET TRANSACTION or BEGIN ISOLATION LEVEL picks the level.
- A's snapshot is taken at its first real query, not at BEGIN.
- The loser's error mentions 'could not serialize access' — retry is the app's job.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


