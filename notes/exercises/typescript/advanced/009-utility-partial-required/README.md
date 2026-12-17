
# TypeScript 009 - Utility Types: Partial & Required

> Track: TypeScript · Exercise 9 of 25 · Hints only - no solutions.

## Concept

Partial<T> makes every property optional (form drafts, PATCH payloads); Required<T> removes optionality (validated config). They are mapped types you get for free - thorough utility-type fluency starts here.

## Task

Given interface Prefs { theme: string; pageSize: number; autosort: boolean; navbar?: string }: define type PrefsPatch = Partial<Prefs>, type FullPrefs = Required<Prefs>, a fn applyPatch(base: Prefs, patch: PrefsPatch): Prefs, and a fn accepting FullPrefs. Show a one-field patch compiling, and a Required value missing navbar failing (comment).

## Starter snippet

```typescript
interface Prefs { theme: string; pageSize: number; autosort: boolean; navbar?: string }
type PrefsPatch = Partial<Prefs>;
// TODO: FullPrefs, applyPatch, usage
```

## Hints

- Partial is shallow - nested objects keep their own required fields.
- Spread {...base, ...patch} implements the merge; undefined values in a patch are a subtlety - note it.

## Check yourself

applyPatch merges correctly typed; the Required failure case is identified.

---
*Try it before peeking at any reference. If stuck, re-read the Concept and use only one hint at a time.*


