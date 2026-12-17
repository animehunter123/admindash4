
# 037 — Summon the Modal

## Concept

A common modal pattern keeps one empty modal container in the page; a button GETs the modal's inner fragment into it, and CSS or a dialog element shows it once filled.

## Task

Build a page with an empty modal container and a 'Open treasure chest' button that GETs /modals/chest into the container. The returned fragment is the modal card itself, complete with a heading and a very smug pile of gold.

## Starter

```html
<button hx-get='/modals/chest' hx-target='#modal-box'>Open treasure chest</button>
<div id='modal-box'></div>
```

## Hints

- The container pattern means one mount point serves every modal in the app — no per-modal markup in the base page.
- Showing and hiding can be pure CSS based on whether the container has content, or a small class toggle via hx-on.
- Keep the trigger simple: the interesting design decisions are the container and the close path, next exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


