
# 065 — Required After All

## Concept

The Required utility type makes every property of a type mandatory.

## Task

A draft address has all-optional fields, but checkout needs every one filled. Use Required on the draft type to define a CompleteAddress and write a value that must supply all fields.

## Starter

```typescript
interface DraftAddress { street?: string; city?: string; postcode?: string; }
// TODO: derive CompleteAddress with Required
let shipping;
```

## Hints

- Required wraps the type in angle brackets like Partial did.
- Required and Partial are opposites — one adds question marks, one removes them.
- A CompleteAddress missing any field should fail to compile.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


