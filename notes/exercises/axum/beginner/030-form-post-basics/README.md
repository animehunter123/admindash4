
# 030 — The Form Signs Back

## Concept

The Form<T> extractor parses an application/x-www-form-urlencoded request body into a Deserialize struct.

## Task

Serve a signup page at GET /signup containing an HTML form (name and quest fields) that POSTs to /signup, and a POST handler taking Form<Signup> that replies "Welcome, <name>, seeker of <quest>!". The form and its handler are a matched pair — build both.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Signup { name: String, quest: String }

async fn do_signup(axum::Form(form): axum::Form<Signup>) -> String { todo!() }
// TODO: GET handler serving the <form method="post"> HTML
```

## Hints

- Form field names in HTML (name="quest") must match the struct fields.
- A browser form POST is url-encoded by default — exactly what Form expects.
- Test the POST with curl -d "name=Ana&quest=grail" as well as the browser.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


