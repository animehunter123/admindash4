
# 044 — Don't Hold the Door Open

## Concept

An open transaction holds a pooled connection (and locks) for its whole lifetime, including across slow awaits.

## Task

Find the flaw: a handler begins a transaction, then awaits a slow HTTP call to fetch a page title, then inserts and commits. Restructure the code so the slow fetch happens BEFORE the transaction begins, and write a comment naming what the original version was hogging.

## Starter

```rust
// Flawed sketch (rewrite it):
// let mut tx = pool.begin().await?;
// let title = fetch_title_slowly(url).await;  // <- seconds pass
// insert...; tx.commit().await?
```

## Hints

- A pool with 5 connections and 5 door-holders is a pool with 0 connections.
- Gather inputs first, transact second — the transaction should contain only database work.
- Locks held across the await can also block OTHER transactions touching the same rows.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


