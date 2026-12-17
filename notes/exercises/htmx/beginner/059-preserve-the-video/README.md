
# 059 — Do Not Disturb the Video

## Concept

hx-preserve on an element keeps that element untouched across a swap of its surroundings, preserving state like a playing video, a canvas drawing or a half-typed unrelated input.

## Task

Build a 'Now playing' panel that refreshes its track-list area every ten seconds by polling /radio/now, while the audio-player element inside the swapped region carries hx-preserve so the music never restarts. Mark clearly which element is preserved and why the swap would otherwise kill it.

## Starter

```html
<div hx-get='/radio/now' hx-trigger='every 10s'>
<audio controls src='/radio/stream'></audio>
<p>Track info refreshes around the player.</p></div>
```

## Hints

- A preserved element needs a stable id so htmx can match the old and new copies across the swap.
- Preservation works when the preserved element appears in both the current page and the incoming fragment.
- Use it sparingly: preserved elements keep stale state by design, which is the point and the risk.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


