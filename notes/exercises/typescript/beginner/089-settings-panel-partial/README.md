
# 089 — Mini-Project: Settings Panel

## Concept

Partial updates and a typed settings interface model a preferences panel.

## Task

A settings panel edits a Settings object (theme literal union, font size, notifications boolean). Write an applySettings function taking the current settings and a Partial patch, returning the merged result, and apply two different patches.

## Starter

```typescript
// TODO: define Settings and applySettings
let current;
let next;
```

## Hints

- Reuse the Partial merge pattern from the packing-list exercise.
- The theme field should be a literal union, not a free string.
- Spreading preserves unpatched fields exactly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


