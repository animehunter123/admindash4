
# 093 — Importer, Step Six: Trust, But Count

## Concept

A verification pass compares aggregate counts and spot-checks between source JSON and target database.

## Task

Write the verifier: recompute the JSON census (trees, nodes by kind, distinct tags, links per tree) from the file, compute the same numbers with SQL, and print them side by side with a PASS/FAIL per line. It must catch a deliberately deleted node.

## Starter

```rust
async fn verify(pool: &sqlx::PgPool, data: &OldData) -> anyhow::Result<()> {
    // TODO: JSON-side counts vs SQL-side counts, compared line by line
    Ok(())
}
```

## Hints

- COUNT(*) with GROUP BY kind/tree translates most census lines directly.
- Aggregates catch deletion; add one deep spot-check (a known nested path) to catch parent mix-ups counts cannot see.
- Exit non-zero on any FAIL so a script can gate the cutover on it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


