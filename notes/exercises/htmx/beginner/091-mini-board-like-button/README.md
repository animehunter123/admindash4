
# 091 — Mini-Project: Board Like Button

## Concept

A like button POSTs to the post's like endpoint and swaps just the button fragment with its new count and state, the smallest possible self-contained fragment loop.

## Task

Mini-project: build a post card whose like button POSTs to /board/posts/9/like and replaces itself with the server's fresh button showing the new count and an 'Unlike' state. Clicking again should toggle back — the button is a two-state fragment, not a counter you increment locally.

## Starter

```html
<article><h3>Hot take: tabs vs spaces</h3>
<button hx-post='/board/posts/9/like'>Like (12)</button></article>
```

## Hints

- The button targets and replaces itself; the count lives server-side and returns in the fragment.
- Never compute the new count in the page — the server's number is the only one that is true for everyone.
- Disabling the button in flight prevents a double-click from liking at the speed of light.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


