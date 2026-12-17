
# 053 — Delegation with Object.create

## Concept

Object.create(proto) makes an object that delegates property lookup to proto without any class.

## Task

Build a greeter prototype object with a greet method, then create two instances with Object.create that shadow name differently. Change a method on the prototype afterwards and show both instances pick it up, then check ownership with hasOwnProperty along the chain.

## Starter

```javascript
const greeter = { greet() { return 'hi ' + this.name; } };
// TODO: create two objects delegating to greeter, set names
// TODO: mutate greeter.greet, re-run both, inspect hasOwnProperty('greet')
```

## Hints

- Object.create's argument becomes the new object's [[Prototype]] — verify with Object.getPrototypeOf.
- this inside greet still refers to the instance you called it on.
- Shadowing: assigning obj.greet creates an own property and stops delegation for that key only.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


