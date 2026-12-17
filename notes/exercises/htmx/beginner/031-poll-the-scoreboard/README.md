
# 031 — Poll the Scoreboard

## Concept

hx-trigger='every 2s' repeats the request on an interval, the simplest way to keep a fragment fresh without websockets.

## Task

Build a live scoreboard div that GETs /scores/live every two seconds and keeps replacing its contents with the latest score fragment. Leave the tab open and watch it update like a tiny, devoted sports channel.

## Starter

```html
<h2>Live Scores</h2>
<div hx-get='/scores/live' hx-trigger='every 2s'>Waiting for kickoff…</div>
```

## Hints

- The polling element usually targets itself, so each response simply replaces its contents.
- Interval syntax accepts units like 2s or 500ms; pick something polite for the server's sake.
- Polling stops mattering when the element leaves the DOM — swapping it away ends the loop.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


