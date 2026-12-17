
# 083 — override: Say What You Are Replacing

## Concept

noImplicitOverride forces the override keyword on subclass members replacing a base member, catching rename drift between classes.

## Task

Build a base Renderer class with render(node): string and two subclasses; enable the flag, add override where required, and demonstrate the error when the base method is renamed but a subclass is not updated.

## Starter

```typescript
// tsconfig: "noImplicitOverride": true
class Renderer { render(n: Node): string { return n.title; } }
class LinkRenderer extends Renderer { /* TODO: render with override */ }
```

## Hints

- The keyword goes before the method name, after accessibility modifiers.
- The failure demo: rename base render to renderNode in a comment and describe the subclass error.
- This flag shines in exactly the widget/renderer hierarchies admindash-style code grows.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


