
# 096 — Mini-Project: Bookmark Hoard (Complete)

## Concept

Capstone completion: a small API becomes a product when it has get-one, delete, tag filtering and an HTML view over the same data.

## Task

Finish the bookmark server: GET /bookmarks/{id} (or 404), DELETE /bookmarks/{id} (204 or 404), GET /bookmarks?tag=rust filtering by tag membership, and GET / — an HTML page listing all bookmarks as clickable links. API and page read the same store; add a bookmark via curl and see it appear on the page. That shared-truth moment is the whole admindash idea in miniature.

## Starter

```rust
// Continue your bookmark project. New routes:
// GET /            -> Html list of links
// GET /bookmarks?tag=...  -> filtered Json
// GET /bookmarks/{id}, DELETE /bookmarks/{id}
```

## Hints

- Tag filtering: items.iter().filter(|b| b.tags.iter().any(|t| t == tag)).
- The HTML page is exercise 73's list rendering, with <a href> instead of plain <li> text.
- Deleting must find by id and remove that position — find the index first, then Vec::remove.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


