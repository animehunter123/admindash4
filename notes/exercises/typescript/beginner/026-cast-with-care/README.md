
# 026 — Cast With Care

## Concept

Type assertions with the as keyword tell the compiler a more specific type.

## Task

A generic element lookup finds an input, but the compiler only sees a plain element. Use an assertion to treat it as an input element and read its value, adding a comment about when asserting is risky.

## Starter

```typescript
const el = document.getElementById('nickname');
// TODO: assert el to the input element type and read its value
let nickname = '';
```

## Hints

- The as keyword follows the value you are asserting.
- An assertion silences the compiler — it performs no runtime check.
- Prefer a generic query or a guard when one exists; assert when you truly know better.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


