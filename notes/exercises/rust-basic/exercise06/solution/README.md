# Exercise 06 — Iterators and closures (solution)

**Track A · 06**

## How it works

An iterator is a lazy pipeline: `.iter()` borrows items,
`.filter()` keeps some, `.map()` transforms, `.collect()`
gathers the results. Nothing runs until a *consuming* method
like `.count()`, `.collect()` or `.for_each()` pulls values
through. `|name| ...` is a closure — an anonymous function
that borrows its surroundings. This is the workhorse of the
codebase: `apps.iter().filter(|a| visible).map(...)` is how
nav lists, search results and tree renderings are built.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
