
# 084 — An Undo Log in Postgres

## Concept

Storing inverse operations (or before-images) in an audit table inside the same transaction makes undo transactional.

## Task

Give the nodes table an undo_log companion: a trigger (or explicit inserts) records each node's before-image on UPDATE/DELETE in the same transaction, and write the 'undo last change' statements that restore from the newest log entry.

## Starter

```sql
-- nodes(...), undo_log(id, node_id, before jsonb, changed_at)
-- TODO: trigger or manual logging on UPDATE; restore-from-log statements
SELECT * FROM undo_log;
```

## Hints

- to_jsonb(OLD) captures the before-image in one call.
- Same-transaction logging means a rollback erases change and log together — the key property.
- Restoring is an upsert of the before-image keyed by node_id.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


