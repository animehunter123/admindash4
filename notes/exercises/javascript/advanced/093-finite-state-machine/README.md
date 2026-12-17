
# 093 — A Finite State Machine

## Concept

A state machine models behavior as states plus a transition table; invalid transitions are rejected by construction.

## Task

Implement a small machine factory createMachine({ initial, states }) where states map events to target states with optional action functions. Model a fetch lifecycle (idle -> loading -> success/error -> retry -> loading) and prove an illegal transition (success from idle) is ignored or throws, per your documented choice.

## Starter

```javascript
function createMachine(config) {
  // TODO: current state; send(event, payload) looks up transition
  // TODO: run action, move state, notify listener if provided
}
// TODO: build the fetch machine and drive legal + illegal sends
```

## Hints

- The transition table is data: states[state][event] = { target, action }.
- send should look up from the CURRENT state only — that is what makes illegal moves impossible.
- Return the machine's state from send (or expose a getter) so tests can assert it.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


