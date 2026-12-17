
# 007 — First Panel In, First Panel Out

## Concept

Generic classes modeling FIFO behavior with typed dequeue.

## Task

Build class Queue<T> for pending panel loads: enqueue, dequeue, and size. Instantiate it for numbers in one test and for panel-id objects in another, and let the types follow you around.

## Starter

```typescript
// TODO: class Queue<T> with enqueue(item: T), dequeue(): T | undefined
const q = new Queue<{ panelId: string }>();
```

## Hints

- Reuse the Stack pattern but remove from the front conceptually.
- dequeue's return type must admit undefined for the empty case.
- Keep the internal array private so callers cannot jump the queue.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


