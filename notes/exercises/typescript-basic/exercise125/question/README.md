# Exercise 125 — localStorage II: save a draft

**Track B · 125**

## Goal

A draft that survives a reload is just a save on every keystroke. The user never clicks save — the page does it for them.

## Your task

- On every `input` in the textarea, save its value to localStorage under `"ex125-draft"`.
- On load, restore the saved draft into the textarea; a Clear button wipes it.

## Run it

```bash
python3 -m http.server 8000
```

## Check you got it right

Open `http://localhost:8000/` — type, reload the page, and your text is still there; Clear empties it.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
