
# 033 — Routes You Can Only Spell Right

## Concept

Template literal types build string unions like `/nodes/${number}` so only well-shaped route strings type-check.

## Task

Define NodeRoute = `/nodes/${number}`, BoardRoute = `/boards/${string}` and a navigate(route: NodeRoute | BoardRoute) stub; show '/nodes/42' passing and '/nodes/abc' plus '/node/42' failing under @ts-expect-error.

## Starter

```typescript
type NodeRoute = `/nodes/${number}`;
declare function navigate(route: NodeRoute | `/boards/${string}`): void;
// TODO: passing and failing calls
```

## Hints

- ${number} in a template type accepts any numeric string, not a number value.
- Template literal types are still string subtypes — string concatenation widens and loses them.
- as const on built route strings helps preserve the literal shape.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


