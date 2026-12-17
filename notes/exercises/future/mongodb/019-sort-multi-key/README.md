
# 019 — Sorting With Tiebreakers

## Concept

cursor.sort({ field: 1 | -1 }) orders results; multiple keys break ties in order.

## Task

List bookmarks sorted by tree ascending, then clickCount descending, then title ascending — the full podium ceremony. Seed data with deliberate ties at each level so every tiebreaker visibly earns its place.

## Starter

```javascript
// TODO: find({}).sort({ tree: 1, clickCount: -1, title: 1 }).toArray()
```

## Hints

- 1 is ascending, -1 is descending; there is no third option, mercifully.
- Key order in the sort object is the priority order.
- Sorting without an index on big collections costs memory — a later exercise explains how Mongo complains.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


