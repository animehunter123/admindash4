
# 085 — Fetch and Render a List

## Concept

Fetched arrays are commonly rendered by mapping data to DOM elements built in code.

## Task

Fetch the first page of posts from https://jsonplaceholder.typicode.com/posts, take just the first five, and render each as an article with its title in an h2 and body in a paragraph inside #feed.

## Starter

```javascript
const feed = document.querySelector('#feed');
// TODO: fetch posts, slice the first 5
// TODO: build an article per post and append
```

## Hints

- Reuse your createElement skills from earlier — build nodes, don't inject raw HTML strings.
- slice(0, 5) on the parsed array limits the flood to five posts.
- Put a 'Loading…' placeholder in #feed first and replace it when data arrives.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


