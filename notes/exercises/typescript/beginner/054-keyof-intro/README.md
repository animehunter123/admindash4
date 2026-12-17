
# 054 — keyof Intro

## Concept

keyof produces a union of a type's property names.

## Task

A safe property reader should only accept real keys of a Car object. Write a generic-free getKey function whose key parameter is typed as keyof Car, and call it with a valid and (in a comment) an invalid key.

## Starter

```typescript
interface Car { make: string; year: number; electric: boolean; }
// TODO: type the key parameter with keyof
function readProp(car: Car, key) { return car[key]; }
```

## Hints

- keyof Car is the union 'make' | 'year' | 'electric'.
- The return type depends on which key — a union of the property types here.
- Misspelt keys become compile errors instead of silent undefined.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


