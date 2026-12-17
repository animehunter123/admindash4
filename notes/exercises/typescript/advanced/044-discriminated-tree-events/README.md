
# 044 — Tree Events, Every One Accounted For

## Concept

UI event unions (select, expand, rename, drop) discriminated by type let one dispatch function handle a whole widget's interactions exhaustively.

## Task

Define TreeEvent with four members, write dispatch(event) updating a small state object per event, and finish with an exhaustive default; the drop event must carry dragged and target ids plus a position literal ('before' | 'after' | 'inside').

## Starter

```typescript
type TreeEvent =
  | { type: 'select'; id: number }
  | { type: 'drop'; draggedId: number; targetId: number; position: 'before' | 'after' | 'inside' };
  // TODO: two more events + dispatch
```

## Hints

- Nested literal unions inside a member are fine and narrow with the member.
- Keep dispatch pure: take state, return new state, no DOM inside.
- Position as a literal union beats a boolean pair (before/inside) — say why in a comment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


