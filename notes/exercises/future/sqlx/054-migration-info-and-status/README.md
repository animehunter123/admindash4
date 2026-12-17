
# 054 — Reading the Migration Tea Leaves

## Concept

sqlx migrate info reports applied vs pending migrations and surfaces checksum or missing-file problems.

## Task

Create a small mess on purpose: two applied migrations and one pending, then run migrate info and annotate its output line by line — which ran, which waits, and what the version numbers are actually made of.

## Starter

```rust
# TODO: set up 2 applied + 1 pending
# TODO: sqlx migrate info
# annotate: version / description / status per line
```

## Hints

- The version prefix comes from the migration filename's timestamp or sequence number, depending on how you added it.
- info reads _sqlx_migrations and the folder together — drift between them is exactly what it reveals.
- The same information is available in code from the Migrator if a health endpoint ever wants it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


