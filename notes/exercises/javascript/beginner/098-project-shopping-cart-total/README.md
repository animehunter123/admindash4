
# 098 — Project: Shopping Cart Total

## Concept

A small project chaining filter, map and reduce over an array of item objects.

## Task

A cart array holds items with name, price, qty and inStock. Compute the bill for in-stock items only, apply a 10% discount when the subtotal passes 50, and print an itemized receipt using your padding skills.

## Starter

```javascript
const cart = [
  { name: 'Tea', price: 3.5, qty: 2, inStock: true },
  { name: 'Cake', price: 4.25, qty: 1, inStock: true },
  { name: 'Mug', price: 30, qty: 2, inStock: false }
];
// TODO: filter in-stock, total with qty, discount rule, receipt lines
```

## Hints

- Chain: filter first, then reduce using price * qty per item.
- Apply the discount to the subtotal once, after the reduce — not per item.
- Receipt lines can reuse padEnd/padStart from the earlier exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


