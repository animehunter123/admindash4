
# 048 — A Sprinkle of hx-on

## Concept

hx-on attaches a small JavaScript handler to an element for a named event, such as hx-on:click, without a separate script block or addEventListener call.

## Task

Build a 'Secret panel' toggle button that uses hx-on:click to toggle a 'hidden' class on a panel div sitting next to it — no server request at all. htmx attributes are allowed to do purely local tricks; nobody tell the purists.

## Starter

```html
<button>Toggle secret panel</button>
<div id='secret'>The owl flies at midnight.</div>
```

## Hints

- hx-on handlers run plain JavaScript with 'this' bound to the element; document.querySelector is fair game for reaching the panel.
- The double-colon form hx-on:: names htmx lifecycle events; the single-colon form names ordinary DOM events.
- Keep handlers to a line or two — hx-on is seasoning, not the main course.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


