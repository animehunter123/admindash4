
# 090 — requestAnimationFrame Animation Loop

## Concept

requestAnimationFrame schedules a callback before each repaint, receiving a timestamp for delta-based motion.

## Task

Animate a box moving across the screen at a steady pixels-per-second speed using timestamp deltas (not fixed increments), stop it precisely at the edge, and support pause/resume via cancelAnimationFrame and a fresh start that does not jump.

## Starter

```javascript
let last = null, x = 0, rafId = null;
function frame(ts) {
  // TODO: delta from last; x += speed * delta; render; re-request or stop
}
// TODO: start/pause handlers managing rafId and last
```

## Hints

- The first frame's timestamp seeds `last` — treat null as 'no delta yet' or the box teleports.
- Delta in milliseconds times speed-per-second needs a /1000 — units are the classic bug.
- On resume, reset last to null again so the paused gap is not counted as motion.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


