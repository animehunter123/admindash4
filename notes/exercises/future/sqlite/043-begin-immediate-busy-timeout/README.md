
# 043 — Locked Out, Politely Waiting

## Concept

BEGIN IMMEDIATE takes the write lock up front, and PRAGMA busy_timeout makes a blocked writer wait instead of failing instantly.

## Task

Two terminals, one database file: the first holds a write transaction open while the second tries to insert and gets 'database is locked'. Set a busy timeout in the second connection, retry, and have the first commit so the second's insert finally lands — note in comments who waited and for roughly how long.

## Starter

```sql
-- terminal 1: BEGIN IMMEDIATE; (hold it open)
-- terminal 2: try an INSERT and watch it fail
PRAGMA busy_timeout = 5000;
-- TODO: retry the INSERT from terminal 2
```

## Hints

- Two sqlite3 CLI processes on the same file reproduce the lock honestly.
- SQLITE_BUSY is the 'database is locked' error; busy_timeout is in milliseconds.
- BEGIN DEFERRED waits until the first write to grab the lock — that delay is where surprises live.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


