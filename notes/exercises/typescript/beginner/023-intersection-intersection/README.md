
# 023 — Intersection Intersection

## Concept

Intersection types combine several types into one with the ampersand operator.

## Task

A festival wristband is both ticketed and identifiable. Combine a HasTicket type and a HasName type into a Wristband intersection type and create a value satisfying both halves.

## Starter

```typescript
type HasTicket = { ticketCode: string };
type HasName = { holder: string };
// TODO: combine them into Wristband
let band;
```

## Hints

- The ampersand joins two types into one that requires both.
- An intersection value must provide every property from every part.
- Contrast with a union, which requires only one of its members.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


