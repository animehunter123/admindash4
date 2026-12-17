
# 020 — Name in the URL

## Concept

The Path<T> extractor pulls dynamic segments out of the URL pattern, where {name} in the route captures one segment.

## Task

Build GET /greet/{name} so /greet/ferris answers "Hello, ferris!" and /greet/anyone-else answers with their name instead. One handler, infinite guests — the URL is the guest list.

## Starter

```rust
use axum::extract::Path;

async fn greet(Path(name): Path<String>) -> String {
    // TODO: build the greeting from name
    todo!()
}
```

## Hints

- The route pattern uses braces: /greet/{name}.
- Destructure the extractor in the parameter: Path(name): Path<String>.
- Extraction failure (wrong type) is automatic; for String it cannot really fail.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


