
# 079 — Alphabetical, Your Way

## Concept

A query parameter can select a sort order applied to a cloned collection before responding, keeping stored order untouched.

## Task

Build GET /scores over shared state holding a few (name, score) pairs. ?sort=score returns them highest-first as Json; ?sort=name returns alphabetical; no parameter returns insertion order. The state's order must be identical after every request — sorting is a view, not a mutation.

## Starter

```rust
#[derive(Clone, serde::Serialize)]
struct Score { name: String, points: u32 }
#[derive(serde::Deserialize)]
struct SortParam { sort: Option<String> }
// TODO: clone from state, match on sort, order the clone
```

## Hints

- Clone the Vec out of the state first; sort_by and sort_by_key then work on your copy.
- For descending score, compare b.points to a.points (swap the operands).
- An unknown sort value: fall back to insertion order and note the choice in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


