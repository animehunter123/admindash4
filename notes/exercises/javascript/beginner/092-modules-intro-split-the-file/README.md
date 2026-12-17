
# 092 — Modules Intro: Split the File

## Concept

export shares values from a module file; import brings them into another file by name or as a default.

## Task

Split a tiny greeting app into two files: greet.js exports a named greet(name) function and a default farewell(name); main.js imports both and logs their results. Run main.js as a module and note what breaks if you forget type="module" or the .js extension.

## Starter

```javascript
// greet.js
// TODO: export function greet(name) { ... }
// TODO: export default function farewell(name) { ... }
// main.js
// TODO: import both and log greet('Figa') and farewell('Figa')
```

## Hints

- Named imports use braces and must match the exported names exactly.
- A default import needs no braces and can be given any local name.
- Browser modules need <script type="module"> and relative paths starting with ./

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


