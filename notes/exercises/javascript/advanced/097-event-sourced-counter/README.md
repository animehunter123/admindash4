
# 097 — Event-Sourced Counter

## Concept

Event sourcing stores the log of events as truth and derives state by folding (reducing) the log.

## Task

Implement an event-sourced counter: an append-only events array (increment/decrement/set with amounts), a derive(events) fold computing current value, undo implemented as appending a compensating event (never deleting), and a replay-from-scratch that proves derived state matches after serializing the log to JSON and back.

## Starter

```javascript
const events = [];
function append(type, amount) { /* TODO: push {type, amount, at: Date.now()} */ }
function derive(log) { /* TODO: reduce to a value */ }
// TODO: append several, undo via compensation, JSON round-trip + replay
```

## Hints

- Undo as a new inverse event keeps the log append-only — deletion would break the model.
- derive must be pure: same log in, same value out, no external state.
- Snapshotting is the optimization you would add later; note where it would slot in, don't build it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


