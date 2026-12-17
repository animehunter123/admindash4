
# 093 — Mini-Project: The Undo Stack

## Concept

A generic UndoStack<T> stores past/present/future states; undo/redo are stack moves with precise types and empty-stack behavior in the type or the return.

## Task

Implement UndoStack<T> with push (clearing the redo branch), undo(): T | undefined, redo(): T | undefined, current getter and a size limit, then drive it with a string document and a Node-list state in two demos.

## Starter

```typescript
class UndoStack<T> {
  #past: T[] = []; #present: T; #future: T[] = [];
  constructor(initial: T, readonly limit = 100) { this.#present = initial; }
  // TODO: push/undo/redo/current
}
```

## Hints

- push moves present into past and clears future — the branching-history rule.
- States should be treated as immutable snapshots; note the aliasing risk in a comment.
- The limit trims from the oldest end of past.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


