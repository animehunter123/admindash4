
# 022 — Extending Interfaces

## Concept

An interface can extend another interface and inherit its properties.

## Task

Every employee has a name and an id; a manager additionally has a team size. Write an Employee interface, extend it into a Manager interface, and create one of each.

## Starter

```typescript
interface Employee {
  name: string;
  id: number;
}
// TODO: declare Manager extending Employee with teamSize
let worker: Employee = { name: 'Jo', id: 1 };
```

## Hints

- The extends keyword follows the new interface's name.
- The child interface inherits every parent property automatically.
- A Manager value must satisfy both the inherited and the new properties.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


