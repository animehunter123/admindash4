
# 054 — dataset: Strings All the Way Down

## Concept

element.dataset is a DOMStringMap: every value is string | undefined, so numeric ids must be parsed and validated at the boundary.

## Task

Write readNodeId(el: HTMLElement): number that parses dataset.nodeId with a NaN guard, and writeNodeId(el, id) that sets it, then round-trip both through a created element in a small test script.

## Starter

```typescript
function readNodeId(el: HTMLElement): number {
  const raw = el.dataset.nodeId; // string | undefined
  // TODO: Number(...) + Number.isNaN guard
}
```

## Hints

- data-node-id in HTML is dataset.nodeId in JS — kebab becomes camelCase.
- Number('') is 0, so an empty-string check belongs in the guard too.
- dataset values are always strings; the write side must stringify numbers.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


