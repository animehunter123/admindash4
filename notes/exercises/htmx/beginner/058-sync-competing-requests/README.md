
# 058 — One at a Time, Please

## Concept

hx-sync coordinates requests from different elements that share a target or queue strategy, so a slow earlier response cannot overwrite a newer one — strategies include drop, abort, replace and queue.

## Task

Build a two-button preview panel where 'Slow render' and 'Fast render' both GET into the same preview box. Add synchronization so that starting the fast render replaces (aborts) a slow one still in flight, instead of the slow response barging in last and winning.

## Starter

```html
<button hx-get='/preview/slow' hx-target='#preview'>Slow render</button>
<button hx-get='/preview/fast' hx-target='#preview'>Fast render</button>
<div id='preview'></div>
```

## Hints

- hx-sync names a scope (a selector or 'this') plus a colon and a strategy word.
- replace is the strategy that aborts the in-flight request when a new one starts — the search-box classic.
- Inputs with hx-trigger already get sensible syncing against themselves; cross-element races are what hx-sync exists for.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


