
# 084 — OOB, but Append

## Concept

hx-swap-oob can carry a swap mode and even a target selector, such as hx-swap-oob='beforeend:#toasts', so out-of-band content can append instead of replace.

## Task

Rebuild the toast region so new toasts stack: arrange the page side and describe the response side so each action's toast is appended to the stack rather than replacing the previous one. Two saves in a row must leave two toasts politely queueing.

## Starter

```html
<div id='toasts'></div>
<button hx-post='/drafts' hx-target='#draft-status'>Save draft</button>
<span id='draft-status'></span>
```

## Hints

- The OOB attribute value can name both the swap strategy and a selector after a colon.
- With a selector in the OOB value, the response element's own id no longer has to match the destination.
- Replace-versus-append is a product decision disguised as an attribute value — badges replace, feeds append.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


