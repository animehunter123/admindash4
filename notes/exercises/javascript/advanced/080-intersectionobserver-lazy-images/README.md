
# 080 — IntersectionObserver: Lazy Images

## Concept

IntersectionObserver reports when elements enter the viewport (by threshold/rootMargin) without scroll handlers.

## Task

Lazy-load images that carry data-src: observe all of them, swap data-src into src when one approaches the viewport (rootMargin 200px), add a fade-in class on load, and unobserve each image after it loads. Log how many images remain unloaded after initial scroll position.

## Starter

```javascript
const imgs = document.querySelectorAll('img[data-src]');
// TODO: new IntersectionObserver(callback, { rootMargin: '200px' })
// TODO: observe each; in callback swap src and unobserve
```

## Hints

- Entries give isIntersecting and target — act only on intersecting entries.
- rootMargin expands the root box, which is what 'approach' means here.
- unobserve (not disconnect) per image keeps the observer alive for the rest.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


