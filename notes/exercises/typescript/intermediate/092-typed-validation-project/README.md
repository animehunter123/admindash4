
# 092 — Mini-Project: Validators That Narrow

## Concept

Mini-project combining type guards into a validation pipeline returning Result.

## Task

Build validateNode(x: unknown): Result<Node, string[]> collecting every problem (missing title, bad url, tags not strings) instead of failing on the first, using small guards per field — a bouncer who hands you the full list of dress-code violations.

## Starter

```typescript
type Node = { title: string; url: string; tags: string[] };
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };
// TODO: validateNode(x: unknown): Result<Node, string[]>
```

## Hints

- Accumulate messages in a string[]; only build the Node when it stays empty.
- Per-field helper guards keep each check testable and the main function readable.
- Reuse the unknown-JSON guard habits: object check first, fields second.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


