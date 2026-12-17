
# 032 — Generic Jar

## Concept

A generic function uses a type parameter so it works with any type while preserving it.

## Task

A jar holds exactly one thing and gives back exactly that thing. Write a generic identity-style function firstItem that takes a value of type T and returns T, then call it with a string and with a number.

## Starter

```typescript
// TODO: make this function generic
function firstItem(value) {
  return value;
}
let a = firstItem('marbles');
let b = firstItem(7);
```

## Hints

- The type parameter is declared in angle brackets after the function name.
- Use T for both the parameter type and the return type.
- Callers can let inference fill T in from the argument.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


