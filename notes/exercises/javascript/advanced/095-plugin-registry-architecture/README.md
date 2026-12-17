
# 095 — Plugin Registry Architecture

## Concept

A registry decouples a core from extensions: plugins register by name and the core invokes them by contract.

## Task

Build a tiny markdown-ish text processor core with a plugin registry: plugins are functions (text, options) => text registered by name, run in registration order, and can be enabled/disabled by name. Ship three plugins (escape HTML, bold **text**, linkify URLs) and a pipeline that runs only the enabled ones.

## Starter

```javascript
function createProcessor() {
  // TODO: registry Map; use(name, fn), disable(name), process(text)
}
// TODO: register escape, bold, linkify; process a sample string
```

## Hints

- Order is behavior: escaping must run before bold/linkify inject markup — registration order encodes it.
- Store plugins in a Map to preserve insertion order and allow lookup by name.
- process should skip disabled plugins without removing them from the registry.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


