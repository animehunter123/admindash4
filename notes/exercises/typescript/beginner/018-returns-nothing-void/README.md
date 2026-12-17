
# 018 — Returns Nothing: void

## Concept

The void return type for functions that perform an action but return no value.

## Task

A lighthouse logger writes a message to the console and returns nothing on purpose. Annotate its return type as void, and confirm the compiler objects if you try to use its result as a value.

## Starter

```typescript
// TODO: annotate the return type
function logSignal(message: string) {
  console.log('[signal] ' + message);
}
logSignal('fog approaching');
```

## Hints

- void goes in the same position as any other return type.
- A void function may still use a bare return to exit early.
- Assigning a void result to a variable is the mistake to test.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


