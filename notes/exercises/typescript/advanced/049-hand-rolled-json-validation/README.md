
# 049 — Trust No JSON: Validate by Hand

## Concept

Runtime validation of unknown data is a chain of typeof/instanceof/Array.isArray checks mirrored by a guard's type predicate.

## Task

Write isNodeArray(x: unknown): x is Node[] validating an array of nodes including their tags: string[] field, then use it to safely accept a fetched payload, logging a rejection otherwise.

## Starter

```typescript
function isStringArray(x: unknown): x is string[] { /* TODO */ }
function isNode(x: unknown): x is Node { /* TODO */ }
function isNodeArray(x: unknown): x is Node[] { /* TODO: every + isNode */ }
```

## Hints

- Array.isArray narrows unknown to any[] — the bridge into element checks.
- every() with a guard does not narrow automatically; the outer predicate asserts the whole.
- Validate nested fields too: a node with tags: 'rust' (not an array) must fail.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


