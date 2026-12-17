
# 064 — fetch, But It Must Prove Itself

## Concept

A generic fetch taking a guard (x: unknown) => x is T turns untyped JSON into Promise<T> with the validation built into the call.

## Task

Write fetchValidated<T>(url: string, guard: (x: unknown) => x is T): Promise<T> that throws a named ValidationError on guard failure, and call it for a Node[] endpoint using your earlier isNodeArray.

## Starter

```typescript
class ValidationError extends Error {}
async function fetchValidated<T>(url: string, guard: (x: unknown) => x is T): Promise<T> { /* TODO */ }
```

## Hints

- res.json() returns Promise<any> — assign it to unknown immediately.
- Check res.ok first and throw with the status in the message.
- The guard parameter is what makes T inferable; without it T is unknowable.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


