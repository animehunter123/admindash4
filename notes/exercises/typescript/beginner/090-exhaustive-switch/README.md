
# 090 — Exhaustive Switch

## Concept

Checking a switch over a union for exhaustiveness using a never-typed default.

## Task

A status icon function switches over a literal union of order states. Write it so that adding a new state without updating the switch becomes a compile error, using an exhaustiveness check in the default branch.

## Starter

```typescript
type OrderState = 'placed' | 'packed' | 'shipped';
// TODO: write iconFor(state) with an exhaustive default
function iconFor(state: OrderState): string { return ''; }
```

## Hints

- In the default branch, assign the narrowed state to a variable typed never.
- If every case returns, the default's state really is never — until a new member appears.
- This pattern turns a forgotten case into a compile error at exactly the right line.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


