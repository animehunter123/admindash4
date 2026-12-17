
# 076 — Cancel the Slow Coach

## Concept

The abort strategy in hx-sync cancels an in-flight request when a new one starts in the same sync scope, and htmx also exposes request abortion for runaway calls.

## Task

Build a report generator with 'Generate report' and 'Generate different report' buttons sharing one output area, synced so starting either aborts the other if it is still crawling. A stale report landing after its replacement is the failure you are preventing.

## Starter

```html
<button hx-get='/reports/generate?kind=sales' hx-target='#report-out'>Sales report</button>
<button hx-get='/reports/generate?kind=stock' hx-target='#report-out'>Stock report</button>
<div id='report-out'></div>
```

## Hints

- Both buttons must name the same sync scope for the abort to apply across them.
- abort and replace are close cousins; read the strategy list and pick deliberately, noting the difference.
- Aborted requests fire their own lifecycle events, which your error banner from earlier should learn to ignore.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


