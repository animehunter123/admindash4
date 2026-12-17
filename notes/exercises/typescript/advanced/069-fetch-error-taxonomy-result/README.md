
# 069 — Four Ways fetch Can Ruin Your Day

## Concept

Network failure, HTTP error status, invalid JSON and failed validation are four distinct failure classes deserving a typed taxonomy instead of one catch-all Error.

## Task

Define FetchError as a discriminated union (network | http | parse | validation) and write safeFetch<T> returning Result<T, FetchError> that never throws, classifying each failure precisely.

## Starter

```typescript
type FetchError =
  | { kind: 'network'; cause: unknown }
  | { kind: 'http'; status: number }
  | { kind: 'parse' }
  | { kind: 'validation' };
// TODO: safeFetch returning Result<T, FetchError>
```

## Hints

- Each failure arises at a different await point — structure the try blocks accordingly.
- res.ok separates http errors before any body parsing happens.
- Callers now switch on kind exhaustively; add assertNever in your demo caller.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


