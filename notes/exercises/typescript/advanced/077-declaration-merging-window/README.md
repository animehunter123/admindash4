
# 077 — Merging Into Window, Politely

## Concept

Interface declaration merging lets a .d.ts augment Window with your app's globals (feature flags, injected config) in a typed way.

## Task

Write a globals.d.ts declaring interface Window { appConfig: { apiBase: string; debug: boolean } }, set window.appConfig in one module, read it typed in another, and note why the declaration must live in a module with declare global.

## Starter

```typescript
// globals.d.ts
declare global {
  interface Window { /* TODO: appConfig */ }
}
export {};
```

## Hints

- A .d.ts that is a module needs declare global to reach the global scope.
- export {} at the bottom is what makes the file a module at all.
- Reading window.appConfig elsewhere needs no import — that is the point and the danger.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


