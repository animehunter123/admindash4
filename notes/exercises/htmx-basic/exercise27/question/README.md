# Exercise 27 — Mini dashboard 3: search

**Track A · 27**

## Goal

Add the search box: one input, one fragment endpoint, matches
across pages and posts. Start from your exercise-26 solution.

## Your task

- Copy your exercise 26 solution in as the starting point.
- Add the home search input + `GET /search?q=...` filtering posts and nav links.

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3019/`, type `wel` — the Welcome post appears; type `wid` — the Widgets page appears.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
