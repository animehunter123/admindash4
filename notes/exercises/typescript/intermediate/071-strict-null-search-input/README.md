
# 071 — The Input That Might Not Exist

## Concept

Strict null checks: narrowing HTMLElement | null from getElementById.

## Task

Write focusSearch() that gets the search box by id, returns false if absent, and otherwise focuses and selects it — under strictNullChecks the null case is a door you must open before walking through.

## Starter

```typescript
// TODO: focusSearch(): boolean
// const el = document.getElementById('search') — type is HTMLElement | null
```

## Hints

- An early return on null narrows the rest of the function — control-flow analysis at work.
- After narrowing to HTMLElement, you still need HTMLInputElement for .select() — one more step.
- A non-null assertion would compile too; write the honest version first, then compare.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


