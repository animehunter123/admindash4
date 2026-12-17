
# 100 — Capstone: admindash Grows a Database

## Concept

The full arc: schema, migrations, importer, verification, trait seam, cutover and tests, composed into one deliverable.

## Task

Assemble everything from exercises 86-99 into one clean run against a fresh checkout: design the schema, migrate, import the real admindash4.json in one transaction, verify the census, serve the app on sqlx behind the Store trait, and pass a test suite covering constraints, search and the JSON round-trip export. Write a one-page MIGRATION-NOTES.md: what you chose, what surprised you, what you would do differently with ten times the data.

## Starter

```rust
# Capstone checklist:
# [ ] schema + migrations  [ ] importer (atomic, idempotent)
# [ ] verifier PASS        [ ] handlers on sqlx
# [ ] tests green           [ ] MIGRATION-NOTES.md
```

## Hints

- Work the checklist in order; each stage's output is the next stage's input, exactly as the exercises built it.
- The notes page is part of the deliverable — the next migrator (possibly future you) reads it first.
- If a stage fails, fix that stage; the arc's discipline is never patching around a red verifier.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


