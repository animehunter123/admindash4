
# 031 — Private Diary, Public Cover

## Concept

Access modifiers private and public control what code outside a class may touch.

## Task

A diary has a public title but private entries. Write the Diary class so entries can only be added through a method and counted through another, never accessed directly from outside.

## Starter

```typescript
class Diary {
  title: string = 'My Diary';
  // TODO: make entries private and add addEntry / count methods
}
let diary = new Diary();
```

## Hints

- private goes before the field declaration, like readonly did for interfaces.
- Methods inside the class can still read private fields freely.
- Code outside touching a private field is a compile error — test that it is.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


