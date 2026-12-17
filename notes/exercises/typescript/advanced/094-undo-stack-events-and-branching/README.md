
# 094 — Undo, With an Audience

## Concept

Combining the undo stack with a typed emitter turns state changes into observable events (change with source: 'push' | 'undo' | 'redo').

## Task

Extend UndoStack with an Emitter<{ change: { source: ChangeSource; value: T } }> from the emitter exercises, emit on every transition, and add labels to states (push takes an optional label) exposed via a history(): { label: string }[] view.

## Starter

```typescript
type ChangeSource = 'push' | 'undo' | 'redo';
// TODO: labelled entries { value: T; label: string } + emitter wiring
```

## Hints

- Store entries as objects { value, label } — past/present/future all change shape together.
- Default labels: 'edit', 'undo', 'redo' when the caller gives none.
- history() returns a copy so callers cannot mutate the stack's internals.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


