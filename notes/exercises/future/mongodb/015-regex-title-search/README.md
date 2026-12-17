
# 015 — Regex Search, Handle With Care

## Concept

$regex (or a JS RegExp) filters string fields by pattern, with $options for flags like case-insensitivity.

## Task

Implement the admindash-style title search: find bookmarks whose title contains the user's text, case-insensitively, using $regex with the 'i' option. Escape a search text containing regex metacharacters (try 'C++') so it searches literally instead of exploding.

## Starter

```javascript
function escapeRegExp(s) { /* TODO */ }
// TODO: find({ title: { $regex: escapeRegExp(text), $options: 'i' } })
```

## Hints

- A leading-anchored pattern can use an index; a contains-pattern generally cannot — note the cost in a comment.
- Passing a JS RegExp object directly as the filter value also works.
- escapeRegExp replaces characters like . * + ? ^ $ { } ( ) | [ ] \ with backslash-escaped versions.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


