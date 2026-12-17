
# 043 — Nested Objects

## Concept

Interfaces can contain other interfaces as property types.

## Task

A shop has an address, and an address is its own shape. Write an Address interface, use it inside a Shop interface, and create a shop whose nested address satisfies both.

## Starter

```typescript
// TODO: write Address, then Shop using it
interface Shop { name: string; }
let cornerShop: Shop = { name: 'Corner Shop' };
```

## Hints

- A property's type can be another interface's name.
- The nested object literal must match the nested interface exactly.
- Composing small interfaces beats one giant inline type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


