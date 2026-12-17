
# 008 — And Another One

## Concept

hx-swap='beforeend' appends the response fragment as the last child of the target, leaving existing content in place.

## Task

Build a party guest list with an 'Invite another penguin' button that POSTs to /guests/invite and appends each new guest as a list item at the end of the list. Guests must accumulate — a swap that replaces the list fails the party.

## Starter

```html
<ul id='guests'><li>Waddles (host)</li></ul>
<button hx-post='/guests/invite' hx-target='#guests'>Invite another penguin</button>
```

## Hints

- The button targets the list, and the swap mode does the appending — the server returns just one new li.
- Compare with innerHTML: same target, very different party.
- beforeend pairs naturally with hx-target pointing at a container rather than at the button itself.

> Hint-only by design: there is no solution in this folder. If a hint is not enough, re-read the concept, try a smaller example, and come back.


