
# 020 — Page Two, Please

## Concept

skip(n).limit(m) implements offset pagination over a sorted cursor.

## Task

Build paginate(collection, page, perPage) returning one page of bookmarks in stable title order plus the total count, so a UI can render 'page 2 of 5'. Test the last partial page and the page beyond the end (it should be empty, not an error).

## Starter

```javascript
async function paginate(col, page, perPage) {
  // TODO: count, sort, skip((page-1)*perPage), limit(perPage)
}
```

## Hints

- skip/limit without sort is pagination over a shuffled deck — sort first, always.
- Page arithmetic: page 1 skips 0.
- Deep skips get slower the deeper you go; remember this pain for the cursor-pagination exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


