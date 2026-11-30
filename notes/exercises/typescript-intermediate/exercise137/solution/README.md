# Exercise 137 — CRUD client: edit with PUT (solution)

**Track B · 137**

## How it works

PUT is the 'replace this whole item' verb (exercise 82): the URL names the item, the body carries the new values. The form is shared between create and edit — a hidden piece of state, `editingId`, decides whether submit POSTs or PUTs. Pre-filling the form is just setting `input.value` from the fetched note; the server is the source of truth, so the form shows what the server has, not what the page remembers.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
