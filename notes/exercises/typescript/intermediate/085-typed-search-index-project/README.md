
# 085 — Mini-Project: A Search Index That Scores

## Concept

Mini-project with generics, Records, and narrowing over indexed entries.

## Task

Build SearchIndex<T extends { title: string; tags: string[] }> with add(entry), and search(q): T[] scoring title matches above tag matches, so the same index serves bookmarks and board posts — the admindash4 search, distilled to its typed essence.

## Starter

```typescript
// TODO: class SearchIndex<T extends { title: string; tags: string[] }>
// add(entry: T): void; search(q: string): T[] sorted by score desc
```

## Hints

- Store entries in a plain array; scoring is a map-plus-sort, not a database.
- Keep scores in a parallel structure or a [entry, score] tuple so T stays clean.
- Lowercase both query and fields once — case bugs love this exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


