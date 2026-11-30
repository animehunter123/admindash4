# Exercise 27 — Mini dashboard 3: search (solution)

**Track A · 27**

## How it works

Search is a filter over more than one list: the same
iterator pipeline runs over posts (title/body) and over links
(name), and one fragment renders both sections. `autofocus` on
the input matches the real dashboard (the home search is
autofocused). The real search differs in two ways: it searches a
pre-built index in the browser for speed, and it searches two
*trees* with a scope setting — but the shape (input → fragment
endpoint → filtered fragment) is identical. The `map(|p|
(*p).clone()).collect()` line is worth a look: the fragment
function takes a slice, so the filtered references are cloned
into a Vec first.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
