
# 067 — Different Shapes per Status

## Concept

Pairing status checks with per-status guards reconstructs a discriminated ApiResponse union from a raw fetch Response.

## Task

Write readApiResponse(res: Response): Promise<ApiResponse> that branches on res.status, applies the matching guard to the JSON body for 200/404/422, and throws on any unexpected status — no unchecked casts.

## Starter

```typescript
async function readApiResponse(res: Response): Promise<ApiResponse> {
  const body: unknown = await res.json();
  // TODO: switch (res.status) + guard per branch
}
```

## Hints

- Build small guards for each payload shape and reuse them per branch.
- An unexpected status is a protocol bug — throwing beats inventing a shape.
- The return union from exercise 40 is the target type; keep them in one file.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


