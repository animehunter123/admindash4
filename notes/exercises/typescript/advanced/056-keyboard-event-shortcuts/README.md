
# 056 — Keyboard Shortcuts, Precisely Typed

## Concept

KeyboardEvent carries key, modifiers and repeat; a typed shortcut map (Record<string, handler>) turns keydown handling into data.

## Task

Build a shortcuts map for a search page ('/' focuses search, 'Escape' clears, 'ctrl+k' opens a palette stub) keyed by a computed combo string, with a handler that ignores events from input fields except Escape.

## Starter

```typescript
type ShortcutMap = Record<string, (e: KeyboardEvent) => void>;
function combo(e: KeyboardEvent): string { /* TODO: e.g. 'ctrl+k' */ }
// TODO: document-level keydown listener + target check
```

## Hints

- e.target instanceof HTMLInputElement detects typing contexts.
- Normalize e.key to lowercase before building the combo string.
- e.repeat is true for held keys — decide whether '/' should retrigger.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


