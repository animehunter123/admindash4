
# 002 — Let TypeScript Guess

## Concept

Type inference: TypeScript deduces a variable's type from its initial value.

## Task

A snack machine infers everything from the first item loaded. Declare three variables with initial values but no annotations, then hover or use the compiler to confirm each inferred type, and add a comment naming each one.

## Starter

```typescript
// TODO: note the inferred type of each variable in a comment
let snack = 'crisps';
let price = 1.5;
let inStock = true;
```

## Hints

- Inference happens at declaration when you provide an initial value.
- A variable with no initial value is a different, riskier story.
- Deliberately assign a wrong-typed value on a new line to see inference defend itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


