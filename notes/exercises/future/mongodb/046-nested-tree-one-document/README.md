
# 046 — Design One: The Whole Tree in One Document

## Concept

Embedding stores a bookmark tree as one document with nested folder/link arrays — one fetch renders the whole navbar.

## Task

Model the Bookmarks tree as a SINGLE document: { name: 'Bookmarks', children: [ { title, url, tags }, { title: folder, children: [...] } ] }. Insert it, fetch it whole, and write a recursive JS printer that indents by depth. Then add a link deep inside using an arrayFilters update... or fetch-modify-save, and note which you chose and its risk.

## Starter

```javascript
const tree = { name: 'Bookmarks', children: [ { title: 'Rust', children: [ { title: 'Rust Book', url: 'https://...', tags: ['rust'] } ] } ] };
// TODO: insert, fetch, recursive print, deep add
```

## Hints

- Mongo documents cap at 16MB — a tree that outgrows it outgrows this design; say so in a comment.
- Updating deep inside nested arrays needs positional operators ($, $[]) or arrayFilters — or the risky read-modify-write.
- One document = atomic updates for free and zero joins; the bill arrives as contention when many editors share the tree.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


