
# 099 — Offline Fetch Queue

## Concept

A durable outbox queues failed mutations and replays them in order when connectivity returns.

## Task

Build an outbox for POST actions: try to send immediately; on network failure, push {url, body, id} onto a queue persisted in localStorage; a flush() (triggered by the 'online' event and manually) replays in FIFO order, stopping at the first failure and removing only successes. Survive a simulated reload by re-reading the queue.

## Starter

```javascript
const KEY = 'outbox';
function loadQueue() { /* TODO: JSON.parse(localStorage) or [] */ }
async function sendOrQueue(url, body) { /* TODO: try fetch, else enqueue + persist */ }
async function flush() { /* TODO: FIFO replay, stop on first failure */ }
// TODO: window 'online' listener calls flush
```

## Hints

- Persist after every queue mutation, or a crash loses the outbox — that durability is the point.
- Stop-on-first-failure preserves ordering guarantees; skipping ahead can reorder dependent writes.
- Give each entry an id so a server could dedupe a replayed-but-actually-delivered request.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


