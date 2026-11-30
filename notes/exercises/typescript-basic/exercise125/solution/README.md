# Exercise 125 — localStorage II: save a draft (solution)

**Track B · 125**

## How it works

The `input` event fires on every keystroke, so saving there means the draft is never more than one character stale. `localStorage` only stores strings, so a plain string goes in as-is (objects need `JSON.stringify`, exercise 43). Restoring on load is a read before the user can type — order matters, or the restore overwrites their first keystroke. The key is namespaced per exercise so drafts never collide.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
