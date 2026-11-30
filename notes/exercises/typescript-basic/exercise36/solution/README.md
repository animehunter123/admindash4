# Exercise 36 — Events: clicks and keys (solution)

**Track B · 36**

## How it works

`addEventListener("click", handler)` runs the handler when
the event fires. The handler is an arrow function that closes
over the page's variables (`count`). Two TypeScript details:
`as HTMLInputElement` narrows a generic element to an input so
`.value` type-checks, and `?.` (optional chaining) skips the
call when the element is missing. `event.key === "Enter"`
catches the Enter key. admindash4's `app.ts` is largely this:
hundreds of listeners — clicks, keys, input — each doing one
small thing.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
