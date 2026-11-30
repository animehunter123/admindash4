# Exercise 111 — htmx search: keys, debounced

**Track A · 111**

## Goal

Live search should wait for the user to pause. `keyup changed delay:300ms` fires only after 300ms of quiet — one request per thought, not per keystroke.

## Your task

- An input `hx-get="/search" hx-trigger="keyup changed delay:300ms" hx-target="#results"` sends its value (hint: `name="q"` + `hx-include` is not needed — htmx sends the input's own value when the trigger is on the input).
- GET `/search?q=...` returns matching items as `<li>`s.

## Run it

```bash
cargo run
```

## Check you got it right

`curl 'http://127.0.0.1:3062/search?q=ru'` returns the Rust items only.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
