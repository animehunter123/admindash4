
# 086 — The Password Is 'Pasta'

## Concept

A form POST handler can compare submitted credentials against hard-coded values and branch between success and 401 responses — authentication's shape without its storage.

## Task

Build GET /login serving a username/password form and POST /login checking them against one hard-coded account (you pick the credentials; the sillier the password, the better the demo). Correct: 200 "welcome back". Wrong: 401 with the form page again plus the words "try again". No sessions, no cookies — just the branch, honestly labeled.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Login { username: String, password: String }

async fn login_post(axum::Form(f): axum::Form<Login>) -> impl axum::response::IntoResponse { todo!() }
```

## Hints

- An HTML password input is <input type="password" name="password"> — the name attribute feeds the struct field.
- Returning the form HTML in the 401 branch means that branch's type is Html<String> — unify with into_response().
- Hard-coded credentials are for learning the flow; a comment saying 'never in production' is mandatory garnish.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


