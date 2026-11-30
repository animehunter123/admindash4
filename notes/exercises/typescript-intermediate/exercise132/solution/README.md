# Exercise 132 — JSON APIs: render the users (solution)

**Track B · 132**

## How it works

The `User` interface is the contract: if the server changes a field name, the compiler flags every use. `await res.json() as User[]` is a cast, not a check — TypeScript trusts you here, so the real safety is the server keeping its shape (and the exercise 75 validation on the other side). Rendering is the same loop as exercise 38; only the data source changed, from a literal to a fetch.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
