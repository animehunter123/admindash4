
# 076 — Forms Described Once, Typed Everywhere

## Concept

A form builder keyed by a fields record derives both the values type and per-field error type from one declaration.

## Task

Define defineForm<F extends Record<string, FieldSpec>>(spec) returning { initial(): Values<F>, validate(values): Partial<Record<keyof F, string>> }, where FieldSpec distinguishes text/number/checkbox inputs, and build a node-edit form with it.

## Starter

```typescript
type FieldSpec = { kind: 'text' } | { kind: 'number' } | { kind: 'checkbox' };
// TODO: Values<F> mapped type: checkbox -> boolean, number -> number, text -> string
```

## Hints

- Values<F> is a mapped conditional type switching on each FieldSpec's kind.
- validate returning per-field optional messages mirrors Partial<Record<...>>.
- The discriminated FieldSpec union is what makes the mapping precise.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


