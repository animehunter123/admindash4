
# 082 — Constructors That Must Finish the Job

## Concept

strictPropertyInitialization requires every class property to be set in the constructor or declared definite/optional; useUnknownInCatchVariables makes catch bindings unknown.

## Task

Fix a Widget class with an uninitialized title property (choose: initialize inline, constructor assignment, or definite-assignment with a comment justifying it), and rewrite a catch (e) block to handle e as unknown with an instanceof Error branch.

## Starter

```typescript
class Widget {
  title: string; // error under strictPropertyInitialization
  // TODO: resolve deliberately
}
try { /* ... */ } catch (e) { /* TODO: e is unknown */ }
```

## Hints

- title!: string (definite assignment) is a promise to the compiler — use it only when a framework truly assigns later.
- useUnknownInCatchVariables is part of strict since TS 4.4 — e.message directly is an error.
- A small errMsg(e: unknown): string helper is the reusable fix for catches.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


