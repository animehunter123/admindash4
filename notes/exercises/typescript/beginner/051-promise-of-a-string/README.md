
# 051 — Promise of a String

## Concept

Promise<T> types the eventual value of an asynchronous operation.

## Task

A weather service eventually returns a forecast string. Write an async function whose return type is Promise of string, await it in a small main function, and store the result in a string variable.

## Starter

```typescript
// TODO: annotate the async function's return type
async function fetchForecast() {
  return 'sunny with light cloud';
}
// TODO: await it and store the string
```

## Hints

- An async function's declared return type wraps its value in Promise.
- Awaiting a Promise<string> gives you a plain string.
- The awaited variable needs no Promise in its own annotation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


