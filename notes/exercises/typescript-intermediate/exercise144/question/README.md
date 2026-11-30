# Exercise 144 — Modal II: a form inside a modal

**Track B · 144**

## Goal

A modal that holds a form is the add-note flow: open, fill, submit, and the modal closes itself on success — leaving the new note in the list.

## Your task

- An 'Add note' button opens a `<dialog>` with title/body inputs.
- Submitting POSTs to `/api/notes`, closes the dialog, and re-loads the list; a failed POST keeps the dialog open and shows the error inside it.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — add a note from the modal and it appears; submit an empty title and the modal stays open with the error.

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
