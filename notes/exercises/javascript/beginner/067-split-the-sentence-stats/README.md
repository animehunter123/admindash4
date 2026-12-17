
# 067 — Split the Sentence Stats

## Concept

split() breaks a string into an array on a separator, enabling word-level statistics.

## Task

Given a messy sentence with extra spaces, split it into clean words, count them, find the longest word, and report the average word length rounded to one decimal.

## Starter

```javascript
const sentence = '  the quick  brown fox naps  ';
// TODO: get a clean array of words
// TODO: count, longest word, average length
```

## Hints

- trim() first, then split on a single space — and watch for empty strings from double spaces.
- filter can drop empty strings from the split result.
- Longest word is a reduce or a simple loop keeping the current champion.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


