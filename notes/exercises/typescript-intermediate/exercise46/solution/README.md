# Exercise 46 — Theme toggle: light and dark (solution)

**Track B · 46**

## How it works

The CSS does the work (`body.dark` rules); the script only
flips a class and remembers the choice. Separating the two is
the point: colours live in one place, logic in another.
`classList.toggle("dark", dark)` sets the class from a boolean.
admindash4's theme is the same idea at full size — one control
applies the theme live in the browser AND saves the site
default, with `system` (follow the OS) as the third option.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
