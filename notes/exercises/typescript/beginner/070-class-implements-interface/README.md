
# 070 — Class Implements Interface

## Concept

The implements clause checks that a class satisfies an interface's contract.

## Task

Anything printable must offer a print method returning a string. Write a Printable interface, then a Receipt class that implements it, and fix whatever the compiler says is missing.

## Starter

```typescript
// TODO: write the Printable interface
class Receipt {
  total: number = 12.5;
  // TODO: satisfy the interface
}
let receipt = new Receipt();
```

## Hints

- implements follows the class name in its declaration.
- The class must provide every member the interface declares, with matching types.
- implements checks shape only — it adds nothing at runtime.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


