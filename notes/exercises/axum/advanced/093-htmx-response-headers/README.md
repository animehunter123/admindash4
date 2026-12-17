
# 093 — Whispering Back to HTMX

## Concept

HX-Trigger, HX-Redirect and HX-Retarget response headers let a handler steer HTMX behavior after a swap.

## Task

Make POST /nodes save a node and answer with an HX-Trigger header naming a nodes-changed event plus the new row fragment, and a second handler that answers HX-Redirect to /login when the session is gone.

## Starter

```rust
async fn create() -> impl IntoResponse {
    // TODO: (headers with HX-Trigger, Html(row_fragment))
    todo!()
}
```

## Hints

- These headers are plain strings in a HeaderMap you attach to the response.
- HX-Redirect replaces the swap entirely with a client-side navigation.
- Assert header values in oneshot tests — HTMX itself is not under test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


