# Exercise 33 — Control flow: if, for, and match-like switches (solution)

**Track B · 33**

## How it works

`if`/`else` and `switch` choose between paths; `for...of`
walks an array. The lesson here is the *default*: unknown roles
get `false` — deny by default. admindash4's `Viewer.is_admin()`
works the same way: a role you do not recognise grants nothing.
`===` is strict equality (no type coercion — `"1" === 1` is
false); always use it instead of `==`.

## Run it

```bash
node main.js
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
