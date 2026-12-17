
# 069 — The Orphan Prevention Society

## Concept

ErrorKind::ForeignKeyViolation signals an insert/update referencing a parent row that does not exist (or a delete that would orphan children).

## Task

Inserting a bookmark into tree 9999 (a tree of legend, not of record) must fail gracefully. Map the foreign-key violation to a clear AppError::InvalidTree and prove the mapping with a test that attempts the insert.

## Starter

```rust
// TODO: insert bookmark with tree_id 9999 inside a test
// TODO: assert the mapped error is InvalidTree
```

## Hints

- Same DatabaseError kind() machinery as unique violations — different variant, different user-facing meaning.
- Decide deliberately: is a bad parent id a 400 (client sent nonsense) or a 422? Pick one and defend it in a comment.
- The schema must actually declare the FOREIGN KEY for the database to enforce it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


