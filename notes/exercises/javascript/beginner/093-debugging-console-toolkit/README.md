
# 093 — Debugging: The Console Toolkit

## Concept

console.table, console.warn/error, console.group and console.time/timeEnd inspect state better than lone log lines.

## Task

Given an array of three order objects, print them with console.table, time a loop of 100,000 additions with console.time, and group a set of validation messages under one collapsible 'Validation' group with a warn inside.

## Starter

```javascript
const orders = [{ id: 1, total: 9 }, { id: 2, total: 15 }, { id: 3, total: 4 }];
// TODO: console.table(orders)
// TODO: time a big loop
// TODO: group validation messages
```

## Hints

- console.table renders arrays of objects as a readable grid.
- console.time('label') and console.timeEnd('label') must share the exact label string.
- console.group starts a group and console.groupEnd closes it — indentation shows the structure.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


