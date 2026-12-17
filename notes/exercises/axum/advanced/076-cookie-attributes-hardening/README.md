
# 076 — HttpOnly, SameSite, and Other Seatbelts

## Concept

Cookie attributes (HttpOnly, SameSite, Path, Max-Age, Secure) control where a cookie travels and who can read it.

## Task

Write a session_cookie(token) helper formatting a Set-Cookie value with HttpOnly, SameSite=Lax, Path=/ and Max-Age=3600, unit-test the exact string, and use it in the login handler.

## Starter

```rust
fn session_cookie(token: &str) -> String {
    format!("session={token}; /* TODO: attributes */")
}
```

## Hints

- Attributes are '; '-separated after the name=value pair.
- HttpOnly hides the cookie from JavaScript — say why sessions want that.
- A pure string helper is trivially testable without any HTTP at all.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


