
# 029 — The Wildcard Net

## Concept

A {*rest} wildcard segment captures the remainder of a path, slashes included, as one String.

## Task

Serve a fake file browser: GET /files/{*rest} echoes the full captured tail, so /files/a/b/c.txt reports a/b/c.txt instead of just the last segment.

## Starter

```rust
async fn serve(Path(rest): Path<String>) -> String { todo!() }
// TODO: route "/files/{*rest}"
```

## Hints

- The wildcard syntax is {*name} and it must be the final segment.
- Compare it mentally with {name}, which stops at the next slash.
- An empty tail may need its own route; note what /files alone does.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


