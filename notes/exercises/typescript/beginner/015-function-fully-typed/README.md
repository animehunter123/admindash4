
# 015 — Function, Fully Typed

## Concept

Annotating function parameters and the return type.

## Task

A baker's calculator multiplies a price by a quantity. Write a totalCost function with typed number parameters and a typed number return, then call it and store the result in a typed variable.

## Starter

```typescript
// TODO: add parameter and return types
function totalCost(price, quantity) {
  return price * quantity;
}
let bill = totalCost(3, 4);
```

## Hints

- Parameter types go in the parentheses; the return type goes after them.
- An unannotated parameter is an implicit any under strict settings.
- The declared return type is checked against every return statement.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


