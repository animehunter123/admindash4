
# 037 — The Audit Trigger That Never Sleeps

## Concept

An AFTER INSERT trigger runs automatically after each insert, perfect for writing an audit log.

## Task

Compliance (your future self) wants to know when every bookmark was added. Create an audit_log table and an AFTER INSERT trigger on bookmarks that writes one audit row per insert, then add two bookmarks and read the log back.

## Starter

```sql
CREATE TABLE audit_log (id INTEGER PRIMARY KEY, event TEXT, bookmark_id INTEGER, at TEXT);
-- TODO: CREATE TRIGGER ... AFTER INSERT ON bookmarks
-- TODO: insert a bookmark and SELECT the audit_log
```

## Hints

- Inside a trigger, NEW.column refers to the row just inserted.
- The trigger body is one or more statements between BEGIN and END; — not a transaction BEGIN.
- AFTER INSERT ON bookmarks FOR EACH ROW is the shape to aim for.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


