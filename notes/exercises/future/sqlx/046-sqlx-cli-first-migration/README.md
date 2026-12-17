
# 046 — sqlx-cli Moves In

## Concept

sqlx database create and sqlx migrate add/run drive schema changes from the command line, recorded in a _sqlx_migrations table.

## Task

Install sqlx-cli (SQLite flavor is fine), create a dev database with it, add a migration that creates the bookmarks table, run it, and then inspect the bookkeeping table sqlx created to remember what it did.

## Starter

```rust
# TODO: cargo install sqlx-cli --no-default-features --features sqlite
# TODO: sqlx database create
# TODO: sqlx migrate add create_bookmarks
# TODO: sqlx migrate run, then peek at _sqlx_migrations
```

## Hints

- DATABASE_URL tells the CLI where the database lives; a sqlite:// path works.
- migrate add only writes the .sql file — the CREATE TABLE is yours to author.
- The bookkeeping table stores a checksum per migration; remember it exists for a later exercise's mystery.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


