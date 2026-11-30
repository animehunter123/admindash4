# Exercise 83 — Testing handlers without a server (solution)

**Track A · 83**

## How it works

Handlers are plain async functions, so a test can call one directly with hand-built extractors — `Path("Lock".into())` constructs the extractor without any HTTP. `#[tokio::test]` runs the test inside a runtime, which async code needs. For handlers that need `State` or a full router, `tower::ServiceExt::oneshot` sends a synthetic `Request` through the router and returns the response — the same test, one level up.

## Run it

```bash
cargo test
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
