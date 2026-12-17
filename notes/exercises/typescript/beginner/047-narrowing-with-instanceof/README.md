
# 047 — Narrowing With instanceof

## Concept

instanceof narrows a union of class instances to a specific class.

## Task

A delivery function receives either a Date or a string representing one. Use instanceof to format a Date directly and parse the string case first, returning an ISO string either way.

## Starter

```typescript
function toIso(when: Date | string): string {
  // TODO: narrow with instanceof
  return '';
}
toIso(new Date());
toIso('2026-01-15');
```

## Hints

- instanceof works with classes, not plain interfaces.
- In the false branch the value is narrowed to the remaining member.
- new Date(value) handles the string branch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


