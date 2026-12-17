
# 086 — Cookies in the Test Kitchen

## Concept

Tests can read Set-Cookie from a login response and replay it as a Cookie header, exercising a whole session flow without a browser.

## Task

Write one test that logs in via oneshot, captures the session cookie from the response headers, calls /me with it for a 200 greeting, and calls /me without it expecting 401.

## Starter

```rust
#[tokio::test]
async fn session_roundtrip() {
    // TODO: login -> headers().get(SET_COOKIE) -> reuse as COOKIE
}
```

## Hints

- The Set-Cookie value includes attributes; a Cookie header wants just name=value (though replaying all usually works).
- Keep the cookie in a String variable between the three requests.
- This single test guards login, session storage and the guard at once.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


