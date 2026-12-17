
# 071 — A Clock That Asks the Server

## Concept

Polling a tiny fragment on a long interval keeps server-owned values — time, status, counts — fresh with almost no markup.

## Task

Build a footer widget that shows 'Server time:' and refreshes just the time span from /widgets/server-time every 30 seconds, plus once immediately on page load. Decide how one element expresses both the initial load and the recurring poll in a single trigger attribute.

## Starter

```html
<footer>
Server time: <span>—</span>
</footer>
```

## Hints

- Multiple triggers can be listed in one hx-trigger value, comma-separated.
- Target the span, not the footer, so the label text is not part of the swapped fragment.
- Thirty seconds is the polite end of polling; the pattern matters more than the number.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


