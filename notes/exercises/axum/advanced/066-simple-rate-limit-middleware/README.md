
# 066 — Easy There, Speedy

## Concept

A naive rate limiter is middleware plus shared state: count requests per key in state and reject past a limit with 429.

## Task

Write middleware backed by Arc<Mutex<HashMap<String, u32>>> counting requests per path, rejecting the 6th request to the same path with 429 Too Many Requests, resetting never (note that flaw in a comment).

## Starter

```rust
type Hits = Arc<Mutex<HashMap<String, u32>>>;
async fn rate_limit(State(hits): State<Hits>, req: Request, next: Next) -> Response { todo!() }
```

## Hints

- from_fn_with_state is how this middleware reaches the counter map.
- Keep the lock scope tiny: increment, decide, drop the guard, then run next.
- Test by firing 6 oneshot requests and asserting the last status.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


