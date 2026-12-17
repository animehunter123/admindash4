
# 039 — Type the Form

## Concept

Typing form field values collected from input elements.

## Task

A signup form has a name input and an age input. Write a function that reads both elements as input elements, builds a typed Signup object, and converts the age string to a number safely.

## Starter

```typescript
interface Signup { name: string; age: number; }
// TODO: read #name and #age, build a Signup
function collectSignup(): Signup { return { name: '', age: 0 }; }
```

## Hints

- Input values are always strings, even from number inputs.
- Number() converts, but check the result is not NaN before trusting it.
- The returned object must match the Signup interface exactly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


