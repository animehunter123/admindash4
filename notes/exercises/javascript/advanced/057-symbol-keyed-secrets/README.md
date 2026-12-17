
# 057 — Symbol-Keyed Secrets

## Concept

Symbol keys are unique, non-enumerable by default loops, and invisible to JSON.stringify.

## Task

Attach metadata to an object under a Symbol('meta') key: show that for...in, Object.keys and JSON.stringify all skip it, that another Symbol('meta') does NOT retrieve it, and that Object.getOwnPropertySymbols is the one way to list it.

## Starter

```javascript
const meta = Symbol('meta');
const record = { id: 1, name: 'Ada' };
// TODO: set record[meta], then probe visibility four ways
// TODO: try record[Symbol('meta')] and explain the result in a comment
```

## Hints

- Same description does not mean same symbol — uniqueness is by identity.
- Symbol keys are made for collision-free extension of objects you do not own.
- Reflect.ownKeys lists string and symbol keys together.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


