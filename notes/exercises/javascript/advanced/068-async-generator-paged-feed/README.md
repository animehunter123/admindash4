
# 068 — Async Generator: Paged Feed

## Concept

async function* yields values over time, fetching the next page only when the consumer asks.

## Task

Write an async generator that lazily fetches pages from https://jsonplaceholder.typicode.com/posts?_page=N&_limit=10, yielding posts one by one. Consume with for await but break after 12 posts — and verify via logging that page 3 was never fetched.

## Starter

```javascript
async function* postFeed() {
  // TODO: loop pages, fetch, yield each post, stop on an empty page
}
// TODO: for await with a counter and break at 12; log fetched pages
```

## Hints

- Breaking out of for await calls the generator's return() — laziness means unrequested pages cost nothing.
- Track page numbers in a log array inside the generator to prove which fetches happened.
- An empty array from the API is your natural 'done' signal for the page loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


