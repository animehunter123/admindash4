
# 079 — Testing the Database Says No

## Concept

Repository tests should assert on mapped error kinds, not just happy paths, to lock in constraint behavior.

## Task

Write tests that prove the rules: duplicate tag name -> Conflict, bookmark in a missing tree -> InvalidTree, missing bookmark -> NotFound. Each test attempts the forbidden act and matches the exact AppError variant it expects.

## Starter

```rust
#[tokio::test]
async fn duplicate_tag_is_conflict() {
    // TODO: arrange pool, create tag, create it again, assert variant
}
```

## Hints

- assert!(matches!(err, AppError::Conflict)) is the assertion shape you want.
- These tests protect the error-mapping layer — if someone deletes a mapping, a test turns red.
- Use your fixture/builder helpers so each test is three lines of story, not thirty of setup.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


