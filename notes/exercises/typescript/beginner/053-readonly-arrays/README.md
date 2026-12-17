
# 053 — Readonly Arrays

## Concept

ReadonlyArray prevents mutating methods while still allowing reads.

## Task

A published league table must not be reordered by consumers. Write a function that accepts a readonly string array and returns its first entry, and note which array methods the compiler now forbids inside it.

## Starter

```typescript
// TODO: type the parameter as readonly
function champion(table: string[]): string {
  return table[0];
}
let finalTable: string[] = ['Ada', 'Bo', 'Cy'];
```

## Hints

- readonly goes before the array type, or use the ReadonlyArray name.
- push, pop, and sort disappear from a readonly array's available methods.
- A normal array is assignable to a readonly parameter; the reverse is not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


