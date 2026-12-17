
# 074 — Named Constraints, Named Errors

## Concept

DatabaseError::constraint() names the violated constraint, letting you map specific rules to specific messages.

## Task

Bookmarks have two rules: unique URL per tree, and a CHECK that titles are non-empty. Catch violations of each and return different user messages ('already in this tree' vs 'title required'), keyed off the constraint name rather than the raw database text.

## Starter

```rust
-- schema: CONSTRAINT bookmarks_url_tree UNIQUE (tree_id, url),
--        CONSTRAINT bookmarks_title_nonempty CHECK (length(title) > 0)
// TODO: match err constraint() to pick the message
```

## Hints

- Naming constraints in the schema is what makes this possible — anonymous constraints get generated names you cannot rely on.
- Check violations report ErrorKind::CheckViolation on Postgres.
- Keep a small match on constraint names in ONE place (the error module), not scattered through handlers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


