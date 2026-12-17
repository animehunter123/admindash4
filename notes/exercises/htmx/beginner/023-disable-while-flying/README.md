
# 023 — No Double Submits

## Concept

hx-disabled-elt disables the selected elements while the request is in flight and re-enables them when it completes.

## Task

Build a 'Launch rocket' button that POSTs to /rocket/launch, takes a moment, and must be impossible to double-click into a double launch. Disable the button itself during the request and watch it gray out.

## Starter

```html
<button hx-post='/rocket/launch' hx-target='#pad'>Launch rocket</button>
<div id='pad'>Rocket on pad, awaiting enthusiasm.</div>
```

## Hints

- hx-disabled-elt accepts selectors and relative keywords — 'this' is the common case for a button disabling itself.
- Several elements can be disabled at once with a selector list, such as a button plus its sibling input.
- Disabling is a UX guard, not security; the server should still tolerate a double submission gracefully.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


