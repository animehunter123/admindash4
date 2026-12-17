
# 071 — Getters and Setters, Typed

## Concept

Accessor properties expose a private field through typed get and set methods.

## Task

A thermostat stores a private temperature but only accepts values in a sane range. Add a typed getter and a setter that clamps or rejects out-of-range values, keeping the field private.

## Starter

```typescript
class Thermostat {
  private temp = 20;
  // TODO: add a get and set for temperature
}
let thermostat = new Thermostat();
```

## Hints

- get and set share the public name but are declared separately.
- The setter's parameter type and the getter's return type should agree.
- Outside code uses the accessor like a normal property assignment.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


