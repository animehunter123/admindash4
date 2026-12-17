
# 058 — The Global Symbol Registry

## Concept

Symbol.for(key) shares symbols across code via a global registry; Symbol.keyFor reverses a registered symbol.

## Task

Simulate two separate 'modules' (two functions) that must agree on a shared metadata key: use Symbol.for so both retrieve the identical symbol, store data with it in one and read it in the other, and recover the registry key with Symbol.keyFor. Contrast with a local Symbol that keyFor rejects.

## Starter

```javascript
function moduleA(obj) { /* TODO: set obj[Symbol.for('app.meta')] */ }
function moduleB(obj) { /* TODO: read it back with Symbol.for */ }
// TODO: prove identity with ===, and Symbol.keyFor on both kinds
```

## Hints

- Symbol.for checks the registry first and only creates on a miss.
- Symbol.keyFor returns undefined for symbols that were not registered.
- The registry is realm-wide, which is why libraries use namespaced keys like 'app.meta'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


