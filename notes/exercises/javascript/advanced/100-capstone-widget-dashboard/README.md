
# 100 — Capstone: Widget Dashboard Loader

## Concept

A capstone composing dynamic import(), custom events, IntersectionObserver and a store into one small architecture.

## Task

Build a dashboard that lazy-loads widget modules: a registry maps widget names to dynamic import() loaders; cards render placeholders, an IntersectionObserver triggers loading a widget's module only when its card nears the viewport, loaded widgets publish updates on a shared EventTarget bus, and a header badge (subscribed to the bus) shows how many widgets are live. A failing widget must show an error card without breaking the others.

## Starter

```javascript
const registry = {
  clock: () => import('./widgets/clock.js'),
  notes: () => import('./widgets/notes.js')
};
const bus = new EventTarget();
// TODO: render placeholder cards; observe them
// TODO: on intersect: await loader, call module.mount(el, bus), emit 'widget:live'
// TODO: badge counts live widgets; per-widget try/catch error card
```

## Hints

- Isolate each widget load in its own try/catch — one bad module must not reject the whole dashboard.
- Each widget module should export a mount(el, bus) contract; the loader knows nothing else about it.
- Unobserve a card once loading starts so it cannot load twice, and mark it loaded in a Set.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


