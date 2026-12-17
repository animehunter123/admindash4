
# 083 — Storing Objects in localStorage

## Concept

Objects are stored in localStorage by JSON.stringify on the way in and JSON.parse on the way out.

## Task

A high-score keeper stores { name, score } in localStorage under 'bestScore'. Save a new score only if it beats the stored one, and on load display the current champion — handling the very first visit gracefully.

## Starter

```javascript
function loadBest() {
  // TODO: read and parse 'bestScore', or return null
}
function saveBest(name, score) {
  // TODO: compare, then stringify and store if better
}
```

## Hints

- Wrap the parse in a null check: parse(null) would throw your flow off, so branch first.
- Compare against the loaded object before overwriting — storage is your only memory here.
- JSON round-tripping loses functions; plain data like this is exactly what it is for.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


