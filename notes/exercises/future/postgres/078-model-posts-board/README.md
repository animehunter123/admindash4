
# 078 — Message Board, Postgres Edition

## Concept

A posts table with author FK, timestamptz timestamps, soft-delete flag and a position column models admindash's board.

## Task

Create users and posts tables for the board: posts reference their author, support pinning (pinned posts first) and soft deletion, and write the board's front-page query (visible posts, pinned first, newest first, 20 per page).

## Starter

```sql
-- TODO: CREATE TABLE users(...), posts(id, author_id FK, title, body, pinned, deleted_at, created_at)
-- TODO: the front-page SELECT with LIMIT/OFFSET paging

```

## Hints

- Soft delete = deleted_at timestamptz NULL; visible means deleted_at IS NULL.
- ORDER BY pinned DESC, created_at DESC does the pinning sort.
- LIMIT 20 OFFSET 20 is page two — keyset paging is the upgrade to ponder.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


