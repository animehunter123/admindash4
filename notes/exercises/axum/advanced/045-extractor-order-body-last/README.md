
# 045 — Last One In Eats the Body

## Concept

Only one extractor may consume the request body, and it must be the last parameter; other extractors read parts only.

## Task

Write a handler taking State, Path, headers, and a Json body in a legal order, then deliberately write the illegal version in a comment explaining the compile error you got when you tried Json first.

## Starter

```rust
// Legal order: parts first, body last.
async fn handler(State(s): State<AppState>, Path(id): Path<u64>, body: Json<Payload>) { todo!() }
```

## Hints

- Json, Form, Bytes and String are body consumers; Path/Query/State are not.
- The compiler error mentions FromRequest vs FromRequestParts — read it fully.
- Your comment explaining the error is part of the deliverable, not decoration.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


