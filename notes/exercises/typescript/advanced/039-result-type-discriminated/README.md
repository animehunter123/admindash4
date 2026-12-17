
# 039 — Result<T, E>: Errors as Values

## Concept

A discriminated Result union ({ ok: true, value } | { ok: false, error }) makes failure a type-checked branch instead of a thrown surprise.

## Task

Define Result<T, E>, write parseNodeJson(text: string): Result<Node, string> using try/catch internally, and a caller that handles both branches with narrowing — no throws escaping.

## Starter

```typescript
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
function parseNodeJson(text: string): Result<Node, string> { /* TODO */ }
```

## Hints

- JSON.parse returns any — validate the shape before claiming it is a Node.
- if (r.ok) narrows to the value branch automatically via the discriminant.
- Map a second Result with a mapResult helper as a stretch goal.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


