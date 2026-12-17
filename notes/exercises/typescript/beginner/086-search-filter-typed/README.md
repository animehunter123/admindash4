
# 086 — Mini-Project: Search Filter

## Concept

Filtering a typed collection by a query string with narrowing-safe code.

## Task

A bookmark search takes the library from the earlier mini-project (or a fresh typed array) and a query string, returning bookmarks whose title or tags contain the query, case-insensitively.

## Starter

```typescript
interface MiniBookmark { title: string; tags: string[]; }
let items: MiniBookmark[] = [];
// TODO: write search(items, query): MiniBookmark[]
```

## Hints

- Lowercase both the query and the fields before comparing.
- Tags need an inner check — some() over the tags array fits.
- filter returns the same element type it was given.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


