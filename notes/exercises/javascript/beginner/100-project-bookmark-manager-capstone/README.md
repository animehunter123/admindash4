
# 100 — Capstone: Bookmark Manager

## Concept

A capstone combining DOM rendering from state, events, and localStorage persistence.

## Task

Build a bookmark manager: a form adds {title, url} bookmarks to a list rendered from an array, each row has a delete button (event delegation encouraged), the list persists in localStorage, and an empty-state message shows when there are no bookmarks.

## Starter

```javascript
let bookmarks = []; // TODO: load from localStorage 'bookmarks'
// TODO: render() builds the list from the array
// TODO: form submit adds; list click deletes by data-id
// TODO: save() after every change
```

## Hints

- Render from the array every time it changes — never edit the list DOM directly.
- Give each bookmark a stable id (Date.now() works) and put it in data-id on the row.
- One delegated click listener on the list handles all current and future delete buttons.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


