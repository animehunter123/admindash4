
# 058 — closest(), But It Returns the Right Type

## Concept

Element.closest returns Element | null regardless of selector; a generic helper constrained by the tag map restores precise types.

## Task

Write closestOf<K extends keyof HTMLElementTagNameMap>(el: Element, tag: K): HTMLElementTagNameMap[K] | null using closest plus a tagName check, and use it to find the enclosing <form> and <li> from a clicked button.

## Starter

```typescript
function closestOf<K extends keyof HTMLElementTagNameMap>(el: Element, tag: K): HTMLElementTagNameMap[K] | null {
  // TODO: el.closest(tag) then verify tagName matches
}
```

## Hints

- closest(tag) with a tag string returns a broad Element subtype; the runtime tagName check justifies the cast.
- tagName is uppercase for HTML elements — compare case-insensitively.
- This is the safe way to do event-delegation ancestor lookups.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


