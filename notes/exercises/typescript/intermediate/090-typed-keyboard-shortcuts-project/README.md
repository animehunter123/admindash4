
# 090 — Mini-Project: Shortcut Registry

## Concept

Mini-project: Record over a literal key union with KeyboardEvent narrowing.

## Task

Build a shortcut registry typed as Record<Combo, () => void> for combos like 'ctrl+k' and 'backslash', plus comboOf(e: KeyboardEvent): string building the combo from modifiers — every shortcut registered or the compiler complains about the missing one.

## Starter

```typescript
type Combo = 'ctrl+k' | 'ctrl+s' | 'backslash';
// TODO: const shortcuts: Record<Combo, () => void> and comboOf(e: KeyboardEvent): string
```

## Hints

- e.key for '\' is a single backslash character — escape it correctly in the literal.
- Modifier order must be canonical (ctrl before shift) or the same combo spells two ways.
- Record's completeness check is doing your QA on the registry object.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


