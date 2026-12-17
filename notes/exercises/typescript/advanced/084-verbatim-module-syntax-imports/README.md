
# 084 — import type, or Pay at Runtime

## Concept

verbatimModuleSyntax requires type-only imports to use import type, so bundlers never emit phantom runtime imports for pure types.

## Task

Given a module mixing a value export (createNode) and type exports (Node, NodePatch), write the consumer imports correctly under the flag, enable isolatedModules in the same tsconfig, and comment on what runtime error the wrong import could cause with some bundlers.

## Starter

```typescript
// tsconfig: "verbatimModuleSyntax": true, "isolatedModules": true
// TODO: import { createNode } from './model';
// TODO: import type { Node, NodePatch } from './model';
```

## Hints

- Inline `import { type Node }` also satisfies the flag for mixed imports.
- Re-exporting a type needs export type { ... } under this mode too.
- The phantom-import failure is a runtime 'does not provide an export' — types are erased, imports are not.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


