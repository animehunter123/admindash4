
# 087 — import.meta.env, Declared

## Concept

ImportMeta augmentation (interface ImportMetaEnv + ImportMeta) types build-time environment values like VITE_API_BASE.

## Task

Write env.d.ts declaring ImportMetaEnv with readonly VITE_API_BASE: string and an optional VITE_DEBUG flag, then read import.meta.env values in a config module with a runtime fallback when the optional one is absent.

## Starter

```typescript
// env.d.ts
interface ImportMetaEnv {
  readonly VITE_API_BASE: string;
  // TODO: optional VITE_DEBUG
}
interface ImportMeta { readonly env: ImportMetaEnv; }
```

## Hints

- Env values are always strings at runtime — type the flag as string and parse it, not boolean.
- readonly matters: these are build-time constants, not mutable config.
- Without the declaration, import.meta.env is a generic index type and typos pass silently.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


