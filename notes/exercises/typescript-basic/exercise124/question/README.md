# Exercise 124 — Forms II: validation messages

**Track B · 124**

## Goal

Validate before submit, and say exactly what is wrong next to the field — not in an alert after the fact.

## Your task

- The form needs a name (3+ letters) and an age (1–120). Show an error under each bad field.
- Keep the submit button disabled until the whole form is valid.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — a 2-letter name shows an error and the button stays disabled; a valid form enables it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
