
# 027 — Catch-All Query Bag

## Concept

Query<HashMap<String, String>> captures arbitrary query parameters without declaring fields in advance.

## Task

Build GET /echo-params that accepts any query string at all and returns one line per parameter, sorted by key, like "color = purple". /echo-params?b=2&a=1&z=last must print a, b, z in that order — a bag, but a tidy one.

## Starter

```rust
use std::collections::HashMap;
use axum::extract::Query;

async fn echo(Query(params): Query<HashMap<String, String>>) -> String {
    // TODO: sort the keys, join lines
    todo!()
}
```

## Hints

- HashMap iteration order is random, so collect keys into a Vec and sort them.
- Values are always Strings here — parsing numbers becomes your problem, which is the trade-off.
- Joining lines with "\n" and returning one String keeps it simple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


