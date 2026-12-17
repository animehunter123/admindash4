
# 034 — Reading Rows By Hand

## Concept

sqlx::Row's get/try_get read columns by name or index from an untyped row when no struct fits.

## Task

A one-off report query returns a grab-bag: a count, a name and a nullable score. Fetch it with sqlx::query (no struct), then read each column by name with try_get, handling the nullable one as Option.

## Starter

```rust
use sqlx::Row;
// TODO: sqlx::query("SELECT ...") then row.try_get by column name
```

## Hints

- try_get returns a Result — decode errors are data problems, not panics, if you let them be.
- Column names in get calls must match the SELECT's output names or aliases.
- Index-based get(0) works too, but names survive column reordering better.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


