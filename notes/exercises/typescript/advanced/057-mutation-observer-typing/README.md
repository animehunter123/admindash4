
# 057 — Watching the DOM Change Its Mind

## Concept

MutationObserver callbacks receive MutationRecord[] whose type field discriminates attributes/childList/characterData records.

## Task

Observe a board element for childList and attribute (data-count) changes, write the callback switching on record.type, and disconnect the observer in a stop() function with correct types throughout.

## Starter

```typescript
const observer = new MutationObserver((records: MutationRecord[]) => {
  // TODO: switch on record.type
});
// TODO: observe(...) with a MutationObserverInit, and stop()
```

## Hints

- MutationObserverInit is the options type: { childList: true, attributes: true, attributeFilter: [...] }.
- record.addedNodes is a NodeList — iterate it as nodes, not elements, until narrowed.
- Observers leak if never disconnected; the stop function is not optional garnish.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


