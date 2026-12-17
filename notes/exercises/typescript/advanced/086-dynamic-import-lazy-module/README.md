
# 086 — Lazy Modules, Typed Arrivals

## Concept

Dynamic import() returns Promise<typeof import('./mod')>, so lazily loaded code keeps full typing without eager bundling.

## Task

Split a chart-widget module out of a main file, load it on first button click with import(), call its typed render function, and structure the code so the widget's types are available without importing its runtime eagerly.

## Starter

```typescript
// widget.ts exports renderChart(el: HTMLElement, data: number[]): void
button.addEventListener('click', async () => {
  // TODO: const mod = await import('./widget.js'); mod.renderChart(...)
});
```

## Hints

- import type { ... } from the module gives types with zero runtime cost.
- The awaited module namespace type is exactly the module's export surface.
- Bundlers code-split at dynamic import points — check the output files esbuild emits.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


