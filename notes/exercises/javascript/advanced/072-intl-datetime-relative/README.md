
# 072 — Intl.DateTimeFormat and Relative Time

## Concept

Intl.DateTimeFormat renders dates per locale and options; Intl.RelativeTimeFormat renders 'in 3 days' style phrases.

## Task

Render the same Date in en-GB and ja-JP with weekday and month names, then write timeAgo(date) using RelativeTimeFormat that picks the largest sensible unit (seconds under a minute, minutes under an hour, then hours, then days).

## Starter

```javascript
const when = new Date(Date.now() + 3 * 24 * 3600 * 1000);
// TODO: two locale date formats with rich options
// TODO: timeAgo(date) with RelativeTimeFormat('en', { numeric: 'auto' })
```

## Hints

- Divide the millisecond difference by progressively larger unit sizes, checking thresholds in order.
- numeric: 'auto' gives words like 'yesterday' and 'tomorrow' for ±1 day.
- Negative differences mean the past — RelativeTimeFormat wants a signed value in the chosen unit.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


