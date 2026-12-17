
# 078 — Adopting an Untyped Library

## Concept

declare module 'name' in a .d.ts gives an untyped package a typed surface tailored to exactly the functions you use.

## Task

Imagine a tiny untyped 'tinybus' package with on/emit; write its declaration file with a generic emit/on pair (reusing an event-map shape), then use it from a .ts file with full type checking and one @ts-expect-error misuse.

## Starter

```typescript
// tinybus.d.ts
declare module 'tinybus' {
  // TODO: export function on<E extends string>(event: E, fn: (data: unknown) => void): void;
  // TODO: a typed-enough emit — refine beyond unknown if you can
}
```

## Hints

- Declarations describe, they do not implement — no function bodies allowed.
- Keep the declared surface minimal: only what your code calls.
- If node_modules lacks the package, a paths mapping or a stub js file satisfies the demo.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


