
# 079 — Teaching TypeScript About htmx

## Concept

Module/global augmentation can add htmx's global and its custom event details to the type environment of a project that loads htmx via a script tag.

## Task

Write an htmx.d.ts declaring a global htmx object with process(el) and ajax methods (typed signatures of your design), plus a HtmxAfterSwapEvent detail type, and use both from a module without importing anything.

## Starter

```typescript
// htmx.d.ts
declare global {
  const htmx: { /* TODO: process(el: Element): void; ajax(...): Promise<void> */ };
}
export {};
```

## Hints

- A const declaration inside declare global models a script-tag global.
- Keep signatures honest but small; you are modeling, not re-typing all of htmx.
- Pair it with exercise 77's Window merging in a comment: when is each appropriate?

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


