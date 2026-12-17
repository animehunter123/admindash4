
# 021 — Two Columns, One Key

## Concept

A composite PRIMARY KEY (a, b) makes the combination unique rather than either column alone.

## Task

A bookmark can carry many tags and a tag can sit on many bookmarks, but the same pair twice is nonsense. Create the junction table bookmark_tags whose primary key is the (bookmark_id, tag_id) pair, then prove the same bookmark with two different tags works while the exact same pair twice does not.

## Starter

```sql
CREATE TABLE bookmark_tags (
  bookmark_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL
  -- TODO: PRIMARY KEY over both columns together
);
```

## Hints

- A table-level PRIMARY KEY (a, b) goes after the column list, separated by a comma.
- Neither column alone is unique — only the pair is.
- A composite key table gets no separate rowid alias column automatically.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


