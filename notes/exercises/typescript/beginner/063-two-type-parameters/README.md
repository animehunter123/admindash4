
# 063 — Two Type Parameters

## Concept

Functions and types can declare more than one type parameter.

## Task

A pair links a key with a value of a different type. Write a generic makePair function with two type parameters returning a tuple of them, and create a string-number pair and a boolean-string pair.

## Starter

```typescript
// TODO: make makePair generic over two types
function makePair(key, value) {
  return [key, value];
}
let p1 = makePair('age', 36);
```

## Hints

- Type parameters are comma-separated inside the angle brackets.
- The return type is a tuple built from both parameters.
- Inference usually fills both parameters from the two arguments.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


