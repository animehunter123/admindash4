
# 024 — SET NULL, RESTRICT and Friends

## Concept

Foreign key actions ON UPDATE CASCADE, ON DELETE SET NULL and RESTRICT each define a different reaction to parent changes.

## Task

Three relationships, three policies: a bookmark whose folder is deleted should become unfiled (SET NULL), an invoice whose customer is deleted must block the delete (RESTRICT/NO ACTION), and a note whose parent id is renumbered should follow (ON UPDATE CASCADE). Build one small table per policy and demonstrate each behavior.

## Starter

```sql
-- TODO: bookmarks.folder_id -> folders, action: SET NULL
-- TODO: invoices.customer_id -> customers, action: RESTRICT
-- TODO: notes.parent_id -> parents, action: ON UPDATE CASCADE
```

## Hints

- SET NULL requires the child column to be nullable.
- RESTRICT checks immediately; NO ACTION can be deferred to commit time.
- Test UPDATE of a parent's primary key separately from DELETE — they are independent actions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


