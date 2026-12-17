
# 036 — Different Windows for Different Audiences

## Concept

CREATE VIEW with a WHERE that filters rows gives different audiences different slices of one table (row-level filtering by convention).

## Task

The public profile page must never see password hashes, and even the admin directory should not show them. Create two views over a users table — public_profiles with only id and name, admin_directory adding email — and query both to show the hash column is unreachable through either.

## Starter

```sql
-- users(id, name, email, password_hash, is_admin)
-- TODO: CREATE VIEW public_profiles AS SELECT id, name FROM users;
-- TODO: CREATE VIEW admin_directory AS SELECT id, name, email FROM users;
```

## Hints

- SQLite has no roles or grants — views filter by convention, not by security boundary.
- A view can also omit sensitive columns entirely, e.g. never expose a token column.
- Document in a comment that this is tidiness, not access control.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


