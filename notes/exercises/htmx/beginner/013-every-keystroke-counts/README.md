
# 013 — Every Keystroke Counts

## Concept

hx-trigger='keyup' fires a request on each key release in a text input, sending the input's current value with the request.

## Task

Build a username-availability checker: as the user types into an input named 'username', GET /usernames/check and show 'free' or 'taken' beside the field. Marvel at how chatty it is — that problem gets fixed in a later exercise.

## Starter

```html
<label>Username <input name='username' hx-get='/usernames/check' hx-target='#availability'></label>
<span id='availability'>Pick something original.</span>
```

## Hints

- The input's own name and value ride along automatically because the input issues the request.
- keyup is the default-adjacent choice for text inputs, but you must name it in hx-trigger to get it.
- Try typing fast and watch the Network tab fill up — remember this feeling for the debounce exercises.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


