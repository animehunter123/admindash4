
# 088 — Leave a Crumb Behind

## Concept

A Set-Cookie response header asks the browser to store a cookie; handlers add it like any other response header.

## Task

Build GET /set-flavour/{value} that returns "flavour saved" plus a Set-Cookie header storing flavour=<value> with Path=/ and Max-Age=3600. Then visit /crumbs (from the previous exercise, rebuilt here if needed) in the same browser session and watch the cookie make the round trip.

## Starter

```rust
async fn set_flavour(
    axum::extract::Path(v): axum::extract::Path<String>,
) -> impl axum::response::IntoResponse {
    // TODO: ([(SET_COOKIE, ...)], "flavour saved")
    todo!()
}
```

## Hints

- The header value format is one string: "flavour=ginger; Path=/; Max-Age=3600".
- axum::http::header::SET_COOKIE is the constant for the header name.
- curl needs -c/-b cookie-jar flags to play browser; a real browser shows the loop most clearly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


