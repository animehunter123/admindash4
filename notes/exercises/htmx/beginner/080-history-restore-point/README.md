
# 080 — Back Button, Behave

## Concept

hx-history-elt marks the element whose content htmx snapshots into local history cache, so back/forward navigation can restore the main region instead of the whole page.

## Task

Lay out a boosted-style app page with a nav, a main content region and a footer, marking exactly one region as the history element. Add a comment explaining why marking the whole body, footer and all, would make restores heavier and weirder.

## Starter

```html
<body hx-boost='true'>
<nav>Links</nav>
<main>Page content that changes as you navigate.</main>
<footer>Same footer since 1997.</footer></body>
```

## Hints

- The history element should be the region that actually changes between pages — usually the main content wrapper.
- Only one element wears this attribute; it defines the snapshot boundary.
- This pairs with hx-push-url: one records where you are, the other what it looked like.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


