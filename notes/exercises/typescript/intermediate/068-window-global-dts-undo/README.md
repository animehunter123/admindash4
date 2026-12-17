
# 068 — Declaring the Undo Wizard

## Concept

Declaration files (.d.ts) and declare global augmenting Window.

## Task

In a globals.d.ts, declare interface Window { Ad4Undo: { undo(): void; canUndo(): boolean } } so app code can call window.Ad4Undo.undo() typed, matching the global the undo toast script actually installs at runtime.

## Starter

```typescript
// globals.d.ts
// TODO: declare global { interface Window { Ad4Undo: { undo(): void; canUndo(): boolean } } }
// app.ts: window.Ad4Undo.undo();
```

## Hints

- The .d.ts file must be a module (or use declare global inside one) for the augmentation to apply.
- Interface merging is what lets you add to Window without redeclaring it.
- The declaration promises; the runtime script must keep the promise — name things identically.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


