# Exercise 103 — htmx indicators: show the spinner (solution)

**Track A · 103**

## How it works

An element with class `htmx-indicator` starts hidden (htmx's CSS hides it) and becomes visible while a request it is attached to is in flight — `hx-indicator` names the element, or it defaults to the requesting element itself. The mechanism is a class toggle: htmx adds `htmx-request` to the indicator during the request, and the built-in CSS shows it. No timers, no state: the network is the state.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
