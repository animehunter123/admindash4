
# 036 — Temporary or Forever?

## Concept

Redirect::permanent sends 308 and Redirect::temporary sends 307; clients may cache permanent redirects and preserve the method on both.

## Task

Wire three redirects: GET /old-blog permanently redirects to /blog, GET /promo temporarily redirects to /deal-of-the-day, and GET /blog plus GET /deal-of-the-day return short texts. Curl -i each redirect and record the two status codes and Location headers in a comment explaining when you'd dare use the permanent one.

## Starter

```rust
use axum::response::Redirect;

async fn old_blog() -> Redirect { todo!() }
async fn promo() -> Redirect { todo!() }
```

## Hints

- Browsers remember 308s aggressively — a mistaken permanent redirect is a long-term relationship.
- 307/308 preserve the request method; the older 301/302 historically did not.
- Your redirect handlers never see a body; they only produce a Location.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


