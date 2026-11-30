# Exercise 03 — Ownership and borrowing (solution)

**Track A · 03**

## How it works

A `String` has one owner. `shout(title)` *moves* the string into
the function, so `title` is gone afterwards — that is why the
second call failed. `&str` borrows: the function gets a read-only
view, the owner keeps the value. Rule of thumb: take `&str` / `&T`
when you only need to look, `String` / `T` when you need to keep
or change ownership. admindash4 handlers do exactly this: they
`clone()` the data file (take ownership of a copy), mutate the
clone, and write it back — the store keeps the original until the
write succeeds.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
