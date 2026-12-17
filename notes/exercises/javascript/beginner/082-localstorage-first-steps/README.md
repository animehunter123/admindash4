
# 082 — localStorage First Steps

## Concept

localStorage.setItem/getItem/removeItem store string key-value pairs that survive reloads.

## Task

A theme preference page saves the visitor's name: on Save, store the input value under 'visitorName'; on page load, greet them by the stored name if one exists, and add a Forget button that removes it.

## Starter

```javascript
const nameInput = document.querySelector('#name');
// TODO: on load, read 'visitorName' and greet if present
// TODO: save button stores it; forget button removes it
```

## Hints

- getItem returns null when the key was never set — check before greeting.
- localStorage only stores strings; that's fine for a name.
- Test by reloading the page: the greeting should persist, then vanish after Forget.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


