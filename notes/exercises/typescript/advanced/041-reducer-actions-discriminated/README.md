
# 041 — Actions a Reducer Can't Misread

## Concept

A discriminated union of action objects gives each reducer case exactly the payload fields that action carries.

## Task

Model board actions (add-card, move-card, rename-column, delete-card) as a union, write reducer(state, action) with a switch, and make move-card's payload include from/to column ids and an index — all immutable updates.

## Starter

```typescript
type Action =
  | { type: 'add-card'; columnId: number; title: string }
  | { type: 'move-card'; cardId: number; from: number; to: number; index: number };
  // TODO: two more actions + reducer
```

## Hints

- Each case narrows action to one member, so payload typos become compile errors.
- Immutable update: build new arrays/objects instead of mutating state.
- End the switch with assertNever so a future action type breaks the build loudly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


