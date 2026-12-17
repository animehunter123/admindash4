
# 087 — Crumb Trail

## Concept

Cookies arrive in the Cookie request header as name=value pairs separated by semicolons; reading them manually is parsing that header.

## Task

Build GET /crumbs that reads the Cookie header, finds a cookie named "flavour", and returns "Your flavour cookie says: <value>" or "No flavour cookie — the jar is empty." Test with curl -H 'Cookie: flavour=ginger; theme=dark' and confirm your parser picks the right pair out of the line-up.

## Starter

```rust
async fn crumbs(headers: axum::http::HeaderMap) -> String {
    // TODO: get "cookie", split on ';', find the flavour pair
    todo!()
}
```

## Hints

- Split the header value on ';', trim each part, then splitn(2, '=') on the pair you want.
- Header values need to_str() before string surgery.
- tower-cookies exists for real apps; hand-parsing once teaches what it does for you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


