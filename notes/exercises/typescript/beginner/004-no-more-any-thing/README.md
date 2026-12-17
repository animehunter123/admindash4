
# 004 — No More any-thing Goes

## Concept

Why the any type disables checking and why a specific type is safer.

## Task

A mystery box was declared as any and now accepts a string, a number, and a sandwich. Replace any with a sensible specific type for a box that should only ever hold a string label, and fix the assignments that no longer belong.

## Starter

```typescript
let mysteryBox: any = 'fragile';
mysteryBox = 99;
mysteryBox = true;
// TODO: give mysteryBox one honest type and tidy the assignments
```

## Hints

- any opts out of type checking entirely — that is the bug, not the feature.
- Decide what the box is really for before choosing its type.
- Only assignments matching the new type should survive.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


