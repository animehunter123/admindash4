
# 048 — Tell the Compiler: is

## Concept

A user-defined type guard is a function whose return type is a type predicate.

## Task

Write an isString guard that takes unknown and tells the compiler the value is a string when it returns true, then use it to safely uppercase an unknown value.

## Starter

```typescript
// TODO: give isString a type-predicate return type
function isString(value: unknown) {
  return typeof value === 'string';
}
let mystery: unknown = 'hello';
```

## Hints

- The predicate is written as parameterName is Type in the return position.
- The guard body must actually perform the check it claims.
- After an if with the guard, the guarded variable is narrowed inside the block.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


