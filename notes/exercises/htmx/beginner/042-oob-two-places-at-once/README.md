
# 042 — Two Places at Once

## Concept

A single response can carry several hx-swap-oob elements, each updating a different part of the page by id in the same round trip.

## Task

Design the page side of a 'Publish post' flow: a form POSTs to /posts/publish, its main response refreshes the post list, and the same response should also update a drafts counter in the sidebar and a 'Published!' flash area at the top. Lay out all three page regions with the ids the server will aim at.

## Starter

```html
<div id='flash'></div>
<aside>Drafts: <span id='draft-count'>3</span></aside>
<form hx-post='/posts/publish' hx-target='#post-list'><input name='title'><button>Publish</button></form>
<div id='post-list'></div>
```

## Hints

- Each OOB target needs a unique id that the corresponding response element will repeat exactly.
- OOB elements can appear anywhere in the response body; htmx extracts them before doing the main swap.
- If an OOB update silently fails, the ids do not match — this is the ids-must-match exercise in disguise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


