
# 029 — JSON, But Safely

## Concept

JSON.parse returns any, so assigning its result through unknown forces validation.

## Task

A settings file arrives as a JSON string. Parse it into an unknown variable, check it is an object with a string theme property, and return the theme or a safe default.

## Starter

```typescript
const raw = '{"theme":"dark","fontSize":14}';
// TODO: parse into unknown and validate before trusting it
function readTheme(json: string): string { return 'light'; }
```

## Hints

- Store the parse result as unknown rather than trusting it directly.
- Check typeof the result and then check the property's own type.
- Property access on an object still needs a guard for null.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


