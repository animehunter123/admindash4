
# 081 — Mini-Project: Bookmark Model

## Concept

A complete bookmark model combining interfaces, literal unions, optional fields, and typed collections.

## Task

Build the data layer for a bookmark manager: a Bookmark interface with title, URL, tags array, an optional note, and a category literal union, plus a typed array of bookmarks and a function returning bookmarks in a given category.

## Starter

```typescript
// TODO: define Bookmark and the collection
// TODO: write byCategory(category) returning Bookmark[]
let library;
```

## Hints

- Tags are an array of strings inside the interface.
- The category parameter should use the same literal union as the model.
- filter narrows the collection while preserving the Bookmark type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


