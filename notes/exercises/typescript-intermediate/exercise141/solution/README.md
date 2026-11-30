# Exercise 141 — Theme II: follow the system, allow an override (solution)

**Track B · 141**

## How it works

`matchMedia` asks the browser what the OS prefers, and it returns a live object — listening to its `change` event follows the system when the user flips it at OS level. The override is a three-way value: `"light"`, `"dark"`, or absent (follow the system). Storing it in localStorage makes the choice survive reloads; the toggle cycles dark → light → system, so the user can always get back.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
