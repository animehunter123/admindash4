
# 062 — Every Request Gets a Name Tag

## Concept

Middleware can generate a value, insert it into request extensions, and also stamp it on the outgoing response.

## Task

Write from_fn middleware that makes a RequestId from an atomic counter (req-1, req-2, ...), inserts it as an extension, runs next, and sets an x-request-id response header from the same value.

## Starter

```rust
static COUNTER: AtomicU64 = AtomicU64::new(1);
async fn tag(mut req: Request, next: Next) -> Response { todo!() }
```

## Hints

- fetch_add gives each request a unique number without a Mutex.
- Clone the id string before next.run consumes the request.
- Two sequential oneshot calls should show req-1 then req-2.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


