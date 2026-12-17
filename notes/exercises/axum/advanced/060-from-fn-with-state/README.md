
# 060 — Middleware That Knows the Config

## Concept

middleware::from_fn_with_state gives a middleware function access to application state, unlike plain from_fn.

## Task

Write middleware that reads an API token from state and rejects requests whose x-api-key header differs, returning 401, and apply it to a /api sub-router only.

## Starter

```rust
async fn require_key(State(expected): State<String>, req: Request, next: Next) -> Response { todo!() }
// TODO: from_fn_with_state(expected_token, require_key)
```

## Hints

- The State extractor works in middleware fns when using the _with_state variant.
- Compare headers as strings; a missing header is also a rejection.
- Apply the layer to the sub-router so public routes stay open.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


