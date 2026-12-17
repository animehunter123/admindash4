
# 077 — Performance Marks and Measures

## Concept

performance.now() gives high-resolution timestamps; performance.mark/measure create named timeline entries.

## Task

Benchmark two ways of building a 10,000-row string (concatenation in a loop vs array join): time each with performance.now, and also bracket each with performance.mark and a performance.measure, then read the measure durations back via getEntriesByType.

## Starter

```javascript
function buildConcat() { /* TODO */ }
function buildJoin() { /* TODO */ }
// TODO: time both ways; add marks/measures; log the entries
```

## Hints

- performance.now is monotonic — immune to system clock changes, unlike Date.now.
- measure(name, startMark, endMark) computes the duration for you.
- Run each builder a few times and compare medians; single runs lie.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


