
# 041 — Who Goes There, Browser?

## Concept

HeaderMap as a handler argument exposes raw request headers; typed header wrappers parse known headers into values.

## Task

Write GET /whoami that reads the user-agent header and returns it as JSON, answering "unknown" (still 200) when the header is absent, with tests for both cases.

## Starter

```rust
async fn whoami(headers: HeaderMap) -> Json<String> { todo!() }
// TODO: header name constant, to_str conversion
```

## Hints

- header::USER_AGENT is the typed name constant in http::header.
- Header values are bytes-ish: get() then to_str() can fail on non-ASCII.
- Decide deliberately between HeaderMap and Option<TypedHeader<...>> style.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


