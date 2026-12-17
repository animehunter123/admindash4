
# 086 — Pipe and Compose

## Concept

Function composition chains unary functions; pipe applies left-to-right, compose right-to-left, built on reduce/reduceRight.

## Task

Implement pipe(...fns) and compose(...fns) generically, then build a text pipeline (trim -> lowercase -> slugify spaces -> append suffix) both ways and show they agree when order is mirrored. Include one function that breaks the unary rule and discuss the fix in a comment.

## Starter

```javascript
const pipe = (...fns) => (x) => { /* TODO: reduce */ };
const compose = (...fns) => (x) => { /* TODO: reduceRight */ };
// TODO: slug pipeline both ways on '  Hello Big World  '
```

## Hints

- pipe is a reduce threading the value: fns.reduce((v, fn) => fn(v), x).
- compose differs only in iteration direction — same skeleton.
- Multi-argument steps must be pre-wrapped (currying or closures) to fit the unary chain.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


