
# 084 — Mini-Project: Undo, Redo, Regret

## Concept

Two stacks implement undo/redo: undo pops from done, applies inverse, pushes to undone; any new edit clears the redo stack because the future it described no longer exists.

## Task

Extend the undoable editor with redo(), a bounded history (max 50 entries, oldest discarded), and an operation counter so a UI could show 'Undo: Insert text'. Test the sequence edit, edit, undo, undo, redo, new-edit — and assert redo is now impossible.

## Starter

```rust
// Extend Editor: history: Vec<Op>, redo: Vec<Op>
// TODO: redo() -> bool, fn can_redo(&self), const MAX_HISTORY: usize = 50
```

## Hints

- undo() must push the op it just reversed onto the redo stack — in its forward form.
- Clear redo inside apply() for genuinely new operations, not inside undo/redo themselves.
- Bound the history when pushing: if len > MAX, remove index 0 (or use a VecDeque).

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


