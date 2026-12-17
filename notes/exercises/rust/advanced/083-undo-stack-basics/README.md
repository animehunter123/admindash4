
# 083 — Mini-Project: An Undo Stack

## Concept

An undo system stores inverse operations (or snapshots) on a stack; undo pops and applies, and any fresh edit clears the redo future.

## Task

Build an undoable text buffer for a note editor: operations Insert(pos, text) and Delete(pos, len) each know their inverse, an UndoStack applies and records them, and undo() reverses the last one exactly. Keep it honest: deleting must capture the deleted text before it vanishes.

## Starter

```rust
enum Op { Insert { pos: usize, text: String }, Delete { pos: usize, text: String } }
struct Editor { text: String, history: Vec<Op> }
// TODO: apply(op), undo() -> bool
```

## Hints

- Store the INVERSE op in history: the inverse of Insert is Delete of the same range.
- For Delete, construct the inverse from the substring you're about to remove — capture before mutation.
- pos is a byte index; stick to ASCII in tests or respect char boundaries.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


