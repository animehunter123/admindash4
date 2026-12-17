
# 074 — A Session in a Cookie Jar

## Concept

A handmade session is a random token in a cookie mapped server-side to a user id in state — no framework required.

## Task

Build POST /login that mints a token, stores token->username in a state HashMap, sets it as a session cookie, and GET /me that reads the cookie back and greets the user or returns 401.

## Starter

```rust
type Sessions = Arc<Mutex<HashMap<String, String>>>;
async fn login(State(s): State<Sessions>) -> impl IntoResponse { todo!() }
async fn me(headers: HeaderMap, State(s): State<Sessions>) { todo!() }
```

## Hints

- Parse the Cookie header by splitting on ';' and '=' — crude but instructive.
- Token uniqueness can come from a counter plus username for this exercise.
- Set-Cookie is just a response header with a formatted string here.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


