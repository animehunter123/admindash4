# Exercise 141 — Theme II: follow the system, allow an override

**Track B · 141**

## Goal

The system knows the user's theme. Follow it by default, and remember an override when they choose otherwise.

## Your task

- Read `matchMedia("(prefers-color-scheme: dark)")` and apply `dark` to `<body>` when it matches.
- A toggle button flips the theme and stores the override in localStorage; a second click clears the override and follows the system again.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — the page matches your system theme; toggling overrides it, and the choice survives a reload.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
