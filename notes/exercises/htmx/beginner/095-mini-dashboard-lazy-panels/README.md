
# 095 — Mini-Project: Lazy Dashboard

## Concept

A dashboard of lazy panels uses load and revealed triggers so each widget fetches its own fragment independently, and one slow widget never blocks the others.

## Task

Mini-project: build a dashboard page with four panels — Stats (loads immediately), Chart (loads immediately but slowly), Activity (loads when scrolled into view) and Weather (loads immediately) — each an empty shell with its own endpoint and loading placeholder. Open the Network tab and enjoy the independence.

## Starter

```html
<div class='panel'><h3>Stats</h3><div>Loading stats…</div></div>
<div class='panel'><h3>Weather</h3><div>Loading weather…</div></div>
```

## Hints

- Each panel is its own requesting element; there is deliberately no master loader.
- Mixing load and revealed across panels shows which content earns eager fetching.
- Individual indicators per panel beat one global spinner here — the user should see which widget is daydreaming.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


