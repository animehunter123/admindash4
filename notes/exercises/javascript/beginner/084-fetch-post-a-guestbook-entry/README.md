
# 084 — POST a Guestbook Entry

## Concept

fetch with method POST and a JSON body sends data; headers declare the content type.

## Task

A guestbook form must POST { name, message } as JSON to https://jsonplaceholder.typicode.com/posts and display the id the server returns. Show a friendly failure line if the request does not succeed.

## Starter

```javascript
async function signGuestbook(name, message) {
  // TODO: fetch POST with JSON body
  // TODO: check response.ok, parse and return the data
}
```

## Hints

- The body must be a string — JSON.stringify your object.
- Set the header 'Content-Type': 'application/json' so the server reads it as JSON.
- jsonplaceholder echoes your post back with a fake id of 101.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


