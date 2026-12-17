
# 089 — MutationObserver DOM Watcher

## Concept

MutationObserver batches DOM change records (childList, attributes, characterData) instead of polling.

## Task

Watch a live log <ul>: count appended entries via a MutationObserver, react to a data-level attribute change on the list, and disconnect after 10 additions with a summary. Trigger the changes from buttons/an interval in your test page.

## Starter

```javascript
const log = document.querySelector('#log');
const observer = new MutationObserver((records) => {
  // TODO: count addedNodes across records; check attribute records
});
// TODO: observer.observe(log, { childList: true, attributes: true })
// TODO: disconnect at 10 with a summary log
```

## Hints

- Records arrive batched after the mutation burst — one callback can carry many records.
- addedNodes is a NodeList per record; filter to element nodes if text nodes pollute the count.
- takeRecords() drains pending records synchronously if you ever need them before disconnect.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


