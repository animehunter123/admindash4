# Exercise 119 — Dates: right now, formatted (solution)

**Track B · 119**

## How it works

`new Date()` captures the current instant as milliseconds since 1970 — the same epoch as the Rust clock in exercise 21. Subtracting two dates gives milliseconds, so dividing by 86,400,000 (a day in ms) gives days. `toLocaleDateString()` formats for the user's locale instead of hard-coding a layout — the same idea as letting the server send ISO and the browser render it.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
