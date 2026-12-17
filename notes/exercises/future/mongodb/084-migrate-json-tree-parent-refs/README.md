
# 084 — Folder Paths Become Parent Pointers

## Concept

Migration step two: insert the tree as flat documents with parentId references, resolving folder paths level by level.

## Task

Turn folder paths into a real tree: walk each bookmark's folder path segment by segment, creating folder documents with parentId links (caching path-to-id so shared folders are created once), then insert the bookmarks pointing at their leaf folder. Print how many folders were created versus reused.

## Starter

```javascript
// clean docs from exercise 83, each with folderPath: 'Work/Projects'
// TODO: create/find folder docs level by level, caching path -> _id
// TODO: insert link docs with folderId; print the path cache
```

## Hints

- Insert folders top-down so each parent's _id exists before its children reference it.
- Keep a Map from folder path ('Work/Projects') to _id as you go.
- Links reference their folder's _id the same way bookmarks reference folders in the relational model.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


