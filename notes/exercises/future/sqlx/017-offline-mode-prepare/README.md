
# 017 — Packing Queries for Offline

## Concept

cargo sqlx prepare records macro query metadata into a .sqlx cache so the crate compiles without a live database (SQLX_OFFLINE=true).

## Task

Your CI machine has never met your database and never will. Run the prepare step for a small crate using query!, inspect what landed in the .sqlx directory, then prove the crate still builds with the database switched off and offline mode enabled.

## Starter

```rust
# TODO: the prepare command
# TODO: the build command with offline mode on
ls .sqlx/
```

## Hints

- The prepare subcommand belongs to sqlx-cli and needs DATABASE_URL set while it runs.
- Each cached query is a JSON file named by a hash of the SQL.
- Commit the .sqlx directory — it is source code now, not a build artifact.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


