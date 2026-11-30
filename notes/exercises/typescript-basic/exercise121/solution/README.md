# Exercise 121 — DOM: querySelectorAll and classList (solution)

**Track B · 121**

## How it works

`querySelectorAll(".item")` returns a `NodeList` of every matching element — it has `forEach`, so no index loop is needed. `classList.toggle("done")` adds the class if absent, removes it if present; `add`/`remove` are the one-way versions. Styling lives in CSS (`.done { text-decoration: line-through; }`); the script only flips the class. That split — script owns state, CSS owns looks — is the whole design rule.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
