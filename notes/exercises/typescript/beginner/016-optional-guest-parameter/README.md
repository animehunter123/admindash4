
# 016 — Optional Guest Parameter

## Concept

Optional function parameters marked with a question mark.

## Task

A greeter says hello to a name and, only if given one, adds a title like Dr. or Mx. Write the greet function with a required name and an optional title, handling both call shapes.

## Starter

```typescript
// TODO: make title optional and use it when present
function greet(name: string, title: string): string {
  return 'Hello, ' + name;
}
greet('Sam');
greet('Sam', 'Dr.');
```

## Hints

- The question mark follows the parameter name, before the colon.
- Optional parameters must come after required ones.
- Inside the function, the optional parameter's type includes undefined.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


