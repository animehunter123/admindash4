
# 062 — Generic With Rules

## Concept

A generic constraint with extends limits what types a type parameter accepts.

## Task

A name tag printer only works for things that have a name. Write a generic function constrained so its argument must have a name string property, returning a greeting, and test it on a person and a pet.

## Starter

```typescript
// TODO: constrain the type parameter
function printTag(thing) {
  return 'Hello, ' + thing.name;
}
printTag({ name: 'Ada' });
printTag({ name: 'Biscuit', species: 'dog' });
```

## Hints

- The constraint follows the type parameter: T extends a shape.
- Extra properties beyond the constraint are fine.
- Passing an object without a name should now be an error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


