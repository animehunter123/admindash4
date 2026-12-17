
# 098 — Async Middleware Pipeline

## Concept

Middleware composition runs async steps in sequence around a shared context, each deciding to continue or halt.

## Task

Implement compose(middlewares) in the onion style: each middleware is async (ctx, next) => { before; await next(); after; }. Build a request pipeline (log -> auth check that can halt with 401 -> handler) over a fake ctx and log the onion order to prove after-code runs in reverse.

## Starter

```javascript
function compose(middlewares) {
  // TODO: return async (ctx) => dispatch(0) with an index guard
}
// TODO: logger, auth (halts when ctx.user missing), handler middlewares
```

## Hints

- The classic bug is calling next() twice — guard with an index that must strictly increase.
- Halting is simply not calling next(); the after-code of outer layers still runs.
- Errors thrown downstream should propagate up through await next() so outer layers can catch them — test that too.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


