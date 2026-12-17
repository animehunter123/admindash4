
# 020 — Extracting the Common Ground

## Concept

The Extract<T, U> utility type keeping only matching union members.

## Task

Two panels emit overlapping event unions; use Extract to compute the shared events both understand, and type a bridge function that forwards only those — the diplomatic channel between panels.

## Starter

```typescript
type BoardEvents = 'pin' | 'move' | 'delete' | 'export';
type WidgetEvents = 'move' | 'delete' | 'clone';
// TODO: SharedEvents via Extract, and forward(e: SharedEvents)
```

## Hints

- Extract is Exclude's mirror: it keeps what matches the second argument.
- Extract<BoardEvents, WidgetEvents> reads naturally in this direction.
- The result should be exactly 'move' | 'delete' — verify by assigning each candidate.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


