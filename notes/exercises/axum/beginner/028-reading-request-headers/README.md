
# 028 — Reading the Envelope

## Concept

The HeaderMap extractor gives a handler the request's headers; header names are looked up case-insensitively.

## Task

Build GET /who-sent-this that reads the User-Agent header and returns "Your browser says: <value>", or "Mysterious silent visitor" when the header is absent. Test with curl (which sends its own User-Agent) and with curl -H to override it.

## Starter

```rust
use axum::http::HeaderMap;

async fn who(headers: HeaderMap) -> String {
    // TODO: headers.get("user-agent"), handle both cases
    todo!()
}
```

## Hints

- HeaderMap::get returns Option<&HeaderValue>; convert with to_str() which can fail on weird bytes.
- Header values are not plain &str — that conversion step is the whole lesson.
- map/unwrap_or on the Option gives you the fallback sentence cleanly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


