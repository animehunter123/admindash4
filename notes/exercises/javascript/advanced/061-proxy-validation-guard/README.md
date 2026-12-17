
# 061 — Proxy Validation Guard

## Concept

A Proxy set trap can validate every property write and throw on invalid values.

## Task

Wrap a user object in a Proxy whose set trap enforces rules: age must be a number 0-150, email must contain '@', unknown properties are rejected. Valid writes pass through with Reflect.set; invalid ones throw TypeError with a clear message.

## Starter

```javascript
const user = { name: 'Ada', age: 36, email: 'ada@example.com' };
const guarded = new Proxy(user, {
  // TODO: set(target, prop, value) trap with rules
});
// TODO: try valid and invalid writes; inspect the target afterwards
```

## Hints

- The trap must return true (via Reflect.set) for accepted writes or strict mode throws a generic error.
- Validate by property name with a small rules table instead of an if-chain per field.
- Reads are untouched unless you also add a get trap — the object otherwise behaves normally.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


