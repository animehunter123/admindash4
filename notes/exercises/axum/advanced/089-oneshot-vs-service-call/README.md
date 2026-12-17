
# 089 — Oneshot and Its Cousin

## Concept

tower::ServiceExt::oneshot consumes the router clone per call; Service::call with ready-ness is the lower-level alternative used for repeated calls on one instance.

## Task

Write a test that sends three requests through one router value using oneshot on clones, then a second test using a Mutex-wrapped service call pattern, and comment on when the second is worth its extra ceremony.

## Starter

```rust
#[tokio::test]
async fn three_requests_one_app() {
    let app = app(test_state());
    // TODO: app.clone().oneshot(...) three times
}
```

## Hints

- oneshot takes self by value — that is why the clone appears.
- For call(), the ServiceExt ready step (poll_ready) hides inside oneshot for you.
- State shared across the three calls is what makes the test meaningful.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


