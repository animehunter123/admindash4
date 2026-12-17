
# 097 — Mini-Project: Infinite Photo Wall

## Concept

An infinite photo wall productionizes the sentinel pattern with a loading indicator on the sentinel and a graceful end-of-album fragment.

## Task

Mini-project: build a photo wall that starts with six server-rendered photos and a sentinel fetching /wall?page=2 when revealed, appending batches until the server answers with a final 'End of album — touch grass' fragment and no new sentinel. Include a loading hint inside the sentinel so the wait is visible.

## Starter

```html
<div id='wall'><figure>Goat 1</figure><figure>Goat 2</figure></div>
<div>More goats incoming…</div>
```

## Hints

- The sentinel's own markup is part of the design: it is both trigger and loading indicator.
- Appending belongs to the wall container while the sentinel replaces itself — two regions, two jobs.
- The end state is a server decision delivered as a fragment; the page should not count pages itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


