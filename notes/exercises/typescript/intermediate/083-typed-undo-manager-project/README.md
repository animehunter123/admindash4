
# 083 — Mini-Project: The Typed Undo Manager

## Concept

Mini-project combining generics, discriminated unions, and a stack.

## Task

Build UndoManager<Op> where operations are a discriminated union (add/remove/move with their payloads), with push, undo(): Op | undefined, and canUndo — the type-safe core of the undo toast, small enough to finish, real enough to ship.

## Starter

```typescript
type Op =
  | { kind: 'add'; nodeId: string } | { kind: 'remove'; nodeId: string }
  | { kind: 'move'; nodeId: string; toIndex: number };
// TODO: class UndoManager with push/undo/canUndo
```

## Hints

- Reuse your generic Stack internally or a plain Op[] — the union typing is the star.
- undo returns the operation so the caller can invert it; undefined when empty.
- Describe each Op variant's inverse in a comment — inversion logic is design, not typing.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


