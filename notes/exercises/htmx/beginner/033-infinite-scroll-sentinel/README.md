
# 033 — The Bottomless List

## Concept

Infinite scroll combines hx-trigger='revealed' on a sentinel element with hx-swap='outerHTML' or beforeend so each revealed sentinel fetches the next page and replaces itself with new items plus a fresh sentinel.

## Task

Build a photo-feed page whose last element is a sentinel div that GETs /feed?page=2 when revealed, appending the next batch of photos and a new sentinel for page 3. Scrolling should feel endless; the markup pattern should be ruthlessly repetitive.

## Starter

```html
<div id='feed'><figure>Photo 1</figure><figure>Photo 2</figure></div>
<div hx-get='/feed?page=2' hx-trigger='revealed'>Loading more…</div>
```

## Hints

- Decide the swap carefully: the sentinel must add items to the feed and hand its job to a new sentinel from the response.
- The server response for a page contains both the new items and the next sentinel — that bundle is the pattern.
- When the server has no more pages, it returns items with no sentinel, and the scroll politely ends.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


