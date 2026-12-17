
# 019 — Defaults That Do the Paperwork

## Concept

DEFAULT supplies a value when an INSERT omits the column, including CURRENT_TIMESTAMP and parenthesized expressions.

## Task

Every bookmark row should record when it was added and start life unread, without the app remembering to say so. Build a bookmarks table where created_at defaults to the current timestamp and status defaults to 'unread', then insert a row giving only the URL and inspect what filled itself in.

## Starter

```sql
CREATE TABLE bookmarks (id INTEGER PRIMARY KEY, url TEXT NOT NULL,
  status TEXT,    -- TODO: DEFAULT 'unread'
  created_at TEXT -- TODO: DEFAULT the current timestamp
);
INSERT INTO bookmarks (url) VALUES ('https://example.com');
```

## Hints

- CURRENT_TIMESTAMP is a keyword default; expression defaults like (datetime('now')) need parentheses.
- Defaults fire only when the column is omitted or the DEFAULT keyword is used explicitly.
- SELECT the row back to see the generated values.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


