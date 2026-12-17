
# 085 — A Build Script With Types

## Concept

esbuild's JS API is fully typed: build(options: BuildOptions) validates entry points, outfile, bundle and minify flags at compile time in your build script.

## Task

Write build.ts calling esbuild.build with entryPoints, bundle: true, format: 'esm', outfile and a define for a version constant, run it on a two-file sample app, and inspect the emitted bundle for the define substitution.

## Starter

```typescript
import { build, type BuildOptions } from 'esbuild';
const opts: BuildOptions = { entryPoints: ['src/main.ts'], bundle: true /* TODO */ };
// TODO: await build(opts)
```

## Hints

- Annotating opts as BuildOptions gives editor completion for every flag.
- define values are strings of code: { 'process.env.VERSION': '"1.0.0"' } — note the inner quotes.
- Top-level await in the script needs module: ESNext / type: module settings.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


