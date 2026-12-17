
# 072 — Decode Errors: The Type Was a Lie

## Concept

Reading a column into the wrong Rust type (or NULL into non-Option) fails at decode time with a ColumnDecode error.

## Task

Provoke two decode failures on purpose: select a nullable column into a String field, and a text column into an i64. Print each error with {:?} and write down which check (nullability vs type) fired in each case.

## Starter

```rust
// Row A: subtitle is NULL, struct wants String
// Row B: title is text, struct wants i64
// TODO: fetch both, capture both errors verbatim
```

## Hints

- With FromRow these surface when fetch executes, not at compile time — the runtime query trade-off again.
- Option<T> fixes the first; an honest field type (or a CAST in SQL) fixes the second.
- try_get on an untyped row gives the same errors one column at a time, useful for isolating the culprit.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


