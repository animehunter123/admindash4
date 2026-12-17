
# 074 — The Suggestion Box

## Concept

A complete form round-trip pairs a GET page containing the form with a POST handler rendering the submitted values into a fresh HTML page.

## Task

Build a suggestion box: GET /suggest serves a form (a suggestion text field and a name field), POST /suggest renders an HTML thank-you page quoting both values back. It stores nothing — each suggestion evaporates on delivery, which the suggestion box's lawyers consider a feature.

## Starter

```rust
#[derive(serde::Deserialize)]
struct Suggestion { name: String, text: String }

async fn suggest_page() -> axum::response::Html<&'static str> { todo!() }
async fn suggest_post(axum::Form(s): axum::Form<Suggestion>) -> axum::response::Html<String> { todo!() }
```

## Hints

- The POST handler returns Html<String> because the page is built from runtime values.
- Quote the submitted text inside the page with format! — the user should see their own words.
- Both handlers share the /suggest path with different methods.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


