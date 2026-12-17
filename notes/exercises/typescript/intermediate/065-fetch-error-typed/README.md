
# 065 — Errors With a Status Code

## Concept

Custom error classes and narrowing fetch failures by type.

## Task

Define class HttpError extends Error carrying a status number, throw it from fetchJson on !ok, and write a handler that narrows unknown errors to HttpError to show 'Server said 500' versus a generic failure message.

## Starter

```typescript
class HttpError extends Error { /* TODO: constructor(status: number, message: string) */ }
// TODO: handleError(e: unknown): string using instanceof
```

## Hints

- Set this.name and call super(message) so stack and message behave.
- instanceof works on your own classes exactly as on built-ins.
- Object.setPrototypeOf matters when targeting older ES versions — check your tsconfig target.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


