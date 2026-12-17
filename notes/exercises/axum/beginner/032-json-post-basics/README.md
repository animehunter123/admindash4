
# 032 — JSON In, JSON Out

## Concept

Json<T> as a handler parameter deserializes the request's JSON body into a Deserialize struct; it must be the last extractor in the parameter list.

## Task

Build POST /api/haiku-check accepting JSON like {"title": "...", "lines": 3} into a struct, replying with Json of a response struct {"verdict": "..."} saying whether lines == 5 makes it haiku-shaped (verdict text is yours). Test with curl -H 'content-type: application/json' -d '...'.

## Starter

```rust
#[derive(serde::Deserialize)]
struct HaikuIn { title: String, lines: u32 }
#[derive(serde::Serialize)]
struct Verdict { verdict: String }

async fn check(axum::Json(input): axum::Json<HaikuIn>) -> axum::Json<Verdict> { todo!() }
```

## Hints

- Body-consuming extractors (Json, Form) go last and there can be only one.
- Forget the content-type header and you get a 415 — curl will teach you faster than docs.
- Malformed JSON yields a 400 rejection with Axum's message in the body.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


