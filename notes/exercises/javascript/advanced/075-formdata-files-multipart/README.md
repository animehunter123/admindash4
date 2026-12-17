
# 075 — FormData with Files and Multipart

## Concept

FormData can carry File values and repeated keys, and fetch sends it as multipart/form-data automatically.

## Task

Build an upload form handler: take the form's FormData, append an extra 'album' field and a second file from a separate input, inspect every entry (logging file names and sizes, not contents), and POST it — without setting Content-Type yourself. Explain in a comment why you must not set it.

## Starter

```javascript
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = new FormData(form);
  // TODO: append album + extra file; log entries; fetch POST with body: data
});
```

## Hints

- Entries holding files are File objects: .name, .size and .type are safe to log.
- The browser must generate the multipart boundary, which lives in the Content-Type it sets for you.
- data.getAll('photos') retrieves every file under a repeated input name.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


