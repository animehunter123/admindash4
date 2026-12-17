
# 016 — No More Optional Excuses

## Concept

The Required<T> utility type removing optionality.

## Task

Take a Partial-style DraftPrefs where everything is optional, define CompletePrefs = Required<DraftPrefs>, and write a function that only accepts complete prefs for saving — drafts need not apply.

## Starter

```typescript
type DraftPrefs = { theme?: string; pageSize?: number; autosort?: boolean };
// TODO: CompletePrefs and savePrefs(p: CompletePrefs)
```

## Hints

- Required is a built-in mapped utility — you apply it, you do not write it.
- Required is shallow: nested objects keep their own optionality.
- Try passing a draft missing pageSize and enjoy the error.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


