# Exercise 132 — JSON APIs: render the users

**Track B · 132**

## Goal

An API's JSON is a contract: an interface names it, `fetch` gets it, and the render loop draws it.

## Your task

- Fetch `/api/users` and render each user as a card: name + role.
- Show a loading line first, replaced by the cards.

## Run it

```bash
python3 server.py
```

## Check you got it right

Open `http://localhost:8000/` — three user cards appear (Lock/admin, Ada/editor, Grace/viewer).

## Stuck?

Read the error message out loud, then look in `../solution/` — but
only after you have tried. The solution README explains the mechanism,
it does not just give the answer.
