
# 046 — mustBe: Assertions About Conditions

## Concept

asserts condition (without 'is') asserts any boolean expression, narrowing via the facts that expression established.

## Task

Write mustBe(condition: unknown, message: string): asserts condition and use it to narrow a string | undefined after a length check, plus a number range check before dividing.

## Starter

```typescript
function mustBe(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }
declare const maybeTitle: string | undefined;
// TODO: mustBe(maybeTitle !== undefined && maybeTitle.length > 0, '...') then use it
```

## Hints

- The asserted expression itself drives narrowing, so write the real check inline.
- An && chain asserts both facts at once for the code that follows.
- Compare with an if-throw written by hand — same runtime, worse ergonomics.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


