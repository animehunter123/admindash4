
# 019 — Never Say Never

## Concept

The never type for functions that always throw or never finish.

## Task

An alarm function exists only to throw an error with a message. Annotate its return type so callers understand it never returns normally, and call it inside a scenario guarded so your program survives the demo.

## Starter

```typescript
// TODO: annotate the return type
function raiseAlarm(message: string) {
  throw new Error(message);
}
```

## Hints

- A function that always throws has no reachable end point.
- never is assignable to everything, because it never actually produces a value.
- Compare with void: void returns nothing, never returns at all.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


