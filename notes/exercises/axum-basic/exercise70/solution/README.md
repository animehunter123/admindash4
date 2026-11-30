# Exercise 70 — Middleware: log every request (solution)

**Track A · 70**

## How it works

`from_fn` turns an async function `fn(Request, Next) -> Response` into a layer. `next.run(req)` calls the inner handler and returns its response — the middleware can inspect or change either side. `.layer()` on the router wraps every route; `.route_layer()` would wrap only one. Middleware runs outer-to-inner in layer order, so logging goes on the outside. admindash4 uses this shape for its auth and logging layers.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
