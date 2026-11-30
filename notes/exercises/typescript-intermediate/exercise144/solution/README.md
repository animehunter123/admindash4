# Exercise 144 — Modal II: a form inside a modal (solution)

**Track B · 144**

## How it works

The dialog is exercise 126's `<dialog>`; the form inside it is exercise 136's POST. The new part is the choreography: success closes the dialog and refreshes the list, failure leaves the dialog open with the error beside the field — the user's input is never thrown away by a failed submit. `formmethod="dialog"` on a Cancel button closes without submitting, which is the one attribute that makes a dialog form behave.

## Run it

```bash
python3 server.py
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
