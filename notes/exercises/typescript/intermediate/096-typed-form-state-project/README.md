
# 096 — Mini-Project: Form State With Dirty Tracking

## Concept

Mini-project: mapped types for touched/dirty maps over a form's fields.

## Task

Build FormState<T> holding values: T, touched: { [K in keyof T]: boolean }, and errors: Partial<Record<keyof T, string>>, with setField<K>(key, value: T[K]) marking touched — every field's bookkeeping derived from T, never retyped by hand.

## Starter

```typescript
type NodeForm = { title: string; url: string; tags: string[] };
// TODO: class FormState<T> { values; touched; setField; isValid() }
```

## Hints

- Initialize touched by mapping over the initial values' keys at runtime.
- errors as Partial<Record<...>> means absent key equals no error — pick that convention and keep it.
- setField's K links key and value types exactly as in the Store exercise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


