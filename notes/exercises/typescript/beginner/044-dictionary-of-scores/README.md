
# 044 — Dictionary of Scores

## Concept

Index signatures type objects used as dictionaries with arbitrary keys.

## Task

A quiz night scoreboard adds teams nobody predicted. Type a Scoreboard interface with a string index signature and number values, then record three teams' scores.

## Starter

```typescript
// TODO: give Scoreboard an index signature
interface Scoreboard { }
let board: Scoreboard = {};
board['Wizards'] = 10;
```

## Hints

- An index signature is written with brackets around a key name and its type.
- Every named property must conform to the index signature's value type.
- Compare this with Record from earlier — they solve the same problem differently.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


