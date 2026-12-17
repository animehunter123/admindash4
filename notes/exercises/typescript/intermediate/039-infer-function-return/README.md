
# 039 — DIY ReturnType

## Concept

Using infer in a function-type pattern to extract a return type.

## Task

Write MyReturn<F> = F extends (...args: any[]) => infer R ? R : never, apply it to a buildIndex function, and check it agrees with the built-in ReturnType — apprenticeship by reimplementation.

## Starter

```typescript
declare function buildIndex(): { total: number; entries: string[] };
// TODO: MyReturn<F> and type Index = MyReturn<typeof buildIndex>
```

## Hints

- The pattern is a function type with any[] rest parameters.
- infer R sits exactly where the return type lives in the pattern.
- Feed it a non-function and confirm you get never, not an error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


