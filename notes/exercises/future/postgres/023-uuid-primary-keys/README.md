
# 023 — UUIDs for the Invite List

## Concept

gen_random_uuid() (built in since PG13) generates UUID primary keys that are safe to mint anywhere.

## Task

Build a party_invites table keyed by a UUID defaulting to gen_random_uuid(), invite five guests, and fetch one invite by its UUID pasted as text, casting carefully.

## Starter

```sql
-- TODO: CREATE TABLE party_invites(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), guest text)
-- TODO: INSERT guests RETURNING id, then SELECT one by id

```

## Hints

- No extension is needed on modern Postgres for gen_random_uuid().
- RETURNING id shows the minted UUIDs.
- Compare a text literal with id = '...'::uuid so the comparison is typed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


