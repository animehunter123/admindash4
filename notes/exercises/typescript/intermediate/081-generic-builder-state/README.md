
# 081 — A Builder That Remembers What You Set

## Concept

Generic builders accumulating state in the type via intersection on each step.

## Task

Write a tiny typed builder where .title('x') returns Builder<{ title: string }> and .build() only compiles once both title and url steps have run — the type keeps the checklist so runtime you cannot forget the URL.

## Starter

```typescript
// TODO: class NodeBuilder<S extends object> with title/url returning NodeBuilder<S & {...}>
// TODO: build(this: NodeBuilder<{ title: string; url: string }>)
```

## Hints

- Each setter returns a builder whose state type is S intersected with the new field.
- The this parameter on build restricts which states may call it.
- Start from NodeBuilder<{}> — the empty checklist.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


