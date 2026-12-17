
# 028 — $unset and $rename: Spring Cleaning

## Concept

$unset deletes a field from a document; $rename moves a field's value to a new name.

## Task

Clean up the legacy mess: $unset the deprecated 'hits' field from all bookmarks, and $rename 'link' to 'url' on the old imported documents that still use the ancient name. Verify with an $exists query that no 'link' fields remain.

## Starter

```javascript
// TODO: updateMany({}, { $unset: { hits: '' } })
// TODO: updateMany({ link: { $exists: true } }, { $rename: { link: 'url' } })
```

## Hints

- The value in $unset is ignored — the empty string is tradition.
- $rename overwrites the target if it already exists; filter carefully.
- Schema cleanup as updates (not migrations) is normal in document-land; versioning discipline is still on you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


