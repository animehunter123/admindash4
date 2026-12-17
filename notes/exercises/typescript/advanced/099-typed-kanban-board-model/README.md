
# 099 — Mini-Project: Kanban, Typed to the Card

## Concept

A kanban model composes the track's tools: discriminated card events, immutable reducer moves, and a generic repository-free state shape.

## Task

Model Board { columns: Column[] } with Card types, implement moveCard(state, cardId, toColumn, toIndex) immutably with index clamping, dispatch it through your discriminated Action reducer, and render column counts via a mapped summary type.

## Starter

```typescript
type Card = { id: number; title: string; tags: string[] };
type Column = { id: number; title: string; cards: Card[] };
type Board = { columns: Column[] };
// TODO: moveCard + reducer wiring + summary
```

## Hints

- Clamp toIndex into [0, targetColumn.cards.length] after removal.
- Same-column moves shift indexes — remove first, then insert, exactly like the server version.
- The summary type Record<string, number> keyed by column title is a fine finish.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


