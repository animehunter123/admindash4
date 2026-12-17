
# 100 — Capstone: Typed Bookmark Manager Core

## Concept

The capstone composes the whole track: tree model, validation, undo, search index, emitter and DOM/drag typing in one strict, any-free core module.

## Task

Assemble a bookmark-manager core: load unknown JSON through your recursive validator into a TreeNode root, build the search index, wrap edits (add/move/rename) in the labeled undo stack emitting typed change events, render via the generic visitor, and type one dragstart/drop pair moving a node through applyMove — all compiling under tsc --strict with the strict flags from this track enabled.

## Starter

```typescript
// One strict .ts module. Sections:
// 1. model + validation  2. index  3. undo + events  4. visitor render  5. drag wiring
// TODO: assemble from your previous exercises — no new concepts
```

## Hints

- Reuse, do not rewrite: import or paste your validator, UndoStack, Emitter, visitor and applyMove.
- Enable noUncheckedIndexedAccess and exactOptionalPropertyTypes for the final compile — fix, don't disable.
- Finish with a comment inventory: every advanced feature used and the exercise it came from.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


