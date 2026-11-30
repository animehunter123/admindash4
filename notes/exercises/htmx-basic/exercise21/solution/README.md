# Exercise 21 — htmx: load a fragment without reloading (solution)

**Track A · 21**

## How it works

`hx-get="/time"` turns a click into a GET request;
`hx-target="#clock"` says 'put the response inside #clock'.
The server returns a *fragment* — a `<span>`, not a page — and
htmx swaps it in. That is the whole htmx pattern, and it is how
most of admindash4 updates: the server stays in charge of the
markup, the browser only swaps it. `ServeDir` serves files from
a folder (here the vendored htmx.min.js). Note the Maud detail:
`script src="..." {}` needs an explicit empty body, or Maud
renders a self-closing `<script/>` that browsers ignore.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
