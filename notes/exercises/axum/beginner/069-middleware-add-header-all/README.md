
# 069 — A Stamp on Every Letter

## Concept

A single layer can guarantee a header on every response, including errors and fallbacks, because middleware wraps the whole router.

## Task

Write middleware adding x-powered-by: axum-and-snacks to every response your app produces. Verify it appears on a normal route, on a handler that returns 404 deliberately, and on the fallback page — if the fallback misses the stamp, your layer is scoped too narrowly; fix the placement and note why.

## Starter

```rust
async fn powered(req: axum::extract::Request, next: axum::middleware::Next) -> axum::response::Response {
    // TODO: run next, then insert the header unconditionally
    todo!()
}
```

## Hints

- Layer order matters: the layer must wrap the fallback too, which means applying it to the outermost router last.
- Insert after run() regardless of status — no if on the status code.
- curl -i on three different outcomes is your test suite here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


