
# 017 — Revealed at Last

## Concept

hx-trigger='revealed' fires when the element first scrolls into the viewport, using an intersection observer under the hood.

## Task

Build a long page of filler paragraphs with a comments section at the very bottom that GETs /comments only when the reader actually scrolls down to it. Readers who bounce early should cost the server nothing.

## Starter

```html
<p>Long article. Imagine 40 more paragraphs of this.</p>
<div hx-get='/comments' hx-trigger='revealed'>Comments load when you reach them…</div>
```

## Hints

- revealed fires once, the first time the element becomes visible — it is not a repeat scroll event.
- Give the page enough height that the comments div genuinely starts off-screen, or the test proves nothing.
- This is also the engine behind the infinite-scroll pattern you will build later.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


