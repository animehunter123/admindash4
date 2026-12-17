
# 035 — Macro or Derive: Pick Your Fighter

## Concept

query_as! checks fields at compile time; query_as + FromRow defers checks to runtime but allows dynamic SQL.

## Task

Take one working bookmark listing and implement it both ways in the same file: macro version and FromRow version. Then rename a column in the schema and rebuild — write down which version the compiler caught and which one only failed when run.

## Starter

```rust
// Version A: query_as!(Bookmark, "...")
// Version B: query_as::<_, Bookmark>("...") with #[derive(FromRow)]
// TODO: both, then break the schema and observe
```

## Hints

- You will need two struct definitions (or one struct used by both, if the macro accepts it).
- The runtime version's failure surfaces as a decode error mentioning the missing column.
- Neither is 'better' — the exercise is naming the trade-off precisely.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


