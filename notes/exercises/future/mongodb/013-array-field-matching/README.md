
# 013 — Arrays Match by Containment

## Concept

Equality against an array field matches when the array CONTAINS the value; $all requires several values, $size matches array length.

## Task

Find bookmarks tagged 'rust' (containment), bookmarks tagged with BOTH 'rust' and 'axum', and bookmarks carrying exactly three tags. Three queries demonstrating the three different questions you can ask an array.

## Starter

```javascript
// TODO: find({ tags: 'rust' })
// TODO: find({ tags: { $all: [...] } })
// TODO: find({ tags: { $size: 3 } })
```

## Hints

- { tags: ['rust', 'axum'] } with an array value means EXACT array equality, order included — not containment.
- $size cannot combine with ranges; exact lengths only.
- Containment matching is why tag filtering in Mongo feels suspiciously effortless compared to SQL joins.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


