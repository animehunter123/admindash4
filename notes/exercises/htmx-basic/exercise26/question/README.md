# Exercise 26 — Mini dashboard 2: the board

**Track A · 26**

## Goal

The board: posts in shared state, a form that adds one
without reloading. Copy your exercise-25 solution in as the start —
real features land on the shell, they do not replace it.

## Your task

- Copy your exercise 25 solution into `question/` as the starting point.
- Add the board: seed post, list fragment, `POST /board/add` with `hx-target="#posts"`.

## Run it

```bash
cargo run
```

## Check you got it right

Open `http://127.0.0.1:3018/board`, post a message — it appears without a reload.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
