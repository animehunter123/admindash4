
# 054 — Plus One, Maybe

## Concept

Matching on Option transforms Some contents while None passes through.

## Task

Write plus_one that takes Option<i32> and returns Some with the value increased by one, or None unchanged. Show it working on both a number and an absence.

## Starter

```rust
fn plus_one(x: Option<i32>) -> Option<i32> {
    // TODO: match on x
}
fn main() {
    // TODO: print plus_one(Some(5)) and plus_one(None)
}
```

## Hints

- The Some arm pattern binds the inner value: Some(i).
- Rebuild with Some(i + 1) rather than mutating.
- Two arms cover Option completely — no wildcard needed.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


