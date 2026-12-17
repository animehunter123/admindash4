
# 006 — A Stack of Toasts

## Concept

Generic classes with a type parameter shared by all methods.

## Task

Create class Stack<T> with push, pop, and peek, then use one stack for toast messages (strings) and another for undo snapshots (objects) — same class, two flavors, zero casts.

## Starter

```typescript
class Stack<T> {
  // TODO: private items, push, pop(): T | undefined, peek()
}
const toasts = new Stack<string>();
```

## Hints

- The type parameter goes on the class declaration, once.
- pop on an empty stack must return undefined — include it in the return type honestly.
- Private storage is T[]; nothing inside the class should mention string.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


