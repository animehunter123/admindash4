# Exercise 97 — Mini project: a Maud bookmark list (solution)

**Track A · 97**

## How it works

Server-side search is a filter before the render: `bookmarks.iter().filter(|b| matches(b, q))` produces the list, and the template renders whatever it is given — it never knows a filter happened. Keeping the query in the input's `value` is the same re-render trick as exercise 89: the page always shows the state that produced it. The match itself is a case-insensitive substring check over the fields joined together.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
