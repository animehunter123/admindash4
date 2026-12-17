
# 073 — URL Parsing Surgery

## Concept

The URL constructor parses a URL into protocol, host, pathname and searchParams you can read and mutate.

## Task

Parse a messy product URL, extract its host and path segments, change the page parameter to 2, delete a tracking parameter (utm_source), add a sort parameter, and print the rebuilt URL — all through the URL API, no string splitting.

## Starter

```javascript
const raw = 'https://shop.example.com/items/shoes?page=1&utm_source=ad';
const url = new URL(raw);
// TODO: read host/pathname, mutate searchParams, log url.toString()
```

## Hints

- url.searchParams is a live URLSearchParams view — mutating it updates the URL.
- pathname splits on '/' into segments; the first element is an empty string.
- new URL needs an absolute URL or a base as second argument for relative strings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


