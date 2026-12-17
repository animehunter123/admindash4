
# 021 — Union Literals Fight Back

## Concept

A union of string literals as a lightweight alternative to an enum.

## Task

A traffic light needs only three states. Model its color as a union of the string literals 'red', 'amber', and 'green', then write a function accepting that type — and compare in a comment when you would pick this over an enum.

## Starter

```typescript
// TODO: declare the Colour type as a union of literals
type Colour = string;
function next(c: Colour): Colour { return c; }
```

## Hints

- Replace the broad string type with the three exact literals joined by pipes.
- String literal unions give autocomplete and checking with no runtime object.
- Enums create a real runtime value; literal unions are erased at compile time.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


