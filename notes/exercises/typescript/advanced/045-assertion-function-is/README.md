
# 045 — asserts x is T: Teaching the Compiler

## Concept

An assertion function (function f(x: unknown): asserts x is T) narrows its argument for all following code when it does not throw.

## Task

Write assertIsNode(x: unknown): asserts x is Node that throws on a wrong shape, then use it on a JSON.parse result so the next lines use the value as Node with no further checks.

## Starter

```typescript
function assertIsNode(x: unknown): asserts x is Node {
  // TODO: shape checks that throw TypeError
}
const data: unknown = JSON.parse('{}');
```

## Hints

- The asserts signature replaces a normal return type; the body returns void or throws.
- Check typeof x === 'object', non-null, then each field's type.
- After the call, the compiler treats data as Node — verify by hovering.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


