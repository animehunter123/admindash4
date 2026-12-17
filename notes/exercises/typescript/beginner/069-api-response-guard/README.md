
# 069 — Guarding the API Response

## Concept

Combining unknown, an interface, and a type guard to validate external data.

## Task

A weather API might return anything on a bad day. Write a type guard that checks an unknown value has a numeric temp and a string summary, then use it before reading those properties.

## Starter

```typescript
interface Weather { temp: number; summary: string; }
// TODO: write isWeather(value: unknown) as a type guard
let payload: unknown = JSON.parse('{"temp":18,"summary":"mild"}');
```

## Hints

- Check the value is a non-null object before checking properties.
- Each property needs its own typeof check inside the guard.
- The guard's return type uses the is predicate you met earlier.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


