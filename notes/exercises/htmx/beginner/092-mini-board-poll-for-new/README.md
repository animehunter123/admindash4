
# 092 — Mini-Project: Board, Who Posted?

## Concept

A board can poll a lightweight endpoint for a 'new posts' notice and only fetch content when the user clicks it, which is cheaper and calmer than auto-prepending strangers' posts.

## Task

Mini-project: add a notice bar above the board that polls /board/new-count every 20 seconds; when the response says new posts exist, it shows '3 new posts — click to load', and clicking GETs /board/new and prepends them. Poll the cheap question, fetch on consent.

## Starter

```html
<div id='new-posts-bar'></div>
<div id='board'><article>Latest known post</article></div>
```

## Hints

- Two different requests live here: the poll targets the bar, the click targets the board with a prepend.
- The bar's polling element and its clickable state are both server fragments — states again, always states.
- Twenty seconds plus user consent beats five-second auto-insertion that shoves reading material down the page.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


