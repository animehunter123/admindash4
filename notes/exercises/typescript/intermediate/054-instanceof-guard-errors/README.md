
# 054 — Catching Errors by Species

## Concept

Narrowing with instanceof for class-based unions.

## Task

Write describeError(e: unknown): string for a fetch catch block that distinguishes TypeError (network), RangeError, and everything else using instanceof, returning a friendly label per species.

## Starter

```typescript
// TODO: describeError(e: unknown): string
// TypeError -> 'network', RangeError -> 'range', else 'unknown'
```

## Hints

- catch variables are unknown under strict mode — narrowing is mandatory, not decorative.
- instanceof checks run in order; put specific classes before the fallback.
- Reading e.message before narrowing should fail — confirm it does.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


