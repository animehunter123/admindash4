
# 056 — thiserror Thinking, By Hand

## Concept

Error::source() chains causes (io error inside parse error inside load error), and #[from]-style From impls let ? convert automatically — thiserror just derives what you can write manually.

## Task

Extend StoreError with From<std::io::Error> and From<serde_json::Error> impls so ? works seamlessly in a load function, implement source() to return the wrapped cause, and print the full cause chain by walking source() in a loop like a real crash report.

## Starter

```rust
// Reuse StoreError from the previous exercise.
// TODO: impl From<io::Error> for StoreError
// TODO: impl Error::source() and fn print_chain(e: &dyn Error)
```

## Hints

- ? converts the error via From automatically when the return type's error has the impl.
- source() returns Option<&(dyn Error + 'static)> pointing at the inner error.
- thiserror's #[from] and #[error(transparent)] generate exactly this boilerplate — now you know what it writes.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


