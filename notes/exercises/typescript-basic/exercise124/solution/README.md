# Exercise 124 — Forms II: validation messages (solution)

**Track B · 124**

## How it works

Validation runs on `input` events, so the feedback is immediate: each field's error span is filled or cleared by its own check, and the submit button's `disabled` property follows the combined result. The browser's own `required`/`minlength` attributes can help, but custom messages need custom code — and the server must still re-check everything (exercise 75), because the browser's answer is never trusted.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
