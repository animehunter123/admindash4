
# 074 — Swaps With a Little Theater

## Concept

Adding transition:true to an hx-swap value routes the swap through the View Transitions API in supporting browsers, animating between old and new content automatically.

## Task

Build a photo-of-the-hour panel whose 'Next photo' button GETs /photos/next and swaps with a view transition, so the old photo cross-fades into the new one. Note in a comment which part is htmx, which part is the browser, and what happens in a browser without support.

## Starter

```html
<figure id='photo'>Imagine a majestic goat.</figure>
<button hx-get='/photos/next' hx-target='#photo'>Next photo</button>
```

## Hints

- The transition flag is another modifier inside the hx-swap value, alongside the swap mode.
- Browsers without the View Transitions API simply swap instantly — graceful degradation is built in.
- Naming elements with view-transition-name in CSS gives the browser matched pairs to animate.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


