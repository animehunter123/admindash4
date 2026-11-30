# Exercise 90 — Escaping II: the bio that tried again (solution)

**Track A · 90**

## How it works

Maud escapes every `(value)` it inserts — `<` becomes `&lt;`, so a script tag in user data is displayed, never executed. The same escaping applies inside attribute values, so a quote cannot break out of `value="..."`. `PreEscaped` switches the escaping off for one value: it is correct only for HTML your own code produced, never for anything a user typed. One `PreEscaped` on user input is a stored-XSS hole.

## Run it

```bash
cargo run
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
