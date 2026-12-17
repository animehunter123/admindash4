
# 085 — Testing the Post-and-Redirect Waltz

## Concept

Oneshot tests can POST a urlencoded form body and assert the redirect status and Location header of the response.

## Task

Write oneshot tests for a POST /nodes form endpoint: build the request with the right content-type and body, assert 303 (or your chosen redirect status), the Location, and that a follow-up GET shows the new node.

## Starter

```rust
#[tokio::test]
async fn form_post_redirects_and_saves() {
    let app = app(test_state());
    // TODO: Request::builder().header(CONTENT_TYPE, "application/x-www-form-urlencoded")
}
```

## Hints

- The body string is title=Hello&url=https%3A%2F%2Fexample.com — encoding matters.
- Body::from(...) plus .body(...) on the request builder sends it.
- Two oneshot calls on clones of the same app share its state.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


