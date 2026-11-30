# Exercise 147 — Form validation with fetch: the server says no

**Track B · 147**

## Goal

Client-side validation is a courtesy; the server's answer is the verdict. When it says no, show its message and keep the user's input.

## Your task

- Submit a note with an empty title: the server answers 400 with `{"error": "title is required"}`.
- Show that message under the title field and leave the typed text in place.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — submitting an empty title shows `title is required` under the field; a real title adds the note.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
