
# 054 — Some or Every Snack?

## Concept

some() is true if at least one item passes a test; every() is true only if all items pass.

## Task

A vending machine array holds snacks with price and inStock fields. Answer two questions with code: is there any snack under 1.00, and is every snack in stock? Print both answers as friendly sentences.

## Starter

```javascript
const snacks = [
  { name: 'Chips', price: 1.5, inStock: true },
  { name: 'Gum', price: 0.75, inStock: true },
  { name: 'Bar', price: 2.0, inStock: false }
];
// TODO: any snack under 1.00?
// TODO: every snack in stock?
```

## Hints

- some and every both take the same kind of test function filter uses.
- every() on an empty array is true; some() on an empty array is false.
- Store each boolean first, then build your sentences from them.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


