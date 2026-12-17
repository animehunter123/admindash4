
# 052 — Curry the Spice Mixer

## Concept

Currying transforms a multi-argument function into a chain of single-argument functions via closures.

## Task

Write a generic curry(fn) that collects arguments across calls until fn.length is satisfied, then invokes fn. Curry an add3(a,b,c) spice mixer and also hand-write a curried multiplyBy factory used to build doubler and tripler.

## Starter

```javascript
function curry(fn) {
  // TODO: return a collector that invokes fn when enough args gathered
}
const add3 = (a, b, c) => a + b + c;
// TODO: curry add3; call as (1)(2)(3) and (1,2)(3)
```

## Hints

- fn.length tells you how many arguments the original expects.
- The collector returns itself (a new closure with more args) until the count is met.
- Support both one-at-a-time and grouped calls by spreading each call's arguments.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


