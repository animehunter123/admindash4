# Exercise 111 — htmx search: keys, debounced (solution)

**Track A · 111**

## How it works

`keyup changed` fires on key releases, but only when the value actually changed — arrow keys and modifiers do not count. `delay:300ms` restarts the timer on every keystroke, so the request goes out 300ms after the last key, not 300ms after the first. The input's `name`/`value` travel as the query string because the trigger element is the input itself. This is the same debounce as exercise 23, tuned by hand.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
