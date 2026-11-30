# Exercise 37 — Forms: reading input without a reload

**Track B · 37**

## Goal

A form that adds to the page instead of reloading it — the
client-side twin of the htmx form in exercise A22.

## Your task

- On submit, add the input's value as an `<li>`, clear the input, and stop the reload.
- Empty input must do nothing.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Add three items — they appear, the page never reloads, and the cursor stays in the input.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
