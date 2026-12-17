
# 016 — The Null Family Reunion

## Concept

Filtering { field: null } matches documents where the field is null OR missing entirely; $exists disambiguates.

## Task

Seed three bookmarks: one with subtitle null, one with no subtitle field, one with a real subtitle. Query { subtitle: null } and observe the family reunion — then write the two precise queries that separate 'explicitly null' from 'not there at all'.

## Starter

```javascript
// TODO: seed the three shapes
// TODO: find({ subtitle: null }) -> which came back?
// TODO: null-only and missing-only queries using $exists / $type
```

## Hints

- $type: 'null' matches only the genuinely-null document.
- Missing-only is $exists:false — possibly combined with the null query to double-check.
- This behavior mirrors JavaScript's loose relationship with nothingness; design schemas accordingly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


