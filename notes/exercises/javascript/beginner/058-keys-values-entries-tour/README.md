
# 058 — Keys, Values, Entries Tour

## Concept

Object.keys(), Object.values() and Object.entries() turn an object into arrays you can loop over.

## Task

A tiny shop's stock is one object mapping item names to counts. Print each item and count from entries, total the stock from values, and list just the item names from keys, sorted.

## Starter

```javascript
const stock = { pens: 12, mugs: 4, hats: 7 };
// TODO: loop entries and print 'pens: 12' style lines
// TODO: total the values
// TODO: sorted list of keys
```

## Hints

- Object.entries gives [key, value] pairs — destructure each pair in the loop.
- Object.values returns an array, so reduce works on it directly.
- Object.keys returns an array too, so sort() is available on the result.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


