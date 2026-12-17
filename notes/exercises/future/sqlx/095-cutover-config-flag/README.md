
# 095 — The Cutover Switch

## Concept

A configuration flag selecting the storage backend at startup enables gradual, reversible cutover.

## Task

Wire startup so an environment variable (ADMINDASH_STORE=json|sqlx) picks which Store implementation the app builds, defaulting to json. Boot it both ways against the imported database and confirm identical bookmark counts from the home handler both times.

## Starter

```rust
// TODO: read env var, match to construct Box<dyn Store>, log the choice
// let store: Box<dyn Store> = match std::env::var("ADMINDASH_STORE").as_deref() { ... };
```

## Hints

- Log the chosen backend at startup — future debugging starts there.
- An unknown value should fail loudly at boot, not silently pick a default.
- Reversibility is the point: the JSON file stays untouched as the escape hatch until the final exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


