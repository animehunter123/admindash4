
# 075 — Notify with a Payload, via Trigger

## Concept

NOTIFY channel, 'payload' carries a short string; a trigger with pg_notify() can emit events on row changes automatically.

## Task

Write a trigger so inserting a bookmark notifies 'bookmarks_changed' with the new bookmark's id as payload, and show a listening session receiving it with no manual NOTIFY anywhere.

## Starter

```sql
-- bookmarks(id int, title text)
-- TODO: CREATE FUNCTION notify_bookmark() RETURNS trigger ... pg_notify(...)
-- TODO: CREATE TRIGGER ... AFTER INSERT ... EXECUTE FUNCTION ...

```

## Hints

- pg_notify(channel, payload) is the function form of NOTIFY.
- NEW.id::text makes a fine payload; keep payloads under 8000 bytes.
- The listener still only hears it after the inserting transaction commits.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


