
# 035 — Two Names in One Path

## Concept

Path<(A, B)> extracts several dynamic segments positionally as a tuple in declaration order.

## Task

Build GET /users/{user}/boards/{board} that extracts Path<(String, u64)> and replies naming both, then test that swapping the values in the URL swaps them in the reply.

## Starter

```rust
async fn show(Path((user, board)): Path<(String, u64)>) -> String { todo!() }
// TODO: route with two {segments}
```

## Hints

- Tuple order follows the order segments appear in the path string.
- A non-numeric board segment should produce a rejection, not a panic.
- Destructure inside the pattern, not with .0/.1, to keep it readable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


