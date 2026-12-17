
# 072 — Joins and Foreign Keys

## Concept

FOREIGN KEY links a child row to a parent; a JOIN query combines them, and PRAGMA foreign_keys=ON makes SQLite enforce the links.

## Task

Create authors and books tables with a foreign key, insert two authors and three books, enable foreign-key enforcement, print each book with its author via a JOIN, and show that inserting a book for a nonexistent author now fails.

## Starter

```python
import sqlite3
conn = sqlite3.connect(':memory:')
# TODO: pragma, tables, inserts, join query, bad insert
print('library open')
```

## Hints

- Run conn.execute('PRAGMA foreign_keys = ON') before relying on enforcement.
- JOIN syntax: FROM books JOIN authors ON books.author_id = authors.id.
- Catch sqlite3.IntegrityError around the orphan insert.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


