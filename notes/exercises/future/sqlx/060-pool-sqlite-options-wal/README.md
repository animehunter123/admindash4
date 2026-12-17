
# 060 — SQLite Pool, Grown-Up Settings

## Concept

SqliteConnectOptions controls create_if_missing, journal_mode (WAL) and busy_timeout for file databases.

## Task

Open admindash's future SQLite file through connect options: create the file if missing, enable WAL journaling so readers do not queue behind writers, and set a busy timeout. Verify the journal mode by querying it back with PRAGMA.

## Starter

```rust
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode};
// TODO: options with create_if_missing, journal_mode(Wal), busy_timeout
// TODO: PRAGMA journal_mode to confirm
```

## Hints

- Connect options go to SqlitePoolOptions::connect_with, or a single connection via SqliteConnection::connect_with.
- WAL persists on the database file — the -wal sidecar file is the visible evidence.
- busy_timeout turns instant 'database is locked' errors into patient retries.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


