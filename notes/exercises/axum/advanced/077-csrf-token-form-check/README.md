
# 077 — Prove the Form Came From Us

## Concept

A CSRF token ties a form submission to a page you rendered: embed a per-session token in a hidden field and compare it on POST.

## Task

Render a delete form containing a hidden csrf field derived from the session token, and make the POST handler reject with 403 when the submitted token does not match the expected one.

## Starter

```rust
#[derive(Deserialize)]
struct DeleteForm { csrf: String /* TODO */ }
async fn delete_post(headers: HeaderMap, Form(f): Form<DeleteForm>) -> impl IntoResponse { todo!() }
```

## Hints

- Deriving the token from the session id (e.g. a simple hash) avoids extra storage.
- Derive expectations from the cookie, not from another form field.
- Test three cases: matching token, wrong token, missing cookie.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


