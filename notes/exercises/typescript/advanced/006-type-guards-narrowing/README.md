
# TypeScript 006 - Type Guards & Narrowing

> Track: TypeScript · Exercise 6 of 25 · Hints only - no solutions.

## Concept

Narrowing refines a union within a branch: typeof, instanceof, in, equality, and user-defined guards (x is T) for custom checks. Guards are how unknown API data becomes typed data.

## Task

Write: (1) a fn narrowing string | number | undefined with typeof/undefined checks, (2) function isBookmark(x: unknown): x is Bookmark checking shape field-by-field, (3) use it to filter an unknown[] into Bookmark[].

## Starter snippet

```typescript
interface Bookmark { id: number; title: string; url: string }
function isBookmark(x: unknown): x is Bookmark {
  // TODO: typeof x === "object", x !== null, field checks
  return false; // replace
}
```

## Hints

- A guard must actually check every field it claims - the compiler trusts your predicate.
- The in operator narrows object unions: "url" in x.

## Check yourself

Filter returns Bookmark[] with no casts; the narrowing fn compiles under strict.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


