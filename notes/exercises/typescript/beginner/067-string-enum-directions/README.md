
# 067 — String Enum Directions

## Concept

String enums give each member an explicit string value, useful for serialized data.

## Task

Compass directions are stored in save files as text. Declare a string enum Direction with the four points mapped to their full names, and write a function returning the opposite direction's value.

## Starter

```typescript
// TODO: declare Direction as a string enum
// TODO: write opposite(d) returning a Direction
let facing;
```

## Hints

- Each member is assigned its string explicitly — no auto-numbering.
- String enum values survive JSON serialization readably.
- Compare with the literal union from earlier: enums exist at runtime.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


