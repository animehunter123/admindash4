
# 096 — Mini-Project: Notification Center

## Concept

A notification center combines a polling OOB badge, a click-loaded dropdown panel and a mark-all-read action whose response updates both panel and badge.

## Task

Mini-project: build a header bell with a count badge that refreshes via polling, a bell button that GETs /notifications into a dropdown panel, and inside that panel a 'Mark all read' button whose POST updates the list and zeroes the badge in one response. Three patterns, one bell.

## Starter

```html
<header><button hx-get='/notifications' hx-target='#notif-panel'>Bell <span id='notif-count'>2</span></button></header>
<div id='notif-panel'></div>
```

## Hints

- The badge's refresh and the panel's content are separate concerns — do not make the poll fetch the whole panel.
- Mark-all-read is the OOB exercise again: main swap for the list, OOB for the badge.
- Give the badge its own small polling element rather than polling from the button, so opening the panel never disturbs the count.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


