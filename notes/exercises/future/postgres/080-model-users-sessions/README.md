
# 080 — Users, Roles and Sessions

## Concept

Application users belong in a table (not Postgres roles); sessions store a token hash with an expiry for login state.

## Task

Design admindash's account tables in Postgres: users (unique case-insensitive email, password hash text, is_admin flag) and sessions (token hash primary key, user FK, expires_at), plus the 'who owns this session right now' lookup query that rejects expired sessions.

## Starter

```sql
-- TODO: CREATE TABLE users(...), sessions(token_hash text PRIMARY KEY, user_id FK, expires_at timestamptz)
-- TODO: SELECT user JOIN sessions WHERE token AND expires_at > now()

```

## Hints

- Store hashes, never raw passwords or raw session tokens.
- The case-insensitive email needs the lower() expression index from earlier.
- ON DELETE CASCADE from users to sessions cleans up deleted accounts.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


