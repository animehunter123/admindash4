
# 092 — Importer, Step Five: Safe to Run Twice

## Concept

Idempotent imports use natural keys with upserts so a re-run converges instead of duplicating.

## Task

The importer will absolutely get run twice by someone (probably you, at 1am). Add natural-key upserts — trees by name, tags by name, nodes by (tree, parent, position) or a stored source id — so a second run updates in place. Run it twice and diff the table counts.

## Starter

```rust
// TODO: INSERT ... ON CONFLICT (name) DO UPDATE / DO NOTHING per table
// run import twice; counts must be identical
```

## Hints

- Choosing the natural key is the design act; nodes are the hard case because JSON gives them no ids.
- Storing the import batch's source path/id on rows is one honest way to give nodes identity.
- DO NOTHING vs DO UPDATE decides whether re-runs can also FIX changed titles — pick deliberately.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


