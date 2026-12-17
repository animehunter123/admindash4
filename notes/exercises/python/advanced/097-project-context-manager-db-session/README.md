
# 097 — Project: A Database Session Context Manager

## Concept

Wrapping a sqlite connection in a context manager class guarantees commit-or-rollback and close, whatever the block does.

## Task

Write a DbSession class usable as 'with DbSession(path) as cur:' that commits on success, rolls back on exception and always closes, then demo it with a successful insert and a failing one, verifying the table contents after each.

## Starter

```python
import sqlite3
class DbSession:
    def __init__(self, path):
        self.path = path
    # TODO: __enter__ returns a cursor; __exit__ commits/rolls back/closes
print('session ready')
```

## Hints

- __enter__ should create the connection, store it on self, and return conn.cursor() or the connection.
- __exit__ receives exception info: commit if exc_type is None, else rollback.
- Use ':memory:' carefully — each new connection is a fresh database; a temp file shows persistence better.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


