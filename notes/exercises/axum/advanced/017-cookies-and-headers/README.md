
# Axum 017 - Reading Headers & Setting Cookies

> Track: Axum · Exercise 17 of 25 · Hints only - no solutions.

## Concept

Handlers read request headers via a HeaderMap parameter and set cookies by emitting Set-Cookie headers. Sessions in admindash4 ride on exactly this mechanism.

## Task

Write a login-ish handler: POST /login (Form with a name) returns a response with Set-Cookie: user=<name>; Path=/; HttpOnly, and GET /me reads the Cookie header and greets the user or says 'anonymous'.

## Starter snippet

```rust
// TODO: login sets cookie, me reads HeaderMap
```

## Hints

- A handler can take HeaderMap as an extractor argument.
- Cookie parsing can be manual string splitting for this exercise - note a crate would do it in production.

## Check yourself

curl with -c/-b cookie jar shows the greeting with the name.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


