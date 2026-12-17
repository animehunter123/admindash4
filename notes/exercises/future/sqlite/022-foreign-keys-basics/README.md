
# 022 — Foreign Keys Are Off Until You Ask

## Concept

PRAGMA foreign_keys = ON enables enforcement of FOREIGN KEY ... REFERENCES constraints, which are decorative without it.

## Task

Your folders and bookmarks tables declare a foreign key, yet a bookmark pointing at folder 999 happily saves. Reproduce the orphan insert with enforcement off, turn the pragma on in a fresh connection, and show the same insert now fails with a foreign key error.

## Starter

```sql
CREATE TABLE folders (id INTEGER PRIMARY KEY, name TEXT);
CREATE TABLE bookmarks (id INTEGER PRIMARY KEY, folder_id INTEGER REFERENCES folders(id), url TEXT);
-- TODO: insert folder_id 999 with the pragma off, then on
```

## Hints

- The pragma is per-connection and resets when you reconnect — set it every time.
- PRAGMA foreign_keys; with no value reads the current setting.
- The REFERENCES clause can be inline on the column or a table-level FOREIGN KEY clause.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


