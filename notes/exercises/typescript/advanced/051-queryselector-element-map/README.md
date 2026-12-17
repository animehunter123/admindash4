
# 051 — querySelector Knows Its Tags

## Concept

document.querySelector has overloads keyed by tag name via HTMLElementTagNameMap, and a generic form for custom selectors.

## Task

Grab an input, a button and a canvas by tag selector (no generic argument), one element by a class selector with the generic form, and write a mustQuery<T extends Element>(selector, ctor) helper that throws if the found element is not an instance of the given constructor.

## Starter

```typescript
const input = document.querySelector('input'); // what type?
// TODO: button, canvas, generic-form lookup, mustQuery helper
```

## Hints

- Tag selectors hit the tag-name map automatically — hover each result.
- A class selector cannot be inferred, hence querySelector<HTMLDivElement>('.x').
- instanceof inside mustQuery is the runtime half of its generic promise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


