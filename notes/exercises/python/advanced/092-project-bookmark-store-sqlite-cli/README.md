
# 092 — Project: Bookmark Store CLI on SQLite

## Concept

argparse subcommands over a sqlite table (with a UNIQUE url column) build a durable, duplicate-resistant bookmark tool.

## Task

Build a bookmark CLI backed by a bookmarks.db file: add (title, url, tags) rejecting duplicate URLs via the UNIQUE constraint, search by word across title and tags, and list; store tags as a comma-joined string and handle the duplicate error with a friendly message.

## Starter

```python
import argparse, sqlite3
DB = 'bookmarks.db'
SCHEMA = 'CREATE TABLE IF NOT EXISTS bookmarks (title TEXT, url TEXT UNIQUE, tags TEXT)'
# TODO: add/search/list handlers and subparsers
print(SCHEMA)
```

## Hints

- Catch sqlite3.IntegrityError on add — the database enforces uniqueness for you.
- Search with LIKE parameters: WHERE title LIKE ? with ('%word%',), never f-string SQL.
- Open a fresh connection per command and close it (or use with closing()).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


