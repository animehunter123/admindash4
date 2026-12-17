
# 032 — Polling, But House-Trained

## Concept

Polling triggers can be combined with filters and placed on a wrapper so the pattern stays controllable, and polling only runs while the element is in the page and visible to htmx.

## Task

Build a server-status widget that polls /status/health every five seconds, but structure it so removing the widget from the page (via a 'Dismiss' button using a delete swap on the wrapper) cleanly stops the requests. Verify in the Network tab that dismissal really ends the chatter.

## Starter

```html
<section id='status-widget'>
<div hx-get='/status/health' hx-trigger='every 5s'>Checking…</div>
</section>
```

## Hints

- The poll lives and dies with its element: no element, no interval, no requests.
- A dismiss control needs to remove the wrapper, which is a swap-mode question from earlier exercises.
- Five seconds is a floor for politeness in practice apps; two-second polling is for demos and scoreboards.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


