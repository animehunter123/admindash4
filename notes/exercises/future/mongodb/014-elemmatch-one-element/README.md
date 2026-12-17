
# 014 — $elemMatch: Same Element, Both Conditions

## Concept

$elemMatch requires ONE array element to satisfy all the given conditions together.

## Task

Bookmarks have a scores array of { by, points } ratings. Find bookmarks where the SAME rating is by 'sas' with points above 8 — then write the naive dot-notation version and construct a document where the two queries disagree. That disagreement is the entire lesson.

## Starter

```javascript
// TODO: find({ scores: { $elemMatch: { by: 'sas', points: { $gt: 8 } } } })
// TODO: find({ 'scores.by': 'sas', 'scores.points': { $gt: 8 } }) on a crafted doc
```

## Hints

- Dot notation conditions can be satisfied by DIFFERENT elements of the same array.
- Your crafted document needs one rating by sas with low points and one by someone else with high points.
- For arrays of scalars, $elemMatch wraps operators: { $elemMatch: { $gte: 80, $lt: 90 } }.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


