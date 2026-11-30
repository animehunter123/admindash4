# Exercise 79 — Cookies: remember the visitor (solution)

**Track A · 79**

## How it works

A cookie is a `Cookie: name=value` request header and a `Set-Cookie: name=value; Path=/` response header. Reading it by hand means parsing the header string on `;` and `=`. Setting it means adding the header to the response — `(HeaderMap, Redirect)` is a valid handler return. `Path=/` makes the browser send the cookie to every path; without it, the cookie only goes back to the path that set it. Real apps use a cookie crate for this parsing; the mechanism is the same.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
