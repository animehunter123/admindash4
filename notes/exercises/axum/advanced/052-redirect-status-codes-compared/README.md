
# 052 — Moved, Briefly or Forever

## Concept

Redirect::to sends 303 See Other, Redirect::temporary sends 307, and Redirect::permanent sends 308 — method preservation differs.

## Task

Build three tiny routes /go-303, /go-307 and /go-308 each redirecting to /target, and a test asserting each exact status code and Location header.

## Starter

```rust
async fn target() -> &'static str { "you made it" }
// TODO: three redirect handlers, three statuses
```

## Hints

- Redirect::to, ::temporary and ::permanent are the three constructors.
- 303 converts a POST follow-up to GET; 307/308 preserve the method.
- Assert the location header value, not only the status.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


