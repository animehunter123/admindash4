
# 030 — Class Act

## Concept

Declaring classes with typed fields and a typed constructor.

## Task

A kettle class needs a capacity in litres and a current temperature. Declare the class with typed fields, a constructor that sets them, and a method returning a status string, then instantiate it.

## Starter

```typescript
class Kettle {
  // TODO: declare typed fields and a constructor
  status(): string { return ''; }
}
let kettle = new Kettle();
```

## Hints

- Class fields are declared with their types before the constructor uses them.
- Constructor parameters are annotated like any function parameters.
- this refers to the instance when reading fields inside methods.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


