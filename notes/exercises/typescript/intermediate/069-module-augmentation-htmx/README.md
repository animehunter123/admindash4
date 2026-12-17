
# 069 — Teaching an Old Library New Props

## Concept

Module augmentation via declare module extending a library's types.

## Task

Pretend a tiny htmx-like library exports interface HtmxConfig with two fields; write a declare module augmentation adding an ad4DefaultSwap field, then set it in config code — redecorating a library you do not own, politely, from outside.

## Starter

```typescript
// lib.d.ts (given): declare module 'mini-htmx' { interface HtmxConfig { swap: string } }
// TODO: your augmentation file adding ad4DefaultSwap?: string
```

## Hints

- The augmentation file must import or export something to count as a module.
- Augmented interfaces merge with the original — same name, same module string.
- You can add optional fields freely; changing existing field types will fight the original.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


