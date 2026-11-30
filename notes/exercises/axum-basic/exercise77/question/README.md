# Exercise 77 — Path II: nested routes

**Track A · 77**

## Goal

Paths nest like folders. Two parameters in one route are just a tuple — order matters, names do not have to match the struct.

## Your task

- Add GET `/users/{id}/posts/{pid}` returning `"user <id>, post <pid>"`.
- Add GET `/users/{id}` returning `"user <id>"`.

## Run it

```bash
cargo run
```

## Check you got it right

`curl http://127.0.0.1:3028/users/7/posts/3` prints `user 7, post 3`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
