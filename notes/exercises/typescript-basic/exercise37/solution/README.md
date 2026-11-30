# Exercise 37 — Forms: reading input without a reload (solution)

**Track B · 37**

## How it works

A form's default behaviour is to submit and reload the page.
`event.preventDefault()` stops that, so your handler owns the
submit. `.trim()` drops whitespace; an empty value returns early.
`input.focus()` puts the cursor back, ready for the next item —
a small kindness the real dashboard does everywhere (the board
composer, the search box). Compare with exercise A22: htmx does
this same job by posting to the server instead; here the list
lives in the browser only, so a reload loses it (exercise B15
fixes that).

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
