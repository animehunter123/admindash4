
# 054 — The ? Assembly Line

## Concept

From impls for io::Error and serde_json::Error let ? convert foreign errors into AppError automatically inside handlers.

## Task

Add From<std::io::Error> and From<serde_json::Error> to AppError, then write a handler that reads and parses a JSON file with two bare ? operators and no manual mapping.

## Starter

```rust
impl From<std::io::Error> for AppError { fn from(e: std::io::Error) -> Self { todo!() } }
// TODO: From<serde_json::Error>, then a handler with two ?
```

## Hints

- Decide which variant each foreign error becomes before writing the impls.
- A missing file and a malformed file should probably map differently — io ErrorKind helps.
- Test against a temp file you create in the test itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


