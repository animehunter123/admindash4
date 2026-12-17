
# 013 — Success, Failure, No Shrugging

## Concept

A reusable generic Result<T, E> discriminated union.

## Task

Define Result<T, E> as ok/err variants and write parsePageSize(input: string): Result<number, string> for a settings form, then consume it with a check that forces you to handle the failure case.

## Starter

```typescript
type Result<T, E> = // TODO: { ok: true; value: T } | { ok: false; error: E }
// TODO: parsePageSize(input: string)
```

## Hints

- The boolean literal ok field is what discriminates the union.
- Return the err variant for NaN instead of throwing.
- After checking .ok, TypeScript narrows to exactly one variant.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


