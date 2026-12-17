
# 027 — The Edit Form Diet Plan

## Concept

Composing Pick and Partial to build precise form-state types.

## Task

From a full Node type, define NodeEditForm = Partial<Pick<Node, 'title' | 'url' | 'tags'>> for the edit modal, so the form can hold any subset of exactly the editable fields — id and children are not invited.

## Starter

```typescript
type Node = { id: string; title: string; url: string; tags: string[]; children: Node[] };
// TODO: NodeEditForm via Pick then Partial
```

## Hints

- Order matters: Pick first to select, Partial second to relax.
- Partial<Pick<...>> reads inside-out — evaluate the inner type first.
- Assigning { id: 'x' } to the form type should fail; assigning {} should pass.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


