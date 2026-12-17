
# 026 — Whose this Is It Anyway?

## Concept

The ThisParameterType<F> utility type extracting an explicit this type.

## Task

A standalone function renderBadge(this: HTMLElement, label: string) borrows an element as this; use ThisParameterType to type a binder that supplies the right element type, so binding it to a div works and binding it to a string is nonsense the compiler rejects.

## Starter

```typescript
declare function renderBadge(this: HTMLElement, label: string): void;
// TODO: BadgeThis via ThisParameterType<typeof renderBadge>
```

## Hints

- The this parameter is declared first but is not a real argument at call sites.
- ThisParameterType extracts exactly that declared this type.
- Pair it mentally with OmitThisParameter, its sibling utility.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


