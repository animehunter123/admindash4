
# 045 — The never Tripwire

## Concept

Exhaustiveness checking with a never-typed default branch.

## Task

Add an assertNever(x: never): never helper and use it in the default branch of your PanelState switch, then add a new 'refreshing' variant and watch every unhandled switch in the file light up like a Christmas tree.

## Starter

```typescript
function assertNever(x: never): never { throw new Error('unreachable'); }
// TODO: handle(state) with switch + default: return assertNever(state)
```

## Hints

- In a truly exhaustive switch, the default branch's value has type never.
- Passing a non-never value to assertNever is a compile error — that is the tripwire.
- assertNever must be declared to return never so callers treat it as diverging.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


