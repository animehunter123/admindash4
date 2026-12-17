
# 056 — Generator Delegation with yield*

## Concept

yield* delegates to another iterable inside a generator, splicing its values into the sequence.

## Task

Write generators for a deck's suits and ranks, then a deck() generator that uses yield* to emit every card combination label. Also demonstrate generator return values: capture what a finishing yield* expression evaluates to.

## Starter

```javascript
function* suits() { yield '♠'; yield '♥'; }
function* ranks() { /* TODO */ }
function* deck() {
  // TODO: yield* through combinations, tracking a delegated return value
}
```

## Hints

- yield* works on any iterable, including arrays and other generators.
- The value of a yield* expression is the delegated generator's return value.
- Nested loops inside a generator still pause at every yield — order your loops for the card order you want.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


