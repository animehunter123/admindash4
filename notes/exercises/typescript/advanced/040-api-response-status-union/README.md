
# 040 — Narrowing by Status Code

## Concept

A union discriminated by a numeric status literal lets a client narrow payload shapes per response kind.

## Task

Define ApiResponse = { status: 200; data: Node[] } | { status: 404; message: string } | { status: 422; errors: string[] }, and write handleResponse that returns a display string per branch with an exhaustive default.

## Starter

```typescript
type ApiResponse =
  | { status: 200; data: Node[] }
  | { status: 404; message: string }
  | { status: 422; errors: string[] };
function handleResponse(r: ApiResponse): string { /* TODO */ }
```

## Hints

- Numeric literal types discriminate exactly like string literals.
- switch (r.status) narrows each case's payload fields.
- Reuse your assertNever in the default to lock in exhaustiveness.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


