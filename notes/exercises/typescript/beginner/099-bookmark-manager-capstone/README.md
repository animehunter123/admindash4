
# 099 — Capstone: Bookmark Manager

## Concept

A capstone combining interfaces, unions, generics-free helpers, DOM typing, and validation.

## Task

Assemble the full bookmark manager: the Bookmark model, a typed library array, add and search functions, and a render function that writes bookmark titles into a typed-selected list element, guarding null throughout.

## Starter

```typescript
// TODO: model, library, addBookmark, searchBookmarks, renderTitles
let library = [];
const listEl = document.querySelector('#bookmarks');
```

## Hints

- Build it from the pieces you already wrote: model, search filter, and DOM exercises.
- renderTitles should create list items with textContent, never innerHTML from user data.
- Every function gets full parameter and return annotations — no implicit any anywhere.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


