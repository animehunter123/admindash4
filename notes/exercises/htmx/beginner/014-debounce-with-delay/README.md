
# 014 — Wait for the Typist to Breathe

## Concept

Adding delay:500ms to an hx-trigger waits until the event has been quiet for that long before firing, which debounces rapid events like keyup.

## Task

Rebuild the username checker from the previous exercise so it only calls /usernames/check half a second after the user stops typing. Type 'aaaaaaaa' and count the requests: the correct answer is one.

## Starter

```html
<label>Username <input name='username' hx-get='/usernames/check' hx-target='#availability'></label>
<span id='availability'>One request per pause, please.</span>
```

## Hints

- The delay modifier is written inside the hx-trigger value, after the event name.
- delay restarts on every new event, so a continuous typist produces no request at all until they pause.
- 500ms is a common starting point; much longer starts to feel like the page is ignoring you.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


