
# 035 — Pick Your Toppings

## Concept

The Pick utility type builds a new type from selected properties of another.

## Task

A public menu card should show only a dish's name and price, never its secret spice level. Use Pick on a Dish interface to create a MenuCard type with exactly those two properties.

## Starter

```typescript
interface Dish { name: string; price: number; spiceLevel: number; recipe: string; }
// TODO: create MenuCard with Pick
type MenuCard = Dish;
let card: MenuCard = { name: 'Soup', price: 6 };
```

## Hints

- Pick takes the source type and a union of the property names to keep.
- The property names are string literals in a union.
- Any property not picked simply does not exist on the new type.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


