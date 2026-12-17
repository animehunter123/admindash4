
# 017 — Default Dessert

## Concept

Default parameter values make a parameter optional and supply a fallback.

## Task

An ice-cream stand serves vanilla unless told otherwise. Write a serve function with a flavour parameter defaulting to 'vanilla' and a scoops parameter defaulting to 1, returning a description string.

## Starter

```typescript
// TODO: add defaults to both parameters
function serve(flavour: string, scoops: number): string {
  return scoops + ' scoop(s) of ' + flavour;
}
serve();
serve('mint', 2);
```

## Hints

- A default is written with an equals sign inside the parameter list.
- A parameter with a default does not need a question mark.
- Callers may omit defaulted parameters from the end backwards.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


