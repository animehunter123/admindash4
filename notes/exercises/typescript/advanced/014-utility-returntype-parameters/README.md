
# TypeScript 014 - Utility Types: ReturnType & Parameters

> Track: TypeScript · Exercise 14 of 25 · Hints only - no solutions.

## Concept

ReturnType<F> extracts a function's return type; Parameters<F> extracts its parameter types as a tuple. Essential for wrapping existing functions (event handlers, API fns) without duplicating their signatures.

## Task

Given a declared function search(q: string, scope: Scope, page?: number): Promise<string[]>: define type SearchArgs = Parameters<typeof search>, type SearchResult = Awaited<ReturnType<typeof search>> (preview of Awaited), and a wrapper function loggedSearch(...args: Parameters<typeof search>): ReturnType<typeof search> that logs args and delegates.

## Starter snippet

```typescript
type Scope = "bookmarks" | "administrative" | "all";
declare function search(q: string, scope: Scope, page?: number): Promise<string[]>;
// TODO: types + loggedSearch
```

## Hints

- typeof fn is how you refer to a function's type.
- Spread of the Parameters tuple keeps the wrapper in sync if search changes.

## Check yourself

Wrapper compiles and automatically matches search's signature.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


