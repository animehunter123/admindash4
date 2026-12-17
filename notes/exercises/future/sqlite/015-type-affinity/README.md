
# 015 — SQLite's Type System Is a Vibe

## Concept

SQLite type affinity converts values toward a column's declared type instead of enforcing it strictly.

## Task

A gremlin inserts the string '42', the number 42 and the text 'forty-two' into an INTEGER column of a scores table. Create the table, insert all three, and use typeof() in a SELECT to document what actually got stored for each row.

## Starter

```sql
CREATE TABLE scores (id INTEGER PRIMARY KEY, points INTEGER);
-- TODO: insert '42', 42 and 'forty-two'
-- TODO: SELECT points, typeof(points) FROM scores;
```

## Hints

- typeof() tells you the storage class of the value actually kept.
- Affinity converts when conversion is lossless; 'forty-two' cannot convert, so it stays TEXT.
- Declared types like VARCHAR(10) do not enforce length in SQLite — verify that too if you are curious.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


