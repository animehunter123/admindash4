
# 084 — Mini-Project: Drag Model for Two Trees

## Concept

Mini-project modeling drag between two trees with branded ids and state unions.

## Task

Build the pure model for cross-tree drag: TreeName from the const list, NodeId branded, a DragState union, and canDrop(state, targetTree): boolean encoding 'admin tree requires dragging within a session' — no DOM, just decisions the DOM code will obey.

## Starter

```typescript
// Given: TREES as const, NodeId branded, DragState union from earlier exercises
// TODO: startDrag(id, from), canDrop(state, target), drop(state, target): DragState
```

## Hints

- Pure functions over the state union beat a class here — each returns a new state.
- canDrop narrows the dragging variant before reading its fields.
- Same-tree drops and cross-tree drops can share code if the model says so explicitly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


