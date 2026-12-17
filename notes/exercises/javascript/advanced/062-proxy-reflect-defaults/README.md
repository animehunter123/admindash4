
# 062 — Proxy + Reflect: Missing-Key Defaults

## Concept

A get trap combined with Reflect.get can supply defaults for missing properties and log access.

## Task

Build a config Proxy that returns target values when present, a defaults object's value when missing, and the string '(unset)' otherwise — logging every property read. Also add a has trap so 'key' in config checks both objects.

## Starter

```javascript
const defaults = { theme: 'light', pageSize: 20 };
const config = new Proxy({ theme: 'dark' }, {
  // TODO: get trap: target -> defaults -> '(unset)', with logging
  // TODO: has trap covering both objects
});
// TODO: read present, defaulted, and unset keys; test 'in'
```

## Hints

- Reflect.get(target, prop, receiver) forwards the read correctly — prefer it over target[prop] inside traps.
- Order matters: own target first, then defaults, then your fallback.
- Watch out for Symbol keys like util.inspect — return early for symbols to keep logging sane.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


