
# 051 — Assert First, Ask Never

## Concept

Assertion functions with asserts signatures.

## Task

Write assertDefined<T>(value: T | undefined, label: string): asserts value is T for config lookups, call it on a possibly-undefined search input, and show the code after the call treats the value as defined without any if.

## Starter

```typescript
// TODO: assertDefined(value, label): asserts value is T — throw if undefined
const maybeQ: string | undefined = undefined;
// call it, then use maybeQ as a string
```

## Hints

- The return type uses the asserts keyword, not a normal annotation.
- The function must throw on the bad path — an assertion that returns normally on failure lies.
- After the call, hover the variable: undefined should be gone from its type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


