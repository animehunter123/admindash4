
# 074 — A Builder That Remembers What You Set

## Concept

A phantom generic tracking set keys (Builder<Set extends string>) lets build() demand required fields at compile time.

## Task

Start a NodeBuilder with .title() and .url() returning Builder<Set | 'title'>-style widened types, and a build() available in full only when both required keys are in Set — demonstrate the incomplete builder failing to build under @ts-expect-error.

## Starter

```typescript
class NodeBuilder<Set extends string = never> {
  // TODO: title(v): NodeBuilder<Set | 'title'>, url(v): NodeBuilder<Set | 'url'>
  // TODO: build(this: NodeBuilder<'title' | 'url'>): Node
}
```

## Hints

- The this: parameter trick restricts build() to sufficiently-filled builders.
- Each setter returns a new (or re-typed same) builder with a wider Set union.
- Runtime stores plain fields; the generic is phantom — it exists only for the compiler.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


