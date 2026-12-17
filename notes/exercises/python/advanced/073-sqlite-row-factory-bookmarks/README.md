
# 073 — row_factory: Rows as Dicts

## Concept

Setting conn.row_factory = sqlite3.Row makes query results accessible by column name and convertible with dict(row).

## Task

Build a small bookmarks table (title, url, tags), query it with row_factory set, print each bookmark as a real dict, and write a helper that returns all bookmarks as a list of dicts ready for json.dump.

## Starter

```python
import sqlite3, json
conn = sqlite3.connect(':memory:')
# TODO: table, inserts, row_factory query, dict export
print('bookmarks db')
```

## Hints

- Set row_factory before executing the SELECT.
- dict(row) works because sqlite3.Row supports keys() and indexing by name.
- json.dumps the list of dicts to prove it is export-ready.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


