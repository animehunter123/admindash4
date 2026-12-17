
# 093 — Mini-Project: Countdown States

## Concept

A discriminated union models the states of a countdown timer.

## Task

A countdown is idle, running with seconds left, paused with seconds left, or finished. Model the states as a discriminated union and write a describe function returning a human sentence for each state.

## Starter

```typescript
// TODO: define the TimerState union with a kind discriminant
// TODO: write describe(state)
let state;
```

## Hints

- Only the running and paused states carry a seconds field.
- Switching on kind narrows each branch to one state's fields.
- Try the exhaustive never check in the default branch.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


