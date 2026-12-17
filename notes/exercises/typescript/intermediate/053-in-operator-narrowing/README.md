
# 053 — The in Crowd

## Concept

Narrowing with the in operator on union types lacking a discriminant.

## Task

Given Cat { meow() } and Dog { bark() } with no tag field, write makeNoise(pet) using 'meow' in pet to narrow — the union has no name tag, so membership is the only clue at the scene.

## Starter

```typescript
type Cat = { meow(): void }; type Dog = { bark(): void };
// TODO: makeNoise(pet: Cat | Dog) using the in operator
```

## Hints

- The in operator narrows unions by property presence.
- Quoted property name on the left: 'meow' in pet.
- This works when variants have unique methods or fields, tag or no tag.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


