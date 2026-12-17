
# 060 — Has It? Freeze It

## Concept

Object.hasOwn() checks for an own property, and Object.freeze() makes an object immutable (shallowly).

## Task

A config object must not be 'helpfully' edited by other code. Check whether it has its own 'debug' property (not one inherited from a prototype you add), freeze it, then try to change a value and observe what happens in strict mode versus not.

## Starter

```javascript
'use strict';
const config = { port: 3000, host: 'localhost' };
// TODO: check for an own 'debug' property
// TODO: freeze config, then attempt a change inside try/catch
```

## Hints

- Object.hasOwn(obj, key) is the modern, safe way — no prototype surprises.
- In strict mode, writing to a frozen object throws; without it, it silently fails.
- freeze is shallow: nested objects inside config can still change.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


