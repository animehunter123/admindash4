# Exercise 25 — Mini dashboard 1: nav and shell (solution)

**Track A · 25**

## How it works

The shell takes the current path so it can mark the active
nav link — admindash4 does this with `aria-current="page"` and
an accent style instead of bold. A closure (`let link = |...|`)
builds each link the same way, so the nav cannot drift between
pages. Keep this file: exercises 26–28 extend it, they do not
rewrite it. (The inline `<style>` is a shortcut for an exercise;
the real project keeps CSS in `frontend/src/styles/`.)

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
