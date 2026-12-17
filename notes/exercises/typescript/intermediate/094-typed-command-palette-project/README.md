
# 094 — Mini-Project: Command Palette Core

## Concept

Mini-project: generic command registry with fuzzy-ish filtering and typed contexts.

## Task

Build Command<C> = { id: string; title: string; run: (ctx: C) => void } and a Palette<C> with register and find(q): Command<C>[] ranking title-prefix matches first, parameterized by the app context the commands act on.

## Starter

```typescript
// TODO: type Command<C> = { id: string; title: string; run(ctx: C): void }
// TODO: class Palette<C> { register(cmd: Command<C>): void; find(q: string): Command<C>[] }
```

## Hints

- The context type C flows from Palette into every command's run — one generic, everywhere.
- find returns commands, not results: running is the caller's ceremony.
- Prefix matches outrank substring matches; keep the scoring embarrassingly simple.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


