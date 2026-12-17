
# 046 — Narrowing With in

## Concept

The in operator narrows a union by checking whether a property exists.

## Task

A pet is either a Dog with a bark method or a Fish with a swim method. Write a function accepting the union that uses the in operator to call the right method.

## Starter

```typescript
interface Dog { bark(): void; }
interface Fish { swim(): void; }
// TODO: write makeItMove(pet: Dog | Fish) using 'in'
```

## Hints

- 'bark' in pet is true only for one union member.
- Inside the true branch, the pet is narrowed to the type that has that property.
- No type assertion is needed when in does the narrowing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


