
# 066 — Readonly, Everywhere

## Concept

The Readonly utility type makes all properties of a type readonly at once.

## Task

Published constants for a game — gravity, max lives, starting level — must not be tweaked at runtime. Use Readonly on a GameConfig interface for a published config value and confirm reassignment is rejected.

## Starter

```typescript
interface GameConfig { gravity: number; maxLives: number; startLevel: number; }
// TODO: type published with Readonly
let published = { gravity: 9.8, maxLives: 3, startLevel: 1 };
```

## Hints

- Readonly wraps the whole object type, unlike marking properties one by one.
- The protection is shallow — nested objects are a separate story.
- Reads work exactly as before; only writes are blocked.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


