
# 071 — Transactions and executemany

## Concept

sqlite3 connections are context managers for transactions: the block commits on success and rolls back on exception; executemany runs one statement for many rows.

## Task

Create a players table, insert four players with executemany inside a transaction, then deliberately raise an error during a second insert batch and show that batch rolled back while the first survived.

## Starter

```python
import sqlite3
conn = sqlite3.connect(':memory:')
conn.execute('CREATE TABLE players (name TEXT, score INT)')
# TODO: executemany insert, then a failing batch, then SELECT all
print('db ready')
```

## Hints

- Use 'with conn:' around each batch to get commit/rollback behavior.
- executemany takes a list of tuples matching the ? placeholders.
- Trigger the rollback with a real error, like inserting into a missing table, inside the with block.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


