
# TypeScript 001 - Basic Types & Annotations

> Track: TypeScript · Exercise 1 of 25 · Hints only - no solutions.

## Concept

TypeScript adds static types to JS: string, number, boolean, arrays, tuples, null/undefined, any vs unknown. Annotations are erased at runtime - they catch mistakes at edit/compile time only. admindash4's frontend is typed TS.

## Task

Annotate: a bookmark title (string), page size (number), autosort flag (boolean), tag list, a [string, number] tuple, and a function label(title, count): string. Then assign a wrong type in a comment and state the error you would expect.

## Starter snippet

```typescript
let title: string = "Bookmarks";
// TODO: the rest + label()  (check with npx tsc --strict --noEmit)
```

## Hints

- Prefer unknown over any when a value is not yet trusted.
- Tuple order is fixed; array order is not typed per-position.

## Check yourself

tsc --noEmit passes; the commented wrong assignment names the right error idea.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


