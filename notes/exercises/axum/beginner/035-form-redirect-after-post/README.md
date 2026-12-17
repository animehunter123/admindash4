
# 035 — Post, Then Bounce

## Concept

Redirect::to returns a response that sends the browser to another URL; after a form POST it prevents duplicate submissions on refresh.

## Task

Build the classic pattern: GET /note shows a tiny form, POST /note accepts the form and responds with a redirect to /thanks, and GET /thanks says "Noted, with thanks." Follow it in a browser and refresh /thanks — notice nothing gets submitted twice, unlike your uncle's comments.

## Starter

```rust
use axum::response::Redirect;

async fn save_note(axum::Form(_f): axum::Form<NoteForm>) -> Redirect {
    // TODO: Redirect::to(...)
    todo!()
}
#[derive(serde::Deserialize)]
struct NoteForm { text: String }
```

## Hints

- Redirect::to uses a 303 See Other by default in Axum — the right code for post-then-GET.
- curl won't follow redirects unless you pass -L; watch the Location header with -i first.
- The POST handler stores nothing; the redirect itself is the behavior under study.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


