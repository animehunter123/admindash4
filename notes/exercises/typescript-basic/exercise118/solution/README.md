# Exercise 118 — Template literals and string methods (solution)

**Track B · 118**

## How it works

Backticks make a template literal: `${value}` drops any expression into the string, and the literal can span lines. The methods are the toolbox — `toUpperCase()` for display, `includes()` for a contains-check, `split(" ")` for turning a sentence into words, `trim()` for cleaning user input. Strings are immutable: every method returns a new string, so the original is never changed underneath you.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
