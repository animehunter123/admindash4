
# 048 — Guards That Team Up

## Concept

Small guards compose: and(a, b) and or(a, b) combinators build complex checks while preserving narrowing information where possible.

## Task

Write isRecord and hasStringField(key) guards, combine them into isNodeLike without writing one monolith, and document in a comment where composed guards lose precision versus a single hand-written guard.

## Starter

```typescript
function isRecord(x: unknown): x is Record<string, unknown> { /* TODO */ }
function hasStringField<K extends string>(key: K) { /* TODO: return a guard */ }
```

## Hints

- hasStringField returning a predicate means it is a guard factory, not a guard.
- A generic combinator and<T, U> needs overloads or inference gymnastics — a pragmatic typed version is fine.
- The composed version checks fields one at a time; note what the compiler cannot infer from that.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


