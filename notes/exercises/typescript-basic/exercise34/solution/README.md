# Exercise 34 — Your first webpage: finding elements (solution)

**Track B · 34**

## How it works

`document.getElementById` and `document.querySelector`
return the element — or `null` when it is missing. TypeScript
makes you handle the `null` (`if (title !== null)`), because
crashing on a missing element is the classic frontend bug.
`.textContent` sets the text safely (unlike `.innerHTML`, it
cannot inject markup — the same escaping idea as Maud in
exercise A20). `querySelector(".note")` takes a CSS selector:
`#id`, `.class`, `div > p`. Every later exercise stands on
these two lines: find it, change it.

## Run it

```bash
python3 -m http.server 8000
```

## What to notice

Compare this with your `question/` attempt: the difference is the
lesson. If yours works differently and still passes the check, yours is
also right — there is rarely one true answer in code.
