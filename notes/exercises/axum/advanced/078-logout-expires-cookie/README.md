
# 078 — Leaving? Clear Your Cookie

## Concept

Logout must do both halves: delete the server-side session and instruct the browser to drop the cookie via Max-Age=0.

## Task

Build POST /logout that removes the caller's token from the session map and returns a redirect home with a Set-Cookie expiring the session cookie immediately, tested both server- and header-side.

## Starter

```rust
async fn logout(headers: HeaderMap, State(s): State<Sessions>) -> impl IntoResponse { todo!() }
// TODO: remove token, expired Set-Cookie, Redirect::to("/")
```

## Hints

- An empty value plus Max-Age=0 is the standard expiry incantation.
- Extract the token from the Cookie header with a shared helper.
- After logout, /me with the old cookie must be 401 — that is the real test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


