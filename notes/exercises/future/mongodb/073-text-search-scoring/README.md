
# 073 — Rank by textScore

## Concept

The textScore projection exposes a text search's relevance score so results can be sorted best-first.

## Task

Rank your text search like you mean it: project the textScore, sort by it, and inspect why the top hit beat the runner-up. Then refine the search string with a phrase and a negative term and show the result set change.

## Starter

```javascript
// TODO: find({ $text: { $search: 'rust database' } }, { score: { $meta: 'textScore' } })
// TODO: .sort({ score: { $meta: 'textScore' } })
// TODO: retry excluding a term: 'rust -snake' style
```

## Hints

- project { score: { $meta: 'textScore' } } and sort by the same $meta expression.
- $text matches documents containing ANY term by default; use phrases and -term exclusions to tighten.
- Stop words and stemming depend on the index's default_language — 'running' matches 'run'.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


