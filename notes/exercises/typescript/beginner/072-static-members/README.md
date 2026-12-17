
# 072 — Static Members

## Concept

Static properties and methods belong to the class itself, not to instances.

## Task

A Counter class should track how many counters have ever been created. Add a static count property incremented in the constructor and a static method reporting it, then create three counters.

## Starter

```typescript
class Counter {
  // TODO: add a static count and a static report method
  constructor() { }
}
new Counter(); new Counter(); new Counter();
```

## Hints

- static prefixes the member declaration inside the class.
- Statics are reached through the class name, not through this on an instance.
- The constructor runs per instance — the right place to bump a shared count.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


