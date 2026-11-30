# Exercise 71 — Request headers: who is asking? (solution)

**Track A · 71**

## How it works

`HeaderMap` is an extractor: Axum fills it from the request's headers before your handler runs. Header names are case-insensitive, and `headers.get("user-agent")` returns `Option<&HeaderValue>` — absent headers are normal, so `.and_then(|v| v.to_str().ok())` turns a missing or non-UTF-8 header into a default instead of a panic. Headers are how auth tokens, content types, and caching instructions travel.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
