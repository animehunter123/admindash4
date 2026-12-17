
# 015 — Only When It Actually Changed

## Concept

The changed modifier on an hx-trigger only fires when the element's value differs from the last request, preventing duplicate searches for the same text.

## Task

Build a dictionary lookup input that GETs /define on 'keyup changed delay:300ms' and shows the definition below. Clicking in and out of the field, or retyping the same word, must not trigger a second identical request.

## Starter

```html
<input name='word' hx-get='/define' hx-target='#definition' placeholder='Try: serendipity'>
<div id='definition'>Definitions appear here.</div>
```

## Hints

- Modifiers stack inside one hx-trigger value, separated by spaces, in a readable order.
- changed compares against the value used for the previous request from that element.
- This trio — keyup, changed, delay — is the classic active-search recipe you will reuse constantly.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


