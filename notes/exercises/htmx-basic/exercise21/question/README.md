# Exercise 21 — htmx: load a fragment without reloading

**Track A · 21**

## Goal

The htmx idea in one button: the browser fetches a fragment
and swaps it in — no page reload, no JavaScript of your own.

## Your task

- Add the button (`hx-get="/time"`, `hx-target="#clock"`) and the `#clock` div.
- Add `GET /time` returning the current time as a fragment, and serve `static/` so htmx loads.

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3013/` in a browser, click the button — the time appears without a reload. (`curl http://127.0.0.1:3013/time` shows the fragment.)

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
