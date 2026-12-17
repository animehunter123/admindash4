
# 054 — Private Fields Vault

## Concept

Class #private fields are inaccessible outside the class body and are not enumerable properties.

## Task

Write a Vault class with a #code private field and a #attempts counter: unlock(guess) returns true only for the right code and locks forever after 3 failures. Prove from outside that vault.code and Object.keys reveal nothing.

## Starter

```javascript
class Vault {
  // TODO: #code and #attempts fields
  // TODO: constructor(code), unlock(guess), isLocked getter
}
// TODO: try right/wrong codes; inspect the instance from outside
```

## Hints

- Declare #code at the top of the class body — assigning an undeclared #field is a syntax error.
- Private fields are per-instance state, not prototype properties; each Vault gets its own.
- Brand check: accessing this.#code on a non-Vault throws, which is a feature for validation.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


