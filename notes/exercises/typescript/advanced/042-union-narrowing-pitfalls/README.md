
# 042 — When Narrowing Lies to You

## Concept

Narrowing is invalidated by closures and mutable let bindings: a check outside a callback does not narrow inside it.

## Task

Write code where a Node | undefined is checked then used inside a setTimeout callback, observe the compiler's complaint, and fix it the idiomatic way (const alias or early return) with a comment explaining why the alias works.

## Starter

```typescript
declare function findNode(id: number): Node | undefined;
const maybe = findNode(1);
if (maybe) {
  // TODO: use maybe inside a callback — watch it widen
}
```

## Hints

- let and parameter bindings can change between check and callback execution.
- Assigning to a const inside the guard freezes the narrowed type.
- Early return (if (!maybe) return;) narrows the rest of the function scope.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


