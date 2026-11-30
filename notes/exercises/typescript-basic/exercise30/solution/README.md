# Exercise 30 — Functions (solution)

**Track B · 30**

## How it works

A function signature is a contract: `greet(name: string):
string` promises to take a string and return a string. Calling
it with anything else is a compile error — caught before the
program ever runs. Arrow functions (`(n) => n * 2`) are the same
thing in shorter clothes; you will see them everywhere as
callbacks (`list.forEach(item => ...)`). admindash4's frontend
is built from small typed functions like these, not from big
untyped ones.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
