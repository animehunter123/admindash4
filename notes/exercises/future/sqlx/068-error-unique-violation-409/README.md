
# 068 — Unique Violation, Politely Declined

## Concept

Database errors expose kind() (e.g. ErrorKind::UniqueViolation) via the DatabaseError trait for portable mapping.

## Task

Tag names are unique; creating a duplicate should answer 'already exists', not explode. Catch the insert error, ask it for its kind, and map UniqueViolation to AppError::Conflict while letting every other error pass through as a database error.

## Starter

```rust
use sqlx::error::ErrorKind;
// TODO: insert tag; on Err, downcast to a database error and check kind()
```

## Hints

- err.as_database_error() gets you the DatabaseError; its kind() is an enum, not a string to grep.
- ErrorKind lives under sqlx::error and is shared across backends.
- Match the constraint name too if only ONE unique constraint should mean Conflict — the trait exposes constraint() for that.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


