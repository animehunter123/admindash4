
# TypeScript 015 - Utility Types: Awaited

> Track: TypeScript · Exercise 15 of 25 · Hints only - no solutions.

## Concept

Awaited<T> unwraps Promise types (recursively): Awaited<Promise<string>> is string, Awaited<Promise<Promise<number>>> is number. It types the resolved value of any async API.

## Task

Define type Titles = Awaited<ReturnType<typeof fetchTitles>> for a declared fetchTitles(): Promise<string[]>, type Deep = Awaited<Promise<Promise<number>>> and state its resolved type in a comment, and type a variable with Awaited for a function returning Promise<Bookmark>.

## Starter snippet

```typescript
interface Bookmark { id: number; title: string; url: string }
declare function fetchTitles(): Promise<string[]>;
declare function fetchBookmark(id: number): Promise<Bookmark>;
// TODO
```

## Hints

- Awaited on a non-Promise returns the type unchanged.
- Combine Awaited + ReturnType - the standard async-API idiom from exercise 014.

## Check yourself

Titles is string[] (state it), Deep resolves to number.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


