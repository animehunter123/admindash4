
# 058 — Undefined vs Optional

## Concept

Optional properties and string | undefined are related but not identical.

## Task

A profile may omit its bio entirely, or a different function may receive a bio that is string or undefined. Model the profile with an optional bio, write the function with an explicit undefined union, and in comments note the practical difference when constructing objects.

## Starter

```typescript
interface Profile { name: string; }
// TODO: add optional bio to Profile
// TODO: write describeBio(bio: string | undefined)
```

## Hints

- An optional property may be absent; a required union property must be present, even if undefined.
- Reading an optional property yields a type including undefined.
- exactOptionalPropertyTypes is the strict flag that sharpens this distinction — worth a look.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


