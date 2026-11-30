# Exercise 79 — Cookies: remember the visitor

**Track A · 79**

## Goal

Cookies are just headers with a name. The browser stores what the server sets and sends it back on every request — that is how 'remember me' works.

## Your task

- GET `/` reads the `name` cookie and greets the visitor by name, or `"stranger"` when absent.
- GET `/set/{name}` sets the cookie with a `set-cookie` header and redirects home.

## Run it

```bash
cargo run
```

## Check you got it right

`curl -c jar -b jar http://127.0.0.1:3030/set/Lock` then `/` prints `hello, Lock`.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
